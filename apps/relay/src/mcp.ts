import {
  AGENTMARKS_BASE_PATH,
  isBulkMoveRequest,
  MCP_TOOL_INPUT_SHAPES,
  MCP_TOOLS,
  type McpToolName,
} from "@agentmarks/protocol";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { parseStructuredToken, sha256Hex } from "./crypto.ts";
import type { AccessTokenVerification, DeviceRpcOutcome, RelayEnv } from "./types.ts";

const SERVER_INSTRUCTIONS =
  "AgentMarks connects directly to the user's Chrome bookmarks via their local extension. " +
  "Private folders are completely hidden. " +
  "NEVER move more than 1 bookmark with move_bookmarks — always use propose_plan so the user can review the diff and click Approve in the Chrome Side Panel, then call apply_plan. " +
  "Deletions and folder merges are only supported through propose_plan + apply_plan. " +
  "Every applied batch plan can be reverted via undo_last_batch.";

const MAX_BATCH_SIZE = 15;

const WRITE_TOOLS = new Set<McpToolName>([
  "create_bookmark",
  "create_folder",
  "update_bookmark",
  "move_bookmarks",
  "propose_plan",
  "apply_plan",
  "undo_last_batch",
]);

export const MCP_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Authorization, Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id",
  "Access-Control-Expose-Headers": "Mcp-Session-Id, WWW-Authenticate",
};

interface AuthenticatedAgentContext {
  deviceId: string;
  agentId: string;
  agentName: string;
  clientId: string;
  scope: string;
  deviceStub: DurableObjectStub;
}

function mcpJsonResponse(
  body: unknown,
  init?: { status?: number; headers?: Record<string, string> },
): Response {
  return new Response(JSON.stringify(body), {
    status: init?.status ?? 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...MCP_CORS_HEADERS,
      ...(init?.headers ?? {}),
    },
  });
}

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): Record<string, unknown> {
  return {
    jsonrpc: "2.0",
    id,
    error: data !== undefined ? { code, message, data } : { code, message },
  };
}

function unauthorizedResponse(request: Request, description: string): Response {
  const origin = new URL(request.url).origin;
  const resourceMetadataUrl = `${origin}${AGENTMARKS_BASE_PATH}/.well-known/oauth-protected-resource`;
  return mcpJsonResponse(
    { error: "unauthorized", error_description: description },
    {
      status: 401,
      headers: {
        "WWW-Authenticate": `Bearer resource_metadata="${resourceMetadataUrl}", scope="bookmarks:read bookmarks:write"`,
      },
    },
  );
}

async function authenticateMcpRequest(
  request: Request,
  env: RelayEnv,
): Promise<{ ok: true; ctx: AuthenticatedAgentContext } | { ok: false; response: Response }> {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return {
      ok: false,
      response: unauthorizedResponse(request, "Missing Bearer access token."),
    };
  }

  const token = authHeader.slice("Bearer ".length).trim();
  const parsed = parseStructuredToken(token);
  if (!parsed || parsed.kind !== "access") {
    return {
      ok: false,
      response: unauthorizedResponse(request, "Malformed access token."),
    };
  }

  const tokenHash = await sha256Hex(token);
  const deviceStub = env.DEVICE_SESSION.get(env.DEVICE_SESSION.idFromName(parsed.deviceId));
  const verifyRes = await deviceStub.fetch("https://internal/internal/tokens/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentId: parsed.agentId, tokenHash }),
  });

  if (!verifyRes.ok) {
    return {
      ok: false,
      response: unauthorizedResponse(request, "Failed to verify access token."),
    };
  }

  const verification = (await verifyRes.json()) as AccessTokenVerification;
  if (!verification.valid) {
    const desc =
      verification.reason === "REVOKED"
        ? "Agent access has been revoked."
        : verification.reason === "EXPIRED"
          ? "Access token has expired."
          : "Invalid access token.";
    return {
      ok: false,
      response: unauthorizedResponse(request, desc),
    };
  }

  return {
    ok: true,
    ctx: {
      deviceId: parsed.deviceId,
      agentId: verification.agentId,
      agentName: verification.agentName,
      clientId: verification.clientId,
      scope: verification.scope,
      deviceStub,
    },
  };
}

async function recordBlockedAudit(
  ctx: AuthenticatedAgentContext,
  tool: McpToolName,
): Promise<void> {
  await ctx.deviceStub.fetch("https://internal/internal/audit/record", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      agentId: ctx.agentId,
      agentName: ctx.agentName,
      tool,
      status: "blocked",
      durationMs: 0,
    }),
  });
}

async function executeToolForAgent(
  toolName: McpToolName,
  rawArgs: Record<string, unknown>,
  ctx: AuthenticatedAgentContext,
) {
  // Enforce OAuth scopes granted during user authorization
  const grantedScopes = new Set(ctx.scope.split(/\s+/).filter(Boolean));
  const requiredScope = WRITE_TOOLS.has(toolName) ? "bookmarks:write" : "bookmarks:read";
  if (!grantedScopes.has(requiredScope)) {
    await recordBlockedAudit(ctx, toolName);
    const structured = {
      error: "INSUFFICIENT_SCOPE",
      message: `This agent token lacks the "${requiredScope}" scope required for ${toolName}.`,
    };
    return {
      content: [{ type: "text" as const, text: structured.message }],
      structuredContent: structured,
      isError: true,
    };
  }

  // CRITICAL SAFETY RULE: Enforce bulk-move protection at relay level before forwarding
  if (toolName === "move_bookmarks" && isBulkMoveRequest(rawArgs)) {
    await recordBlockedAudit(ctx, toolName);
    const structured = {
      error: "BULK_MOVE_REQUIRES_PLAN",
      message:
        "Blocked: move_bookmarks only allows moving 1 bookmark at a time. Use propose_plan with move operations so the user can preview and approve in the Chrome Side Panel, then call apply_plan.",
    };
    return {
      content: [{ type: "text" as const, text: structured.message }],
      structuredContent: structured,
      isError: true,
    };
  }

  const rpcRes = await ctx.deviceStub.fetch("https://internal/internal/rpc/call", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      tool: toolName,
      args: rawArgs,
      agentId: ctx.agentId,
      agentName: ctx.agentName,
    }),
  });

  if (!rpcRes.ok) {
    const structured = {
      error: "RELAY_DISPATCH_ERROR",
      message: "Failed to forward tool request to Chrome extension.",
    };
    return {
      content: [{ type: "text" as const, text: structured.message }],
      structuredContent: structured,
      isError: true,
    };
  }

  const outcome = (await rpcRes.json()) as DeviceRpcOutcome;
  if (!outcome.ok) {
    const structured = {
      error: outcome.code,
      message: outcome.message,
    };
    return {
      content: [{ type: "text" as const, text: `${outcome.code}: ${outcome.message}` }],
      structuredContent: structured,
      isError: true,
    };
  }

  const structuredContent =
    outcome.result !== null && typeof outcome.result === "object" && !Array.isArray(outcome.result)
      ? (outcome.result as Record<string, unknown>)
      : { result: outcome.result };

  return {
    content: [{ type: "text" as const, text: JSON.stringify(outcome.result, null, 2) }],
    structuredContent,
    isError: false,
  };
}

function createAgentMcpServer(ctx: AuthenticatedAgentContext): McpServer {
  const server = new McpServer(
    {
      name: "agentmarks",
      version: "0.1.0",
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    },
  );

  for (const tool of MCP_TOOLS) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: MCP_TOOL_INPUT_SHAPES[tool.name],
        annotations: tool.annotations,
      },
      async (args) => executeToolForAgent(tool.name, (args ?? {}) as Record<string, unknown>, ctx),
    );
  }

  return server;
}

function normalizeMcpRequest(request: Request): Request {
  const headers = new Headers(request.headers);
  const accept = headers.get("accept") ?? "";
  if (!accept.includes("application/json") || !accept.includes("text/event-stream")) {
    headers.set("accept", "application/json, text/event-stream");
  }
  if (!headers.get("content-type")) {
    headers.set("content-type", "application/json");
  }
  return new Request(request.url, {
    method: request.method,
    headers,
  });
}

export async function handleMcpRequest(request: Request, env: RelayEnv): Promise<Response> {
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: MCP_CORS_HEADERS });
  }

  const auth = await authenticateMcpRequest(request, env);
  if (!auth.ok) {
    return auth.response;
  }

  if (request.method === "GET") {
    return new Response(null, {
      status: 405,
      headers: {
        Allow: "POST, DELETE, OPTIONS",
        ...MCP_CORS_HEADERS,
      },
    });
  }

  if (request.method === "DELETE") {
    return new Response(null, {
      status: 204,
      headers: MCP_CORS_HEADERS,
    });
  }

  if (request.method !== "POST") {
    return new Response(null, {
      status: 405,
      headers: {
        Allow: "POST, DELETE, OPTIONS",
        ...MCP_CORS_HEADERS,
      },
    });
  }

  let parsedBody: unknown;
  try {
    parsedBody = await request.json();
  } catch {
    return mcpJsonResponse(jsonRpcError(null, -32700, "Parse error: invalid JSON."), {
      status: 400,
    });
  }

  // Batch safety guards BEFORE passing to the MCP SDK transport
  if (Array.isArray(parsedBody)) {
    if (parsedBody.length === 0) {
      return mcpJsonResponse(jsonRpcError(null, -32600, "Empty JSON-RPC batch."), {
        status: 400,
      });
    }
    if (parsedBody.length > MAX_BATCH_SIZE) {
      return mcpJsonResponse(
        jsonRpcError(
          null,
          -32600,
          `JSON-RPC batch exceeds maximum size of ${MAX_BATCH_SIZE} requests.`,
        ),
        { status: 400 },
      );
    }

    // Prevent circumventing single-item move_bookmarks via batched single moves
    const moveCallsInBatch = parsedBody.filter(
      (item) =>
        item &&
        typeof item === "object" &&
        (item as { method?: unknown }).method === "tools/call" &&
        (item as { params?: { name?: unknown } }).params?.name === "move_bookmarks",
    ).length;
    if (moveCallsInBatch > 1) {
      await recordBlockedAudit(auth.ctx, "move_bookmarks");
      return mcpJsonResponse(
        jsonRpcError(
          null,
          -32602,
          "BULK_MOVE_REQUIRES_PLAN: Batched move_bookmarks calls are blocked. Use propose_plan + apply_plan so the user can preview and approve bulk moves in Chrome.",
        ),
        { status: 400 },
      );
    }
  }

  const server = createAgentMcpServer(auth.ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const normalizedRequest = normalizeMcpRequest(request);
    const response = await transport.handleRequest(normalizedRequest, { parsedBody });

    const outHeaders = new Headers(response.headers);
    outHeaders.set("Cache-Control", "no-store");
    for (const [k, v] of Object.entries(MCP_CORS_HEADERS)) {
      if (!outHeaders.has(k)) {
        outHeaders.set(k, v);
      }
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: outHeaders,
    });
  } finally {
    await transport.close().catch(() => {});
    await server.close().catch(() => {});
  }
}

import { AGENTMARKS_BASE_PATH } from "@agentmarks/protocol";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { isValidDeviceId, randomBase64Url, sha256Hex } from "./crypto.ts";
import { DeviceSession } from "./do/device-session.ts";
import { PairingRegistry } from "./do/pairing-registry.ts";
import { handleMcpRequest } from "./mcp.ts";
import {
  handleAuthorizationServerMetadata,
  handleOAuthAuthorizeGet,
  handleOAuthAuthorizePost,
  handleOAuthRegister,
  handleOAuthRevoke,
  handleOAuthToken,
  handleProtectedResourceMetadata,
} from "./oauth.ts";
import type { RelayEnv } from "./types.ts";

export { DeviceSession, PairingRegistry };

const STATIC_HTML_REWRITES: Readonly<Record<string, string>> = {
  [AGENTMARKS_BASE_PATH]: `${AGENTMARKS_BASE_PATH}/index.html`,
  [`${AGENTMARKS_BASE_PATH}/`]: `${AGENTMARKS_BASE_PATH}/index.html`,
  [`${AGENTMARKS_BASE_PATH}/privacy`]: `${AGENTMARKS_BASE_PATH}/privacy/index.html`,
  [`${AGENTMARKS_BASE_PATH}/privacy/`]: `${AGENTMARKS_BASE_PATH}/privacy/index.html`,
  [`${AGENTMARKS_BASE_PATH}/install`]: `${AGENTMARKS_BASE_PATH}/install/index.html`,
  [`${AGENTMARKS_BASE_PATH}/install/`]: `${AGENTMARKS_BASE_PATH}/install/index.html`,
};

async function handleDeviceRegister(env: RelayEnv): Promise<Response> {
  const deviceId = crypto.randomUUID();
  const deviceSecret = randomBase64Url(32);
  const deviceSecretHash = await sha256Hex(deviceSecret);

  const stub = env.DEVICE_SESSION.get(env.DEVICE_SESSION.idFromName(deviceId));
  const res = await stub.fetch("https://internal/internal/device/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceId, deviceSecretHash }),
  });

  if (!res.ok) {
    return Response.json(
      { error: "device_registration_failed" },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }

  return Response.json(
    { deviceId, deviceSecret },
    {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    },
  );
}

async function handleExtensionWebSocket(request: Request, env: RelayEnv): Promise<Response> {
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return Response.json(
      { error: "upgrade_required", message: "Expected WebSocket upgrade." },
      { status: 426 },
    );
  }

  const url = new URL(request.url);
  const deviceId = url.searchParams.get("deviceId") ?? "";
  if (!isValidDeviceId(deviceId)) {
    return Response.json(
      { error: "invalid_device_id", message: "Missing or invalid deviceId." },
      { status: 400 },
    );
  }

  const stub = env.DEVICE_SESSION.get(env.DEVICE_SESSION.idFromName(deviceId));
  return stub.fetch(request);
}

async function handleStaticAsset(request: Request, env: RelayEnv): Promise<Response> {
  if (!env.ASSETS) {
    return new Response("Not Found", { status: 404 });
  }

  const url = new URL(request.url);
  const rewrittenPath = STATIC_HTML_REWRITES[url.pathname];
  if (rewrittenPath) {
    const rewrittenUrl = new URL(rewrittenPath, url.origin);
    const assetRequest = new Request(rewrittenUrl.toString(), {
      method: request.method,
      headers: request.headers,
    });
    const res = await env.ASSETS.fetch(assetRequest);
    if (res.status !== 404) {
      return res;
    }
  }

  return env.ASSETS.fetch(request);
}

export const app = new Hono<{ Bindings: RelayEnv }>();

// CORS middleware across MCP, OAuth, discovery, and device API routes
app.use(
  `${AGENTMARKS_BASE_PATH}/mcp`,
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "DELETE", "OPTIONS"],
    allowHeaders: [
      "Authorization",
      "Content-Type",
      "Accept",
      "MCP-Protocol-Version",
      "Mcp-Session-Id",
    ],
    exposeHeaders: ["Mcp-Session-Id", "WWW-Authenticate"],
  }),
);

const oauthCors = cors({
  origin: "*",
  allowMethods: ["GET", "POST", "OPTIONS"],
  allowHeaders: ["Authorization", "Content-Type", "Accept"],
});
app.use(`${AGENTMARKS_BASE_PATH}/oauth/*`, oauthCors);
app.use(`${AGENTMARKS_BASE_PATH}/.well-known/*`, oauthCors);
app.use("/.well-known/*", oauthCors);

app.use(
  `${AGENTMARKS_BASE_PATH}/api/*`,
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Authorization", "Content-Type"],
  }),
);

// Health check
app.get(`${AGENTMARKS_BASE_PATH}/api/health`, (c) =>
  c.json({ ok: true, service: "agentmarks-relay", version: "0.1.0" }, 200, {
    "Cache-Control": "no-store",
  }),
);

// Extension Device Registration & WebSocket tunnel
app.post(`${AGENTMARKS_BASE_PATH}/api/devices/register`, (c) => handleDeviceRegister(c.env));
app.get(`${AGENTMARKS_BASE_PATH}/ws`, (c) => handleExtensionWebSocket(c.req.raw, c.env));

// OAuth 2.1 Protected Resource Metadata (RFC 9728)
app.get(`${AGENTMARKS_BASE_PATH}/.well-known/oauth-protected-resource`, (c) =>
  handleProtectedResourceMetadata(c.req.raw),
);
app.get(`/.well-known/oauth-protected-resource${AGENTMARKS_BASE_PATH}`, (c) =>
  handleProtectedResourceMetadata(c.req.raw),
);
app.get(`/.well-known/oauth-protected-resource${AGENTMARKS_BASE_PATH}/mcp`, (c) =>
  handleProtectedResourceMetadata(c.req.raw),
);

// OAuth 2.1 Authorization Server Metadata (RFC 8414)
app.get(`${AGENTMARKS_BASE_PATH}/.well-known/oauth-authorization-server`, (c) =>
  handleAuthorizationServerMetadata(c.req.raw),
);
app.get(`/.well-known/oauth-authorization-server${AGENTMARKS_BASE_PATH}`, (c) =>
  handleAuthorizationServerMetadata(c.req.raw),
);

// OAuth 2.1 Dynamic Client Registration, Authorize, Token, Revocation
app.post(`${AGENTMARKS_BASE_PATH}/oauth/register`, (c) => handleOAuthRegister(c.req.raw, c.env));
app.get(`${AGENTMARKS_BASE_PATH}/oauth/authorize`, (c) =>
  handleOAuthAuthorizeGet(c.req.raw, c.env),
);
app.post(`${AGENTMARKS_BASE_PATH}/oauth/authorize`, (c) =>
  handleOAuthAuthorizePost(c.req.raw, c.env),
);
app.post(`${AGENTMARKS_BASE_PATH}/oauth/token`, (c) => handleOAuthToken(c.req.raw, c.env));
app.post(`${AGENTMARKS_BASE_PATH}/oauth/revoke`, (c) => handleOAuthRevoke(c.req.raw, c.env));

// Remote MCP Streamable HTTP endpoint
app.all(`${AGENTMARKS_BASE_PATH}/mcp`, (c) => handleMcpRequest(c.req.raw, c.env));

// Static landing page & assets fallback under /agentmarks*
app.on(["GET", "HEAD"], AGENTMARKS_BASE_PATH, (c) => handleStaticAsset(c.req.raw, c.env));
app.on(["GET", "HEAD"], `${AGENTMARKS_BASE_PATH}/*`, (c) => handleStaticAsset(c.req.raw, c.env));

export function handleRelayFetch(request: Request, env: RelayEnv): Promise<Response> {
  return Promise.resolve(app.fetch(request, env));
}

export default {
  fetch: app.fetch,
};

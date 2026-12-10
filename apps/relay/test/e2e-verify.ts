/**
 * Standalone full-chain E2E verification script for AgentMarks Relay, OAuth 2.1, WSS & Remote MCP.
 *
 * Modes:
 * - Local in-process mode (default): bun run apps/relay/test/e2e-verify.ts
 * - Live remote mode: BASE_URL=https://becomeopc.com bun run apps/relay/test/e2e-verify.ts
 */

import {
  type ApplyPlanResult,
  isAllowedBookmarkUrl,
  isBulkMoveRequest,
  MCP_TOOLS,
  type McpToolName,
  type PlanOperation,
  type RelayToExtensionMessage,
  type StoredPlan,
} from "@agentmarks/protocol";
import { randomBase64Url, sha256Base64Url } from "../src/crypto.ts";
import { extractCookiePair, extractCsrfFromAuthorizeHtml, MockRelayRuntime } from "./harness.ts";

interface BookmarkNode {
  id: string;
  title: string;
  url?: string;
  parentId: string;
  index: number;
}

class MockChromeExtensionEngine {
  private nodes = new Map<string, BookmarkNode>();
  private nextId = 100;
  private privateFolderIds = new Set<string>(["folder-private"]);
  private plans = new Map<string, StoredPlan>();
  private undoStack: Array<{ batchId: string; snapshot: BookmarkNode[] }> = [];

  constructor() {
    this.seed();
  }

  private seed(): void {
    const initial: BookmarkNode[] = [
      { id: "0", title: "", parentId: "", index: 0 },
      { id: "1", title: "Bookmarks Bar", parentId: "0", index: 0 },
      { id: "2", title: "Other Bookmarks", parentId: "0", index: 1 },
      { id: "folder-ai", title: "AI Tools", parentId: "1", index: 0 },
      { id: "folder-design", title: "Design", parentId: "1", index: 1 },
      { id: "folder-private", title: "Private Vault", parentId: "2", index: 0 },
      {
        id: "bm-1",
        title: "Anthropic Docs",
        url: "https://docs.anthropic.com/en/home",
        parentId: "folder-ai",
        index: 0,
      },
      {
        id: "bm-2",
        title: "Anthropic Docs Copy",
        url: "https://docs.anthropic.com/en/home#intro",
        parentId: "1",
        index: 2,
      },
      {
        id: "bm-3",
        title: "Figma",
        url: "https://www.figma.com/",
        parentId: "folder-design",
        index: 0,
      },
      {
        id: "bm-secret",
        title: "Secret Banking Credentials",
        url: "https://private-bank.example.com/vault",
        parentId: "folder-private",
        index: 0,
      },
    ];
    for (const n of initial) {
      this.nodes.set(n.id, { ...n });
    }
  }

  private isHidden(id: string): boolean {
    let cur: BookmarkNode | undefined = this.nodes.get(id);
    while (cur) {
      if (this.privateFolderIds.has(cur.id)) return true;
      if (!cur.parentId) break;
      cur = this.nodes.get(cur.parentId);
    }
    return false;
  }

  private isFolder(node: BookmarkNode): boolean {
    return node.url === undefined;
  }

  private visibleNodes(): BookmarkNode[] {
    return Array.from(this.nodes.values()).filter((n) => n.id !== "0" && !this.isHidden(n.id));
  }

  private folderPath(id: string): string {
    const parts: string[] = [];
    let cur = this.nodes.get(id);
    while (cur && cur.id !== "0") {
      if (this.isFolder(cur)) parts.unshift(cur.title);
      cur = cur.parentId ? this.nodes.get(cur.parentId) : undefined;
    }
    return parts.join(" / ");
  }

  approvePlanAsUser(planId: string): void {
    const plan = this.plans.get(planId);
    if (!plan) throw new Error(`Plan not found: ${planId}`);
    plan.status = "approved";
  }

  handleTool(
    tool: McpToolName,
    args: Record<string, unknown>,
    agentName: string,
  ): { ok: true; result: unknown } | { ok: false; error: { code: string; message: string } } {
    switch (tool) {
      case "bookmarks_status": {
        const visible = this.visibleNodes();
        const bookmarks = visible.filter((n) => !this.isFolder(n));
        const folders = visible.filter((n) => this.isFolder(n));
        const pendingPlans = Array.from(this.plans.values()).filter((p) => p.status === "pending");
        return {
          ok: true,
          result: {
            connected: true,
            visible_bookmarks: bookmarks.length,
            visible_folders: folders.length,
            private_folders_count: this.privateFolderIds.size,
            pending_plans_count: pendingPlans.length,
            undo_available: this.undoStack.length > 0,
          },
        };
      }

      case "list_folders": {
        const folders = this.visibleNodes()
          .filter((n) => this.isFolder(n))
          .map((f) => ({
            id: f.id,
            title: f.title,
            parent_id: f.parentId,
            bookmark_count: this.visibleNodes().filter(
              (n) => !this.isFolder(n) && n.parentId === f.id,
            ).length,
          }));
        return { ok: true, result: { folders } };
      }

      case "list_bookmarks": {
        const folderId = typeof args.folder_id === "string" ? args.folder_id : undefined;
        if (folderId && this.isHidden(folderId)) {
          return { ok: false, error: { code: "NOT_FOUND", message: "Folder not found" } };
        }
        const bookmarks = this.visibleNodes()
          .filter((n) => !this.isFolder(n) && (!folderId || n.parentId === folderId))
          .map((b) => ({
            id: b.id,
            title: b.title,
            url: b.url,
            parent_id: b.parentId,
            folder_path: this.folderPath(b.parentId),
          }));
        return { ok: true, result: { total: bookmarks.length, bookmarks } };
      }

      case "search_bookmarks": {
        const query = String(args.query ?? "").toLowerCase();
        const matches = this.visibleNodes()
          .filter((n) => {
            if (this.isFolder(n)) return false;
            const hay = `${n.title} ${n.url ?? ""} ${this.folderPath(n.parentId)}`.toLowerCase();
            return hay.includes(query);
          })
          .map((b) => ({ id: b.id, title: b.title, url: b.url, parent_id: b.parentId }));
        return { ok: true, result: { query, count: matches.length, matches } };
      }

      case "find_duplicates": {
        const ignoreHash = args.ignore_hash !== false;
        const groups = new Map<string, BookmarkNode[]>();
        for (const n of this.visibleNodes()) {
          if (this.isFolder(n) || !n.url) continue;
          const u = new URL(n.url);
          if (ignoreHash) u.hash = "";
          const key = u.toString();
          const list = groups.get(key) ?? [];
          list.push(n);
          groups.set(key, list);
        }
        const duplicates = Array.from(groups.entries())
          .filter(([, list]) => list.length > 1)
          .map(([normalizedUrl, items]) => ({
            normalized_url: normalizedUrl,
            items: items.map((i) => ({
              id: i.id,
              title: i.title,
              url: i.url,
              parent_id: i.parentId,
            })),
          }));
        return { ok: true, result: { duplicate_groups: duplicates } };
      }

      case "export_html": {
        const visibleBookmarks = this.visibleNodes().filter((n) => !this.isFolder(n));
        const lines = [
          "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
          "<TITLE>Bookmarks</TITLE>",
          "<H1>Bookmarks</H1>",
          "<DL><p>",
          ...visibleBookmarks.map((b) => `  <DT><A HREF="${b.url}">${b.title}</A>`),
          "</DL><p>",
        ];
        return { ok: true, result: { html: lines.join("\n"), count: visibleBookmarks.length } };
      }

      case "create_bookmark": {
        const title = String(args.title ?? "");
        const url = String(args.url ?? "");
        const parentId = typeof args.parent_id === "string" ? args.parent_id : "1";
        if (!isAllowedBookmarkUrl(url)) {
          return {
            ok: false,
            error: { code: "INVALID_URL", message: "Only http/https URLs allowed" },
          };
        }
        if (this.isHidden(parentId)) {
          return {
            ok: false,
            error: { code: "FORBIDDEN", message: "Target folder is inaccessible" },
          };
        }
        const id = `bm-${++this.nextId}`;
        const node: BookmarkNode = { id, title, url, parentId, index: 0 };
        this.nodes.set(id, node);
        return { ok: true, result: { bookmark: node } };
      }

      case "create_folder": {
        const title = String(args.title ?? "");
        const parentId = typeof args.parent_id === "string" ? args.parent_id : "1";
        if (this.isHidden(parentId)) {
          return {
            ok: false,
            error: { code: "FORBIDDEN", message: "Target folder is inaccessible" },
          };
        }
        const id = `folder-${++this.nextId}`;
        const node: BookmarkNode = { id, title, parentId, index: 0 };
        this.nodes.set(id, node);
        return { ok: true, result: { folder: node } };
      }

      case "update_bookmark": {
        const id = String(args.id ?? "");
        const node = this.nodes.get(id);
        if (!node || this.isHidden(id)) {
          return { ok: false, error: { code: "NOT_FOUND", message: "Bookmark not found" } };
        }
        if (typeof args.title === "string") node.title = args.title;
        if (typeof args.url === "string") {
          if (!isAllowedBookmarkUrl(args.url)) {
            return { ok: false, error: { code: "INVALID_URL", message: "Invalid URL" } };
          }
          node.url = args.url;
        }
        return { ok: true, result: { bookmark: node } };
      }

      case "move_bookmarks": {
        if (isBulkMoveRequest(args)) {
          return {
            ok: false,
            error: {
              code: "BULK_MOVE_REQUIRES_PLAN",
              message: "Moving >1 bookmark requires propose_plan + apply_plan",
            },
          };
        }
        const ids = (args.ids as string[]) ?? [];
        const dest = String(args.destination_parent_id ?? "");
        const id = ids[0]!;
        const node = this.nodes.get(id);
        if (!node || this.isHidden(id) || this.isHidden(dest)) {
          return { ok: false, error: { code: "NOT_FOUND", message: "Target not found" } };
        }
        node.parentId = dest;
        return { ok: true, result: { moved: [node] } };
      }

      case "propose_plan": {
        const planId = `plan-${++this.nextId}`;
        const operations = (args.operations as PlanOperation[]) ?? [];
        const stored: StoredPlan = {
          planId,
          title: String(args.title ?? "Untitled plan"),
          summary: String(args.summary ?? ""),
          agentName,
          createdAt: Date.now(),
          status: "pending",
          operations,
          preview: operations.map((op, index) => ({
            index,
            type: op.type,
            label: op.type,
            destructive: op.type === "delete",
            reason: op.reason,
          })),
          counts: {
            createFolder: operations.filter((o) => o.type === "create_folder").length,
            move: operations.filter((o) => o.type === "move").length,
            update: operations.filter((o) => o.type === "update").length,
            delete: operations.filter((o) => o.type === "delete").length,
            mergeFolders: operations.filter((o) => o.type === "merge_folders").length,
          },
        };
        this.plans.set(planId, stored);
        return {
          ok: true,
          result: {
            plan_id: planId,
            status: "pending",
            awaiting_user_approval: true,
            operation_count: operations.length,
          },
        };
      }

      case "apply_plan": {
        const planId = String(args.plan_id ?? "");
        const plan = this.plans.get(planId);
        if (!plan) {
          return { ok: false, error: { code: "PLAN_NOT_FOUND", message: "Plan not found" } };
        }
        if (plan.status !== "approved") {
          return {
            ok: false,
            error: {
              code: "PLAN_NOT_APPROVED",
              message: "User has not approved this plan in the Chrome Side Panel yet.",
            },
          };
        }

        const batchId = `batch-${++this.nextId}`;
        const snapshot = Array.from(this.nodes.values()).map((n) => ({ ...n }));
        this.undoStack.push({ batchId, snapshot });

        const tempIds = new Map<string, string>();
        let createdFolders = 0;
        let moved = 0;
        let updated = 0;
        let deleted = 0;
        let mergedFolders = 0;

        for (const op of plan.operations) {
          if (op.type === "create_folder") {
            const newId = `folder-${++this.nextId}`;
            const parentId = op.parent_id ? (tempIds.get(op.parent_id) ?? op.parent_id) : "1";
            this.nodes.set(newId, { id: newId, title: op.title, parentId, index: 0 });
            if (op.temp_id) tempIds.set(op.temp_id, newId);
            createdFolders++;
          } else if (op.type === "move") {
            const node = this.nodes.get(op.id);
            const dest = tempIds.get(op.destination_parent_id) ?? op.destination_parent_id;
            if (node && !this.isHidden(op.id) && !this.isHidden(dest)) {
              node.parentId = dest;
              moved++;
            }
          } else if (op.type === "update") {
            const node = this.nodes.get(op.id);
            if (node && !this.isHidden(op.id)) {
              if (op.title) node.title = op.title;
              if (op.url) node.url = op.url;
              updated++;
            }
          } else if (op.type === "delete") {
            if (this.nodes.has(op.id) && !this.isHidden(op.id)) {
              this.nodes.delete(op.id);
              deleted++;
            }
          } else if (op.type === "merge_folders") {
            const dest = tempIds.get(op.destination_parent_id) ?? op.destination_parent_id;
            for (const n of this.nodes.values()) {
              if (n.parentId === op.source_folder_id) n.parentId = dest;
            }
            this.nodes.delete(op.source_folder_id);
            mergedFolders++;
          }
        }

        plan.status = "applied";
        plan.appliedBatchId = batchId;
        const result: ApplyPlanResult = {
          batch_id: batchId,
          plan_id: planId,
          applied_operations: plan.operations.length,
          created_folders: createdFolders,
          moved,
          updated,
          deleted,
          merged_folders: mergedFolders,
          undo_available: true,
        };
        plan.appliedResult = result;
        return { ok: true, result };
      }

      case "undo_last_batch": {
        const last = this.undoStack.pop();
        if (!last) {
          return { ok: false, error: { code: "NOTHING_TO_UNDO", message: "No batch to undo" } };
        }
        this.nodes.clear();
        for (const n of last.snapshot) {
          this.nodes.set(n.id, { ...n });
        }
        return {
          ok: true,
          result: {
            undone_batch_id: last.batchId,
            restored_nodes: last.snapshot.length,
          },
        };
      }
    }
  }
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`ASSERTION FAILED: ${message}`);
  }
}

interface Transport {
  fetch(path: string, init?: RequestInit): Promise<Response>;
  connectWs(
    deviceId: string,
    onRelayMessage: (
      msg: RelayToExtensionMessage,
      send: (data: unknown) => Promise<void>,
    ) => Promise<void>,
  ): Promise<{
    send: (data: unknown) => Promise<void>;
    waitFor: <T = RelayToExtensionMessage>(
      predicate: (msg: RelayToExtensionMessage) => boolean,
    ) => Promise<T>;
    close: () => void;
  }>;
}

function createLocalTransport(): Transport {
  const runtime = new MockRelayRuntime();
  return {
    fetch: (path, init) => runtime.fetch(path, init),
    connectWs: async (deviceId, onRelayMessage) => {
      const ws = runtime.connectExtensionWs(deviceId);
      const send = (data: unknown) => ws.sendJson(data);
      ws.onMessage(async (raw) => {
        await onRelayMessage(raw as RelayToExtensionMessage, send);
      });
      return {
        send,
        waitFor: <T = RelayToExtensionMessage>(
          predicate: (msg: RelayToExtensionMessage) => boolean,
        ) => ws.waitForMessage<T>((m) => predicate(m as unknown as RelayToExtensionMessage)),
        close: () => ws.close(),
      };
    },
  };
}

function createRemoteTransport(baseUrl: string): Transport {
  const normalizedBase = baseUrl.replace(/\/+$/, "");
  const wsBase = normalizedBase.replace(/^https:/, "wss:").replace(/^http:/, "ws:");

  return {
    fetch: (path, init) =>
      fetch(`${normalizedBase}${path}`, {
        ...init,
        redirect: "manual",
      }),
    connectWs: (deviceId, onRelayMessage) =>
      new Promise((resolve, reject) => {
        const ws = new WebSocket(
          `${wsBase}/agentmarks/ws?deviceId=${encodeURIComponent(deviceId)}`,
        );
        const received: RelayToExtensionMessage[] = [];
        const waiters: Array<{
          predicate: (m: RelayToExtensionMessage) => boolean;
          resolve: (m: RelayToExtensionMessage) => void;
        }> = [];

        const send = async (data: unknown) => {
          ws.send(JSON.stringify(data));
        };

        ws.addEventListener("open", () => {
          resolve({
            send,
            waitFor: <T = RelayToExtensionMessage>(
              predicate: (msg: RelayToExtensionMessage) => boolean,
            ) => {
              for (const existing of received) {
                if (predicate(existing)) return Promise.resolve(existing as T);
              }
              return new Promise<T>((res, rej) => {
                const timer = setTimeout(() => rej(new Error("WS wait timeout")), 5000);
                waiters.push({
                  predicate,
                  resolve: (m) => {
                    clearTimeout(timer);
                    res(m as T);
                  },
                });
              });
            },
            close: () => ws.close(),
          });
        });

        ws.addEventListener("error", (e) => reject(new Error(`WebSocket error: ${String(e)}`)));

        ws.addEventListener("message", (event) => {
          const msg = JSON.parse(String(event.data)) as RelayToExtensionMessage;
          received.push(msg);
          for (let i = 0; i < waiters.length; i++) {
            if (waiters[i]!.predicate(msg)) {
              const [w] = waiters.splice(i, 1);
              w!.resolve(msg);
              break;
            }
          }
          void onRelayMessage(msg, send);
        });
      }),
  };
}

async function runE2E(): Promise<void> {
  const baseUrl = process.env.BASE_URL?.trim();
  const mode = baseUrl ? `REMOTE (${baseUrl})` : "LOCAL (in-process SQLite DO harness)";
  console.log(`\n=== AgentMarks Full-Chain E2E Verification [${mode}] ===`);

  const transport = baseUrl ? createRemoteTransport(baseUrl) : createLocalTransport();
  const engine = new MockChromeExtensionEngine();

  // 0. Health check
  const healthRes = await transport.fetch("/agentmarks/api/health");
  assert(healthRes.status === 200, `Health expected 200, got ${healthRes.status}`);
  console.log("✓ 0. Relay health check OK");

  // 1. Device register -> Extension WSS authenticate -> Request 6-digit pairing code
  const regRes = await transport.fetch("/agentmarks/api/devices/register", { method: "POST" });
  assert(regRes.status === 201, `Device register expected 201, got ${regRes.status}`);
  const { deviceId, deviceSecret } = (await regRes.json()) as {
    deviceId: string;
    deviceSecret: string;
  };
  assert(deviceId && deviceSecret.length >= 32, "Device credentials should be non-empty");

  const ws = await transport.connectWs(deviceId, async (msg, send) => {
    if (msg.type === "rpc_request") {
      const outcome = engine.handleTool(msg.tool, msg.args, msg.agentName);
      if (outcome.ok) {
        await send({
          type: "rpc_response",
          requestId: msg.requestId,
          ok: true,
          result: outcome.result,
        });
      } else {
        await send({
          type: "rpc_response",
          requestId: msg.requestId,
          ok: false,
          error: outcome.error,
        });
      }
    }
  });

  await ws.send({
    type: "hello",
    deviceId,
    deviceSecret,
    extensionVersion: "0.1.0-e2e",
  });
  const helloAck = await ws.waitFor((m) => m.type === "hello_ack");
  assert(helloAck.type === "hello_ack" && helloAck.deviceId === deviceId, "Expected hello_ack");

  await ws.send({ type: "request_pairing_code" });
  const pairingMsg = await ws.waitFor<Extract<RelayToExtensionMessage, { type: "pairing_code" }>>(
    (m) => m.type === "pairing_code",
  );
  assert(/^\d{6}$/.test(pairingMsg.code), "Expected 6-digit pairing code");
  console.log(
    `✓ 1. Device registered, WSS authenticated & 6-digit code issued (${pairingMsg.code})`,
  );

  // 2. Mock Agent DCR -> OAuth authorize with 6-digit code + PKCE -> Token exchange
  const redirectUri = "http://127.0.0.1:49152/callback";
  const dcrRes = await transport.fetch("/agentmarks/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: "E2E Verification Agent",
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: "none",
    }),
  });
  assert(dcrRes.status === 201, `DCR expected 201, got ${dcrRes.status}`);
  const { client_id: clientId } = (await dcrRes.json()) as { client_id: string };

  const codeVerifier = randomBase64Url(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const state = randomBase64Url(12);

  const authGetRes = await transport.fetch(
    `/agentmarks/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&code_challenge=${encodeURIComponent(codeChallenge)}` +
      `&code_challenge_method=S256&state=${encodeURIComponent(state)}`,
  );
  assert(authGetRes.status === 200, `GET /oauth/authorize expected 200, got ${authGetRes.status}`);
  const authHtml = await authGetRes.text();
  const csrf = extractCsrfFromAuthorizeHtml(authHtml);
  const csrfCookie = extractCookiePair(authGetRes);

  const authPostRes = await transport.fetch("/agentmarks/oauth/authorize", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: csrfCookie,
    },
    body: new URLSearchParams({
      _csrf: csrf,
      client_id: clientId,
      redirect_uri: redirectUri,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      state,
      scope: "bookmarks:read bookmarks:write",
      pairing_code: pairingMsg.code,
      action: "allow",
    }).toString(),
  });
  assert(
    authPostRes.status === 302,
    `POST /oauth/authorize expected 302, got ${authPostRes.status}`,
  );
  const redirectLocation = new URL(authPostRes.headers.get("Location")!);
  assert(redirectLocation.searchParams.get("state") === state, "OAuth state mismatch");
  const authCode = redirectLocation.searchParams.get("code")!;

  const tokenRes = await transport.fetch("/agentmarks/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: authCode,
      redirect_uri: redirectUri,
      client_id: clientId,
      code_verifier: codeVerifier,
    }).toString(),
  });
  assert(tokenRes.status === 200, `POST /oauth/token expected 200, got ${tokenRes.status}`);
  const { access_token: accessToken } = (await tokenRes.json()) as {
    access_token: string;
    refresh_token: string;
  };
  console.log("✓ 2. OAuth 2.1 DCR + Pairing Authorize + PKCE S256 token exchange OK");

  let rpcId = 1;
  async function mcpCall<T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>,
  ): Promise<{ status: number; body: { result?: T; error?: { code: number; message: string } } }> {
    const res = await transport.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }),
    });
    const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
    return { status: res.status, body };
  }

  async function callTool<T = Record<string, unknown>>(
    name: McpToolName,
    args: Record<string, unknown> = {},
  ): Promise<{ isError: boolean; data: T }> {
    const res = await mcpCall<{ isError: boolean; structuredContent: T }>("tools/call", {
      name,
      arguments: args,
    });
    assert(res.status === 200, `MCP tool ${name} HTTP status expected 200, got ${res.status}`);
    assert(res.body.result, `MCP tool ${name} missing result`);
    return {
      isError: res.body.result.isError,
      data: res.body.result.structuredContent,
    };
  }

  // 3. MCP initialize + tools/list (asserts all 13 tools)
  const initRes = await mcpCall<{ serverInfo: { name: string } }>("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "e2e-agent", version: "1.0.0" },
  });
  assert(
    initRes.status === 200 && initRes.body.result?.serverInfo.name === "agentmarks",
    "initialize failed",
  );

  const listRes = await mcpCall<{ tools: Array<{ name: string }> }>("tools/list");
  assert(
    listRes.body.result?.tools.length === 13,
    `Expected 13 tools, got ${listRes.body.result?.tools.length}`,
  );
  assert(
    MCP_TOOLS.every((t) => listRes.body.result!.tools.some((rt) => rt.name === t.name)),
    "All 13 protocol tools must be present",
  );
  console.log("✓ 3. MCP initialize + tools/list verified (13 tools)");

  // 4. MCP Read tools + Private folder invisibility
  const statusRes = await callTool<{ visible_bookmarks: number; private_folders_count: number }>(
    "bookmarks_status",
  );
  assert(!statusRes.isError && statusRes.data.visible_bookmarks === 3, "bookmarks_status failed");
  assert(statusRes.data.private_folders_count === 1, "Expected 1 private folder count");

  const foldersRes = await callTool<{ folders: Array<{ id: string; title: string }> }>(
    "list_folders",
  );
  assert(!foldersRes.isError, "list_folders failed");
  assert(
    !foldersRes.data.folders.some((f) => f.id === "folder-private" || f.title.includes("Private")),
    "Private folder leaked in list_folders!",
  );

  const listBmRes = await callTool<{ bookmarks: Array<{ id: string; title: string }> }>(
    "list_bookmarks",
  );
  assert(
    !listBmRes.data.bookmarks.some((b) => b.id === "bm-secret"),
    "Private bookmark leaked in list_bookmarks!",
  );

  const searchPrivate = await callTool<{ count: number }>("search_bookmarks", {
    query: "Banking",
  });
  assert(searchPrivate.data.count === 0, "Private bookmark leaked in search_bookmarks!");

  const dupRes = await callTool<{ duplicate_groups: Array<{ items: unknown[] }> }>(
    "find_duplicates",
  );
  assert(
    dupRes.data.duplicate_groups.length === 1,
    "Expected 1 duplicate group for Anthropic Docs",
  );

  const exportRes = await callTool<{ html: string }>("export_html");
  assert(exportRes.data.html.includes("Anthropic Docs"), "export_html missing visible bookmark");
  assert(
    !exportRes.data.html.includes("Secret Banking") &&
      !exportRes.data.html.includes("private-bank"),
    "Private bookmark leaked in export_html!",
  );
  console.log("✓ 4. MCP Read tools verified & private folder is 100% invisible");

  // 5. MCP Single Write: create_bookmark, create_folder, update_bookmark, move_bookmarks (1 ok, >1 blocked)
  const createdFolder = await callTool<{ folder: { id: string; title: string } }>("create_folder", {
    title: "Reading List",
    parent_id: "1",
  });
  assert(!createdFolder.isError, "create_folder failed");
  const newFolderId = createdFolder.data.folder.id;

  const createdBm = await callTool<{ bookmark: { id: string } }>("create_bookmark", {
    title: "Model Context Protocol",
    url: "https://modelcontextprotocol.io",
    parent_id: "1",
  });
  assert(!createdBm.isError, "create_bookmark failed");
  const newBmId = createdBm.data.bookmark.id;

  const updatedBm = await callTool<{ bookmark: { title: string } }>("update_bookmark", {
    id: newBmId,
    title: "MCP Specification",
  });
  assert(
    !updatedBm.isError && updatedBm.data.bookmark.title === "MCP Specification",
    "update_bookmark failed",
  );

  const singleMove = await callTool<{ moved: Array<{ parentId: string }> }>("move_bookmarks", {
    ids: [newBmId],
    destination_parent_id: newFolderId,
  });
  assert(
    !singleMove.isError && singleMove.data.moved[0]?.parentId === newFolderId,
    "single move failed",
  );

  const bulkMove = await callTool<{ error: string }>("move_bookmarks", {
    ids: [newBmId, "bm-1"],
    destination_parent_id: "folder-design",
  });
  assert(
    bulkMove.isError && bulkMove.data.error === "BULK_MOVE_REQUIRES_PLAN",
    "bulk move must be blocked!",
  );
  console.log("✓ 5. MCP Single Write verified & bulk move_bookmarks blocked");

  // 6. MCP Batch Plan Guardrail: propose_plan -> apply_plan before approval FAILS -> approve -> apply SUCCEEDS -> undo restores!
  const beforeCount = (await callTool<{ total: number }>("list_bookmarks")).data.total;
  const proposed = await callTool<{ plan_id: string; status: string }>("propose_plan", {
    title: "Deduplicate Anthropic Docs & organize",
    summary: "Delete duplicate copy and move Figma to Reading List",
    operations: [
      { type: "delete", id: "bm-2", reason: "Duplicate of Anthropic Docs" },
      {
        type: "move",
        id: "bm-3",
        destination_parent_id: newFolderId,
        reason: "Group reading items",
      },
    ],
  });
  assert(!proposed.isError && proposed.data.status === "pending", "propose_plan failed");
  const planId = proposed.data.plan_id;

  // Attempt apply BEFORE user approval -> MUST FAIL with PLAN_NOT_APPROVED
  const unapprovedApply = await callTool<{ error: string }>("apply_plan", { plan_id: planId });
  assert(
    unapprovedApply.isError && unapprovedApply.data.error === "PLAN_NOT_APPROVED",
    "apply_plan before approval MUST fail with PLAN_NOT_APPROVED",
  );

  // Mock user clicks Approve in Chrome Side Panel
  engine.approvePlanAsUser(planId);

  const approvedApply = await callTool<ApplyPlanResult>("apply_plan", { plan_id: planId });
  assert(
    !approvedApply.isError && approvedApply.data.deleted === 1 && approvedApply.data.moved === 1,
    "apply_plan failed",
  );

  const afterApplyCount = (await callTool<{ total: number }>("list_bookmarks")).data.total;
  assert(afterApplyCount === beforeCount - 1, "Expected 1 bookmark deleted after apply_plan");

  const undoRes = await callTool<{ undone_batch_id: string }>("undo_last_batch");
  assert(
    !undoRes.isError && undoRes.data.undone_batch_id === approvedApply.data.batch_id,
    "undo_last_batch failed",
  );

  const afterUndoCount = (await callTool<{ total: number }>("list_bookmarks")).data.total;
  assert(afterUndoCount === beforeCount, "undo_last_batch did not restore deleted bookmark!");
  console.log("✓ 6. Batch Plan guardrail (PLAN_NOT_APPROVED -> Approve -> Apply -> Undo) verified");

  // 7. Revoke Agent -> subsequent MCP call returns 401
  const revokeRes = await transport.fetch("/agentmarks/oauth/revoke", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token: accessToken }).toString(),
  });
  assert(revokeRes.status === 200, "OAuth revoke failed");

  const afterRevoke = await mcpCall("ping");
  assert(afterRevoke.status === 401, `Expected 401 after revocation, got ${afterRevoke.status}`);
  console.log("✓ 7. Agent revocation immediately rejected subsequent MCP call with 401");

  ws.close();
  console.log("\n✅ ALL E2E CHECKS PASSED!\n");
}

runE2E().catch((err) => {
  console.error("\n❌ E2E VERIFICATION FAILED:", err);
  process.exit(1);
});

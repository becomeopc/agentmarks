import { Database } from "bun:sqlite";
import {
  DeviceSessionCore,
  type ManagedWebSocket,
  type WsAttachment,
} from "../src/do/device-session.ts";
import { PairingRegistryCore } from "../src/do/pairing-registry.ts";
import { handleRelayFetch } from "../src/index.ts";
import type { RelayEnv, SqlCursorLike, SqlStorageLike, SqlValue } from "../src/types.ts";

export function createSqliteStorage(db: Database = new Database(":memory:")): {
  db: Database;
  sql: SqlStorageLike;
} {
  const sql: SqlStorageLike = {
    exec<T extends Record<string, SqlValue> = Record<string, SqlValue>>(
      query: string,
      ...bindings: unknown[]
    ): SqlCursorLike<T> {
      const trimmed = query.trimStart().toUpperCase();
      const stmt = db.prepare(query);
      const params = bindings as Parameters<typeof stmt.all>;
      if (
        trimmed.startsWith("SELECT") ||
        trimmed.startsWith("PRAGMA") ||
        trimmed.includes("RETURNING")
      ) {
        const rows = stmt.all(...params) as T[];
        return { toArray: () => rows };
      }
      stmt.run(...params);
      return { toArray: () => [] };
    },
  };
  return { db, sql };
}

export class MockExtensionClientSocket {
  public readonly received: unknown[] = [];
  public closed = false;
  public closeCode: number | null = null;
  public closeReason: string | null = null;

  private readonly serverSocket: MockServerSocket;
  private readonly onClientSend: (data: string) => Promise<void>;
  private readonly onClientClose: () => void;
  private readonly waiters: Array<{
    predicate: (msg: unknown) => boolean;
    resolve: (msg: unknown) => void;
  }> = [];
  private messageHandler?: (msg: unknown) => void | Promise<void>;

  constructor(
    serverSocket: MockServerSocket,
    onClientSend: (data: string) => Promise<void>,
    onClientClose: () => void,
  ) {
    this.serverSocket = serverSocket;
    this.onClientSend = onClientSend;
    this.onClientClose = onClientClose;
  }

  onMessage(handler: (msg: unknown) => void | Promise<void>): void {
    this.messageHandler = handler;
  }

  async sendJson(payload: unknown): Promise<void> {
    if (this.closed) throw new Error("Socket is closed");
    await this.onClientSend(JSON.stringify(payload));
  }

  async sendRaw(data: string): Promise<void> {
    if (this.closed) throw new Error("Socket is closed");
    await this.onClientSend(data);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.serverSocket.markClosed(1000, "Client closed");
    this.onClientClose();
  }

  deliverFromServer(raw: string): void {
    const parsed = JSON.parse(raw) as unknown;
    this.received.push(parsed);
    for (let i = 0; i < this.waiters.length; i++) {
      if (this.waiters[i]!.predicate(parsed)) {
        const [waiter] = this.waiters.splice(i, 1);
        waiter!.resolve(parsed);
        break;
      }
    }
    if (this.messageHandler) {
      void this.messageHandler(parsed);
    }
  }

  notifyServerClosed(code: number, reason: string): void {
    this.closed = true;
    this.closeCode = code;
    this.closeReason = reason;
  }

  waitForMessage<T = Record<string, unknown>>(
    predicate: (msg: Record<string, unknown>) => boolean,
    timeoutMs = 2000,
  ): Promise<T> {
    for (const existing of this.received) {
      if (
        existing &&
        typeof existing === "object" &&
        predicate(existing as Record<string, unknown>)
      ) {
        return Promise.resolve(existing as T);
      }
    }
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error("Timed out waiting for WebSocket message"));
      }, timeoutMs);
      this.waiters.push({
        predicate: (msg) =>
          Boolean(msg && typeof msg === "object" && predicate(msg as Record<string, unknown>)),
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg as T);
        },
      });
    });
  }
}

class MockServerSocket implements ManagedWebSocket {
  public closed = false;
  public closeCode: number | null = null;
  public closeReason: string | null = null;
  private attachment: WsAttachment | null = null;
  public client!: MockExtensionClientSocket;
  private readonly onCloseCallback: (ws: MockServerSocket) => void;

  constructor(onCloseCallback: (ws: MockServerSocket) => void) {
    this.onCloseCallback = onCloseCallback;
  }

  send(data: string): void {
    if (this.closed) throw new Error("Server WebSocket is closed");
    this.client.deliverFromServer(data);
  }

  close(code = 1000, reason = ""): void {
    if (this.closed) return;
    this.closed = true;
    this.closeCode = code;
    this.closeReason = reason;
    this.client.notifyServerClosed(code, reason);
    this.onCloseCallback(this);
  }

  markClosed(code: number, reason: string): void {
    this.closed = true;
    this.closeCode = code;
    this.closeReason = reason;
  }

  serializeAttachment(value: WsAttachment): void {
    this.attachment = { ...value };
  }

  deserializeAttachment(): WsAttachment | null {
    return this.attachment ? { ...this.attachment } : null;
  }
}

interface DeviceBucket {
  db: Database;
  core: DeviceSessionCore;
  sockets: Set<MockServerSocket>;
}

export class MockRelayRuntime {
  private currentTimeMs: number;
  private readonly registryDb: Database;
  private readonly registryCore: PairingRegistryCore;
  private readonly devices = new Map<string, DeviceBucket>();
  private readonly staticAssets = new Map<string, { body: string; contentType: string }>();
  public readonly env: RelayEnv;
  public readonly baseOrigin = "https://becomeopc.com";

  constructor(initialTimeMs = 1_760_000_000_000) {
    this.currentTimeMs = initialTimeMs;
    const reg = createSqliteStorage();
    this.registryDb = reg.db;
    this.registryCore = new PairingRegistryCore(reg.sql, () => this.currentTimeMs);

    this.staticAssets.set("/agentmarks/index.html", {
      body: "<!doctype html><title>AgentMarks</title><h1>Landing</h1>",
      contentType: "text/html; charset=utf-8",
    });
    this.staticAssets.set("/agentmarks/privacy/index.html", {
      body: "<!doctype html><title>Privacy</title><h1>Privacy Policy</h1>",
      contentType: "text/html; charset=utf-8",
    });
    this.staticAssets.set("/agentmarks/install/index.html", {
      body: "<!doctype html><title>Install</title><h1>Install</h1>",
      contentType: "text/html; charset=utf-8",
    });

    const pairingNamespace = {
      idFromName: (name: string) => ({ toString: () => name }) as DurableObjectId,
      get: () =>
        ({
          fetch: (input: RequestInfo | URL, init?: RequestInit) =>
            this.handlePairingInternalFetch(new Request(input, init)),
        }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace;

    const deviceNamespace = {
      idFromName: (name: string) => ({ toString: () => name }) as DurableObjectId,
      get: (id: DurableObjectId) =>
        ({
          fetch: (input: RequestInfo | URL, init?: RequestInit) =>
            this.handleDeviceInternalFetch(id.toString(), new Request(input, init)),
        }) as unknown as DurableObjectStub,
    } as unknown as DurableObjectNamespace;

    const assetsFetcher = {
      fetch: async (input: RequestInfo | URL) => {
        const req = input instanceof Request ? input : new Request(input);
        const pathname = new URL(req.url).pathname;
        const found = this.staticAssets.get(pathname);
        if (!found) return new Response("Not Found", { status: 404 });
        return new Response(found.body, {
          status: 200,
          headers: { "Content-Type": found.contentType },
        });
      },
    } as unknown as Fetcher;

    this.env = {
      ASSETS: assetsFetcher,
      PAIRING_REGISTRY: pairingNamespace,
      DEVICE_SESSION: deviceNamespace,
    };
  }

  now(): number {
    return this.currentTimeMs;
  }

  advanceTime(ms: number): void {
    this.currentTimeMs += ms;
  }

  private getOrCreateDevice(deviceId: string): DeviceBucket {
    let bucket = this.devices.get(deviceId);
    if (!bucket) {
      const storage = createSqliteStorage();
      const sockets = new Set<MockServerSocket>();
      const core = new DeviceSessionCore(
        storage.sql,
        {
          getWebSockets: () => Array.from(sockets).filter((s) => !s.closed),
          issuePairingCode: async (id) => this.registryCore.issuePairingCode(id),
        },
        { now: () => this.currentTimeMs, rpcTimeoutMs: 5_000 },
      );
      bucket = { db: storage.db, core, sockets };
      this.devices.set(deviceId, bucket);
    }
    return bucket;
  }

  private async handlePairingInternalFetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/internal/pairing/issue") {
      const body = (await request.json()) as { deviceId: string };
      return Response.json(this.registryCore.issuePairingCode(body.deviceId));
    }
    if (request.method === "POST" && url.pathname === "/internal/pairing/consume") {
      const body = (await request.json()) as { code: string; clientIp: string };
      const res = this.registryCore.consumePairingCode(body.code, body.clientIp);
      return Response.json(res, { status: res.ok ? 200 : res.status });
    }
    if (request.method === "POST" && url.pathname === "/internal/clients/register") {
      const body = (await request.json()) as {
        clientName?: unknown;
        redirectUris?: unknown;
        tokenEndpointAuthMethod?: unknown;
      };
      const res = this.registryCore.registerClient(body);
      return Response.json(res, { status: res.ok ? 201 : res.status });
    }
    if (request.method === "GET" && url.pathname === "/internal/clients/get") {
      const clientId = url.searchParams.get("clientId") ?? "";
      const client = this.registryCore.getClient(clientId);
      if (!client) return Response.json({ client: null }, { status: 404 });
      return Response.json({ client });
    }
    if (request.method === "POST" && url.pathname === "/internal/auth-codes/issue") {
      const body = (await request.json()) as {
        deviceId: string;
        clientId: string;
        clientName: string;
        redirectUri: string;
        codeChallenge: string;
        scope: string;
      };
      const issued = await this.registryCore.issueAuthCode(body);
      return Response.json(issued, { status: 201 });
    }
    if (request.method === "POST" && url.pathname === "/internal/auth-codes/consume") {
      const body = (await request.json()) as { code: string };
      const record = await this.registryCore.consumeAuthCode(body.code);
      if (!record) return Response.json({ record: null }, { status: 404 });
      return Response.json({ record });
    }
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  private async handleDeviceInternalFetch(deviceId: string, request: Request): Promise<Response> {
    const bucket = this.getOrCreateDevice(deviceId);
    const url = new URL(request.url);

    if (request.method === "POST" && url.pathname === "/internal/device/register") {
      const body = (await request.json()) as { deviceId: string; deviceSecretHash: string };
      const res = bucket.core.registerDevice(body.deviceId, body.deviceSecretHash);
      return Response.json(res, { status: res.ok ? 201 : 409 });
    }
    if (request.method === "POST" && url.pathname === "/internal/agents/authorize") {
      const body = (await request.json()) as {
        clientId: string;
        agentName: string;
        scope: string;
      };
      const tokens = await bucket.core.authorizeAgent(body);
      if (!tokens) return Response.json({ error: "device_not_found" }, { status: 404 });
      return Response.json(tokens, { status: 201 });
    }
    if (request.method === "POST" && url.pathname === "/internal/tokens/verify") {
      const body = (await request.json()) as { agentId: string; tokenHash: string };
      return Response.json(await bucket.core.verifyAccessToken(body.agentId, body.tokenHash));
    }
    if (request.method === "POST" && url.pathname === "/internal/tokens/refresh") {
      const body = (await request.json()) as {
        agentId: string;
        refreshTokenHash: string;
        clientId?: string;
      };
      const res = await bucket.core.rotateRefreshToken(body);
      return Response.json(res, {
        status: res.ok ? 200 : res.reason === "REVOKED" ? 401 : 400,
      });
    }
    if (request.method === "POST" && url.pathname === "/internal/tokens/revoke") {
      const body = (await request.json()) as { agentId: string; tokenHash: string };
      return Response.json({
        revoked: bucket.core.revokeAgentByTokenHash(body.agentId, body.tokenHash),
      });
    }
    if (request.method === "POST" && url.pathname === "/internal/audit/record") {
      const body = (await request.json()) as Parameters<DeviceSessionCore["recordAudit"]>[0];
      bucket.core.recordAudit(body);
      return Response.json({ ok: true });
    }
    if (request.method === "POST" && url.pathname === "/internal/rpc/call") {
      const body = (await request.json()) as Parameters<DeviceSessionCore["dispatchToolCall"]>[0];
      return Response.json(await bucket.core.dispatchToolCall(body));
    }
    if (request.method === "GET" && url.pathname === "/internal/state") {
      return Response.json(bucket.core.getSnapshot());
    }
    return Response.json({ error: "not_found" }, { status: 404 });
  }

  fetch(pathOrUrl: string, init?: RequestInit): Promise<Response> {
    const fullUrl = pathOrUrl.startsWith("http")
      ? pathOrUrl
      : `${this.baseOrigin}${pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`}`;
    return handleRelayFetch(new Request(fullUrl, init), this.env);
  }

  connectExtensionWs(deviceId: string): MockExtensionClientSocket {
    const bucket = this.getOrCreateDevice(deviceId);
    const serverSocket = new MockServerSocket((closedWs) => {
      bucket.sockets.delete(closedWs);
      bucket.core.handleWebSocketClose(closedWs);
    });
    const clientSocket = new MockExtensionClientSocket(
      serverSocket,
      async (raw) => {
        await bucket.core.handleWebSocketMessage(serverSocket, raw);
      },
      () => {
        bucket.sockets.delete(serverSocket);
        bucket.core.handleWebSocketClose(serverSocket);
      },
    );
    serverSocket.client = clientSocket;
    bucket.sockets.add(serverSocket);
    bucket.core.onWebSocketAccepted(serverSocket);
    return clientSocket;
  }

  triggerAuthTimeoutAlarm(deviceId: string): void {
    const bucket = this.devices.get(deviceId);
    bucket?.core.pruneUnauthenticatedSockets();
  }

  getDeviceState(deviceId: string) {
    return this.getOrCreateDevice(deviceId).core.getSnapshot();
  }

  dumpAllSqliteRows(deviceId: string): {
    deviceRows: Record<string, unknown[]>;
    registryRows: Record<string, unknown[]>;
  } {
    const bucket = this.getOrCreateDevice(deviceId);
    const readTables = (db: Database): Record<string, unknown[]> => {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as Array<{ name: string }>;
      const out: Record<string, unknown[]> = {};
      for (const t of tables) {
        out[t.name] = db.prepare(`SELECT * FROM "${t.name}"`).all();
      }
      return out;
    };
    return {
      deviceRows: readTables(bucket.db),
      registryRows: readTables(this.registryDb),
    };
  }
}

export function extractCsrfFromAuthorizeHtml(html: string): string {
  const match = html.match(/name="_csrf"\s+value="([^"]+)"/);
  if (!match?.[1]) {
    throw new Error("Could not extract _csrf hidden input from authorize HTML");
  }
  return match[1];
}

export function extractCookiePair(response: Response, cookieName = "am_csrf"): string {
  const setCookie = response.headers.get("Set-Cookie") ?? "";
  const match = setCookie.match(new RegExp(`${cookieName}=([^;]+)`));
  if (!match?.[1]) {
    throw new Error(`Could not extract ${cookieName} cookie from Set-Cookie header`);
  }
  return `${cookieName}=${match[1]}`;
}

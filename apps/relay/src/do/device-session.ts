import {
  ACCESS_TOKEN_TTL_SEC,
  type ConnectedAgentInfo,
  type ExtensionToRelayMessage,
  ExtensionToRelayMessageSchema,
  type McpToolName,
  type RelayAuditEntry,
  type RelayToExtensionMessage,
} from "@agentmarks/protocol";
import { z } from "zod";
import { constantTimeEqual, createAccessToken, createRefreshToken, sha256Hex } from "../crypto.ts";
import type {
  AccessTokenVerification,
  AuditRecordInput,
  AuthorizedAgentTokens,
  DeviceRpcOutcome,
  DeviceSessionStateSnapshot,
  RelayEnv,
  SqlStorageLike,
} from "../types.ts";

export const WS_AUTH_TIMEOUT_MS = 5_000;
export const RPC_TIMEOUT_MS = 30_000;
const MAX_AUDIT_ENTRIES = 500;
const IncomingWsMessageSchema = z.union(ExtensionToRelayMessageSchema.options);

export interface WsAttachment {
  authenticated: boolean;
  connectedAt: number;
  extensionVersion: string | null;
}

export interface ManagedWebSocket {
  send(data: string): void;
  close(code?: number, reason?: string): void;
  serializeAttachment(value: WsAttachment): void;
  deserializeAttachment(): WsAttachment | null;
}

interface PendingRpc {
  resolve: (outcome: DeviceRpcOutcome) => void;
  timer: ReturnType<typeof setTimeout>;
  startedAt: number;
  agentId: string;
  agentName: string;
  tool: McpToolName;
}

export interface DeviceSessionHooks {
  getWebSockets: () => ManagedWebSocket[];
  scheduleAuthTimeoutCheck?: (atMs: number) => Promise<void> | void;
  issuePairingCode: (deviceId: string) => Promise<{ code: string; expiresAt: number }>;
}

/**
 * Core DeviceSession state machine + SQLite persistence.
 *
 * ZERO-STORAGE INVARIANT:
 * - Only stores: deviceSecretHash, authorized agents (token hashes + metadata),
 *   and minimal audit metadata (id, timestamp, agentId, agentName, tool, status, durationMs).
 * - NEVER persists or logs bookmark titles, URLs, folders, plan payloads, or HTML exports.
 */
export class DeviceSessionCore {
  private readonly sql: SqlStorageLike;
  private readonly hooks: DeviceSessionHooks;
  private readonly now: () => number;
  private readonly rpcTimeoutMs: number;
  private readonly pendingRpcs = new Map<string, PendingRpc>();

  constructor(
    sql: SqlStorageLike,
    hooks: DeviceSessionHooks,
    options?: { now?: () => number; rpcTimeoutMs?: number },
  ) {
    this.sql = sql;
    this.hooks = hooks;
    this.now = options?.now ?? (() => Date.now());
    this.rpcTimeoutMs = options?.rpcTimeoutMs ?? RPC_TIMEOUT_MS;
    this.initSchema();
  }

  private initSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS device_config (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS agents (
        agent_id TEXT PRIMARY KEY,
        agent_name TEXT NOT NULL,
        client_id TEXT NOT NULL,
        scope TEXT NOT NULL,
        access_token_hash TEXT,
        access_token_expires_at INTEGER,
        refresh_token_hash TEXT,
        created_at INTEGER NOT NULL,
        last_used_at INTEGER,
        revoked INTEGER NOT NULL DEFAULT 0
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS audit_log (
        id TEXT PRIMARY KEY,
        timestamp INTEGER NOT NULL,
        agent_id TEXT NOT NULL,
        agent_name TEXT NOT NULL,
        tool TEXT NOT NULL,
        status TEXT NOT NULL,
        duration_ms INTEGER NOT NULL
      )
    `);
    this.sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_audit_log_ts
      ON audit_log (timestamp DESC)
    `);
  }

  private getConfig(key: string): string | null {
    const rows = this.sql
      .exec<{ value: string }>("SELECT value FROM device_config WHERE key = ?", key)
      .toArray();
    return rows[0]?.value ?? null;
  }

  registerDevice(deviceId: string, deviceSecretHash: string): { ok: boolean; error?: string } {
    const existing = this.getConfig("device_id");
    if (existing) {
      return { ok: false, error: "DEVICE_ALREADY_REGISTERED" };
    }
    this.sql.exec("INSERT INTO device_config (key, value) VALUES ('device_id', ?)", deviceId);
    this.sql.exec(
      "INSERT INTO device_config (key, value) VALUES ('device_secret_hash', ?)",
      deviceSecretHash,
    );
    this.sql.exec(
      "INSERT INTO device_config (key, value) VALUES ('created_at', ?)",
      String(this.now()),
    );
    return { ok: true };
  }

  getDeviceId(): string | null {
    return this.getConfig("device_id");
  }

  isRegistered(): boolean {
    return this.getConfig("device_secret_hash") !== null;
  }

  listConnectedAgents(): ConnectedAgentInfo[] {
    const rows = this.sql
      .exec<{
        agent_id: string;
        agent_name: string;
        client_id: string;
        created_at: number;
        last_used_at: number | null;
      }>(
        `SELECT agent_id, agent_name, client_id, created_at, last_used_at
         FROM agents WHERE revoked = 0 ORDER BY created_at DESC`,
      )
      .toArray();

    return rows.map((row) => ({
      agentId: row.agent_id,
      agentName: row.agent_name,
      clientId: row.client_id,
      createdAt: row.created_at,
      lastUsedAt: row.last_used_at,
    }));
  }

  listAuditLog(limit = 100): RelayAuditEntry[] {
    const safeLimit = Math.max(1, Math.min(limit, MAX_AUDIT_ENTRIES));
    const rows = this.sql
      .exec<{
        id: string;
        timestamp: number;
        agent_id: string;
        agent_name: string;
        tool: string;
        status: string;
        duration_ms: number;
      }>(
        `SELECT id, timestamp, agent_id, agent_name, tool, status, duration_ms
         FROM audit_log ORDER BY timestamp DESC LIMIT ?`,
        safeLimit,
      )
      .toArray();

    return rows.map((row) => ({
      id: row.id,
      timestamp: row.timestamp,
      agentId: row.agent_id,
      agentName: row.agent_name,
      tool: row.tool as McpToolName,
      status: row.status as "ok" | "error" | "blocked",
      durationMs: row.duration_ms,
    }));
  }

  recordAudit(entry: AuditRecordInput): void {
    const id = crypto.randomUUID();
    const timestamp = this.now();
    this.sql.exec(
      `INSERT INTO audit_log (id, timestamp, agent_id, agent_name, tool, status, duration_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      timestamp,
      entry.agentId,
      entry.agentName,
      entry.tool,
      entry.status,
      Math.max(0, Math.round(entry.durationMs)),
    );
    // Keep audit table bounded
    this.sql.exec(
      `DELETE FROM audit_log WHERE id NOT IN (
         SELECT id FROM audit_log ORDER BY timestamp DESC LIMIT ?
       )`,
      MAX_AUDIT_ENTRIES,
    );
  }

  async authorizeAgent(params: {
    clientId: string;
    agentName: string;
    scope: string;
  }): Promise<AuthorizedAgentTokens | null> {
    const deviceId = this.getDeviceId();
    if (!deviceId) return null;

    const now = this.now();
    const agentId = crypto.randomUUID();
    const accessToken = createAccessToken(deviceId, agentId);
    const refreshToken = createRefreshToken(deviceId, agentId);
    const [accessTokenHash, refreshTokenHash] = await Promise.all([
      sha256Hex(accessToken),
      sha256Hex(refreshToken),
    ]);
    const accessTokenExpiresAt = now + ACCESS_TOKEN_TTL_SEC * 1000;

    this.sql.exec(
      `INSERT INTO agents
        (agent_id, agent_name, client_id, scope, access_token_hash, access_token_expires_at, refresh_token_hash, created_at, last_used_at, revoked)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0)`,
      agentId,
      params.agentName,
      params.clientId,
      params.scope,
      accessTokenHash,
      accessTokenExpiresAt,
      refreshTokenHash,
      now,
    );

    this.notifyAgentsUpdated();

    return {
      agentId,
      agentName: params.agentName,
      accessToken,
      refreshToken,
      expiresIn: ACCESS_TOKEN_TTL_SEC,
      scope: params.scope,
    };
  }

  async verifyAccessToken(agentId: string, tokenHash: string): Promise<AccessTokenVerification> {
    const rows = this.sql
      .exec<{
        agent_id: string;
        agent_name: string;
        client_id: string;
        scope: string;
        access_token_hash: string | null;
        access_token_expires_at: number | null;
        revoked: number;
      }>(
        `SELECT agent_id, agent_name, client_id, scope, access_token_hash, access_token_expires_at, revoked
         FROM agents WHERE agent_id = ?`,
        agentId,
      )
      .toArray();

    const row = rows[0];
    if (!row) return { valid: false, reason: "INVALID" };
    if (row.revoked !== 0 || !row.access_token_hash) {
      return { valid: false, reason: "REVOKED" };
    }
    if (!constantTimeEqual(row.access_token_hash, tokenHash)) {
      return { valid: false, reason: "INVALID" };
    }
    if (row.access_token_expires_at !== null && row.access_token_expires_at <= this.now()) {
      return { valid: false, reason: "EXPIRED" };
    }

    return {
      valid: true,
      agentId: row.agent_id,
      agentName: row.agent_name,
      clientId: row.client_id,
      scope: row.scope,
    };
  }

  async rotateRefreshToken(params: {
    agentId: string;
    refreshTokenHash: string;
    clientId?: string;
  }): Promise<
    | { ok: true; tokens: AuthorizedAgentTokens }
    | { ok: false; reason: "REVOKED" | "INVALID" | "CLIENT_MISMATCH" }
  > {
    const deviceId = this.getDeviceId();
    if (!deviceId) return { ok: false, reason: "INVALID" };

    const rows = this.sql
      .exec<{
        agent_id: string;
        agent_name: string;
        client_id: string;
        scope: string;
        refresh_token_hash: string | null;
        revoked: number;
      }>(
        `SELECT agent_id, agent_name, client_id, scope, refresh_token_hash, revoked
         FROM agents WHERE agent_id = ?`,
        params.agentId,
      )
      .toArray();

    const row = rows[0];
    if (!row) return { ok: false, reason: "INVALID" };
    if (row.revoked !== 0 || !row.refresh_token_hash) {
      return { ok: false, reason: "REVOKED" };
    }
    if (params.clientId && params.clientId !== row.client_id) {
      return { ok: false, reason: "CLIENT_MISMATCH" };
    }
    if (!constantTimeEqual(row.refresh_token_hash, params.refreshTokenHash)) {
      return { ok: false, reason: "INVALID" };
    }

    // Rotate both access token and refresh token atomically (guarded by current refresh_token_hash)
    const now = this.now();
    const newAccessToken = createAccessToken(deviceId, row.agent_id);
    const newRefreshToken = createRefreshToken(deviceId, row.agent_id);
    const [newAccessHash, newRefreshHash] = await Promise.all([
      sha256Hex(newAccessToken),
      sha256Hex(newRefreshToken),
    ]);
    const newExpiresAt = now + ACCESS_TOKEN_TTL_SEC * 1000;

    // Re-check synchronously right before UPDATE to eliminate TOCTOU across the await above
    const recheck = this.sql
      .exec<{ refresh_token_hash: string | null; revoked: number }>(
        `SELECT refresh_token_hash, revoked FROM agents WHERE agent_id = ?`,
        row.agent_id,
      )
      .toArray()[0];
    if (
      !recheck ||
      recheck.revoked !== 0 ||
      !recheck.refresh_token_hash ||
      !constantTimeEqual(recheck.refresh_token_hash, params.refreshTokenHash)
    ) {
      this.revokeAgentById(row.agent_id);
      return { ok: false, reason: "REVOKED" };
    }

    this.sql.exec(
      `UPDATE agents
       SET access_token_hash = ?, access_token_expires_at = ?, refresh_token_hash = ?, last_used_at = ?
       WHERE agent_id = ? AND revoked = 0 AND refresh_token_hash = ?`,
      newAccessHash,
      newExpiresAt,
      newRefreshHash,
      now,
      row.agent_id,
      params.refreshTokenHash,
    );

    return {
      ok: true,
      tokens: {
        agentId: row.agent_id,
        agentName: row.agent_name,
        accessToken: newAccessToken,
        refreshToken: newRefreshToken,
        expiresIn: ACCESS_TOKEN_TTL_SEC,
        scope: row.scope,
      },
    };
  }

  revokeAgentById(agentId: string): boolean {
    const rows = this.sql
      .exec<{ agent_id: string; revoked: number }>(
        "SELECT agent_id, revoked FROM agents WHERE agent_id = ?",
        agentId,
      )
      .toArray();
    const row = rows[0];
    if (!row) return false;
    this.sql.exec(
      `UPDATE agents
       SET revoked = 1, access_token_hash = NULL, refresh_token_hash = NULL
       WHERE agent_id = ?`,
      agentId,
    );
    this.notifyAgentsUpdated();
    return true;
  }

  revokeAgentByTokenHash(agentId: string, tokenHash: string): boolean {
    const rows = this.sql
      .exec<{
        agent_id: string;
        access_token_hash: string | null;
        refresh_token_hash: string | null;
        revoked: number;
      }>(
        `SELECT agent_id, access_token_hash, refresh_token_hash, revoked
         FROM agents WHERE agent_id = ?`,
        agentId,
      )
      .toArray();

    const row = rows[0];
    if (!row || row.revoked !== 0) return false;

    const matchesAccess =
      row.access_token_hash !== null && constantTimeEqual(row.access_token_hash, tokenHash);
    const matchesRefresh =
      row.refresh_token_hash !== null && constantTimeEqual(row.refresh_token_hash, tokenHash);

    if (!matchesAccess && !matchesRefresh) {
      return false;
    }

    return this.revokeAgentById(agentId);
  }

  private getAuthenticatedSocket(): ManagedWebSocket | null {
    const sockets = this.hooks.getWebSockets();
    for (const ws of sockets) {
      const att = ws.deserializeAttachment();
      if (att?.authenticated) {
        return ws;
      }
    }
    return null;
  }

  private sendToSocket(ws: ManagedWebSocket, msg: RelayToExtensionMessage): void {
    ws.send(JSON.stringify(msg));
  }

  notifyAgentsUpdated(): void {
    const ws = this.getAuthenticatedSocket();
    if (!ws) return;
    try {
      this.sendToSocket(ws, {
        type: "agents_updated",
        connectedAgents: this.listConnectedAgents(),
      });
    } catch {
      // Socket may have just closed; ignore
    }
  }

  onWebSocketAccepted(ws: ManagedWebSocket): void {
    const connectedAt = this.now();
    ws.serializeAttachment({
      authenticated: false,
      connectedAt,
      extensionVersion: null,
    });
    void this.hooks.scheduleAuthTimeoutCheck?.(connectedAt + WS_AUTH_TIMEOUT_MS);
  }

  pruneUnauthenticatedSockets(): void {
    const now = this.now();
    for (const ws of this.hooks.getWebSockets()) {
      const att = ws.deserializeAttachment();
      if (!att || (!att.authenticated && now - att.connectedAt >= WS_AUTH_TIMEOUT_MS)) {
        try {
          ws.close(4001, "Authentication timeout");
        } catch {
          // ignore
        }
      }
    }
  }

  async handleWebSocketMessage(
    ws: ManagedWebSocket,
    rawMessage: string | ArrayBuffer,
  ): Promise<void> {
    const text =
      typeof rawMessage === "string"
        ? rawMessage
        : new TextDecoder().decode(new Uint8Array(rawMessage));

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(text);
    } catch {
      const att = ws.deserializeAttachment();
      if (!att?.authenticated) {
        ws.close(4001, "Invalid hello payload");
      } else {
        this.sendToSocket(ws, {
          type: "error",
          code: "INVALID_JSON",
          message: "Malformed JSON message",
        });
      }
      return;
    }

    const parsed = IncomingWsMessageSchema.safeParse(rawJson);
    if (!parsed.success) {
      const att = ws.deserializeAttachment();
      if (!att?.authenticated) {
        this.sendToSocket(ws, {
          type: "error",
          code: "UNAUTHORIZED",
          message: "First WebSocket message must be a valid hello handshake",
        });
        ws.close(4001, "Unauthorized");
      } else {
        this.sendToSocket(ws, {
          type: "error",
          code: "INVALID_MESSAGE",
          message: "Invalid WebSocket message schema",
        });
      }
      return;
    }

    const msg: ExtensionToRelayMessage = parsed.data;

    const att = ws.deserializeAttachment();
    if (!att || !att.authenticated) {
      await this.handleUnauthenticatedMessage(ws, att, msg);
      return;
    }

    switch (msg.type) {
      case "ping": {
        this.sendToSocket(ws, {
          type: "pong",
          ts: typeof msg.ts === "number" ? msg.ts : this.now(),
        });
        return;
      }
      case "request_pairing_code": {
        const deviceId = this.getDeviceId();
        if (!deviceId) {
          this.sendToSocket(ws, {
            type: "error",
            code: "DEVICE_NOT_REGISTERED",
            message: "Device is not registered",
          });
          return;
        }
        try {
          const { code, expiresAt } = await this.hooks.issuePairingCode(deviceId);
          this.sendToSocket(ws, { type: "pairing_code", code, expiresAt });
        } catch {
          this.sendToSocket(ws, {
            type: "error",
            code: "PAIRING_CODE_FAILED",
            message: "Failed to generate pairing code",
          });
        }
        return;
      }
      case "revoke_agent": {
        if (typeof msg.agentId === "string" && msg.agentId.length > 0) {
          this.revokeAgentById(msg.agentId);
        }
        return;
      }
      case "rpc_response": {
        this.handleRpcResponse(msg);
        return;
      }
      case "hello": {
        // Re-sending hello on an already authenticated socket simply acks current state
        const deviceId = this.getDeviceId();
        if (deviceId) {
          this.sendToSocket(ws, {
            type: "hello_ack",
            deviceId,
            connectedAgents: this.listConnectedAgents(),
            pairingCode: null,
          });
        }
        return;
      }
      default: {
        this.sendToSocket(ws, {
          type: "error",
          code: "UNKNOWN_MESSAGE_TYPE",
          message: "Unsupported message type",
        });
      }
    }
  }

  private async handleUnauthenticatedMessage(
    ws: ManagedWebSocket,
    att: WsAttachment | null,
    msg: ExtensionToRelayMessage,
  ): Promise<void> {
    const now = this.now();
    if (att && now - att.connectedAt > WS_AUTH_TIMEOUT_MS) {
      this.sendToSocket(ws, {
        type: "error",
        code: "AUTH_TIMEOUT",
        message: "Authentication window expired",
      });
      ws.close(4001, "Authentication timeout");
      return;
    }

    if (
      msg.type !== "hello" ||
      typeof msg.deviceId !== "string" ||
      typeof msg.deviceSecret !== "string"
    ) {
      this.sendToSocket(ws, {
        type: "error",
        code: "UNAUTHORIZED",
        message: "First WebSocket message must be a valid hello handshake",
      });
      ws.close(4001, "Unauthorized");
      return;
    }

    const storedDeviceId = this.getConfig("device_id");
    const storedSecretHash = this.getConfig("device_secret_hash");
    if (!storedDeviceId || !storedSecretHash || msg.deviceId !== storedDeviceId) {
      this.sendToSocket(ws, {
        type: "error",
        code: "UNAUTHORIZED",
        message: "Invalid device credentials",
      });
      ws.close(4001, "Unauthorized");
      return;
    }

    const providedHash = await sha256Hex(msg.deviceSecret);
    if (!constantTimeEqual(providedHash, storedSecretHash)) {
      this.sendToSocket(ws, {
        type: "error",
        code: "UNAUTHORIZED",
        message: "Invalid device credentials",
      });
      ws.close(4001, "Unauthorized");
      return;
    }

    // Close any older authenticated sockets for this device
    for (const existing of this.hooks.getWebSockets()) {
      if (existing !== ws && existing.deserializeAttachment()?.authenticated) {
        try {
          existing.close(4000, "Superseded by newer extension connection");
        } catch {
          // ignore
        }
      }
    }

    ws.serializeAttachment({
      authenticated: true,
      connectedAt: att?.connectedAt ?? now,
      extensionVersion: typeof msg.extensionVersion === "string" ? msg.extensionVersion : "unknown",
    });

    this.sendToSocket(ws, {
      type: "hello_ack",
      deviceId: storedDeviceId,
      connectedAgents: this.listConnectedAgents(),
      pairingCode: null,
    });
  }

  handleWebSocketClose(ws: ManagedWebSocket): void {
    const att = ws.deserializeAttachment();
    if (!att?.authenticated) return;

    // Only reject pending RPCs if no other authenticated socket remains
    const stillConnected = this.hooks
      .getWebSockets()
      .some((other) => other !== ws && other.deserializeAttachment()?.authenticated);

    if (!stillConnected) {
      for (const [requestId, pending] of this.pendingRpcs.entries()) {
        clearTimeout(pending.timer);
        this.pendingRpcs.delete(requestId);
        const durationMs = Math.max(0, this.now() - pending.startedAt);
        this.recordAudit({
          agentId: pending.agentId,
          agentName: pending.agentName,
          tool: pending.tool,
          status: "error",
          durationMs,
        });
        pending.resolve({
          ok: false,
          code: "EXTENSION_DISCONNECTED",
          message: "Chrome extension disconnected before completing the request.",
          durationMs,
        });
      }
    }
  }

  private handleRpcResponse(msg: Extract<ExtensionToRelayMessage, { type: "rpc_response" }>): void {
    const pending = this.pendingRpcs.get(msg.requestId);
    if (!pending) return;

    clearTimeout(pending.timer);
    this.pendingRpcs.delete(msg.requestId);
    const durationMs = Math.max(0, this.now() - pending.startedAt);

    if (msg.ok) {
      this.recordAudit({
        agentId: pending.agentId,
        agentName: pending.agentName,
        tool: pending.tool,
        status: "ok",
        durationMs,
      });
      pending.resolve({
        ok: true,
        result: msg.result,
        durationMs,
      });
    } else {
      this.recordAudit({
        agentId: pending.agentId,
        agentName: pending.agentName,
        tool: pending.tool,
        status: "error",
        durationMs,
      });
      pending.resolve({
        ok: false,
        code: msg.error?.code || "EXTENSION_ERROR",
        message: msg.error?.message || "Extension returned an error",
        durationMs,
      });
    }
  }

  /**
   * Forward an MCP tool call transiently in memory to the connected Chrome extension.
   * Bookmark payloads are NEVER persisted to SQLite or logged.
   */
  async dispatchToolCall(params: {
    tool: McpToolName;
    args: Record<string, unknown>;
    agentId: string;
    agentName: string;
  }): Promise<DeviceRpcOutcome> {
    const ws = this.getAuthenticatedSocket();
    const startedAt = this.now();

    this.sql.exec(
      "UPDATE agents SET last_used_at = ? WHERE agent_id = ?",
      startedAt,
      params.agentId,
    );

    if (!ws) {
      this.recordAudit({
        agentId: params.agentId,
        agentName: params.agentName,
        tool: params.tool,
        status: "error",
        durationMs: 0,
      });
      return {
        ok: false,
        code: "EXTENSION_OFFLINE",
        message:
          "Your Chrome extension is currently offline. Please open Chrome with the AgentMarks extension installed and connected, then retry.",
        durationMs: 0,
      };
    }

    const requestId = crypto.randomUUID();
    return new Promise<DeviceRpcOutcome>((resolve) => {
      const timer = setTimeout(() => {
        const pending = this.pendingRpcs.get(requestId);
        if (!pending) return;
        this.pendingRpcs.delete(requestId);
        const durationMs = Math.max(0, this.now() - startedAt);
        this.recordAudit({
          agentId: params.agentId,
          agentName: params.agentName,
          tool: params.tool,
          status: "error",
          durationMs,
        });
        resolve({
          ok: false,
          code: "EXTENSION_TIMEOUT",
          message:
            "Timed out waiting for Chrome extension response (30s). Ensure Chrome is awake and AgentMarks is connected.",
          durationMs,
        });
      }, this.rpcTimeoutMs);

      this.pendingRpcs.set(requestId, {
        resolve,
        timer,
        startedAt,
        agentId: params.agentId,
        agentName: params.agentName,
        tool: params.tool,
      });

      try {
        this.sendToSocket(ws, {
          type: "rpc_request",
          requestId,
          tool: params.tool,
          args: params.args,
          agentId: params.agentId,
          agentName: params.agentName,
        });
      } catch {
        clearTimeout(timer);
        this.pendingRpcs.delete(requestId);
        const durationMs = Math.max(0, this.now() - startedAt);
        this.recordAudit({
          agentId: params.agentId,
          agentName: params.agentName,
          tool: params.tool,
          status: "error",
          durationMs,
        });
        resolve({
          ok: false,
          code: "EXTENSION_OFFLINE",
          message:
            "Failed to reach Chrome extension WebSocket. Please reconnect AgentMarks in Chrome.",
          durationMs,
        });
      }
    });
  }

  getSnapshot(): DeviceSessionStateSnapshot {
    return {
      deviceId: this.getDeviceId(),
      connected: this.getAuthenticatedSocket() !== null,
      connectedAgents: this.listConnectedAgents(),
      auditLog: this.listAuditLog(100),
    };
  }
}

export class DeviceSession {
  private readonly ctx: DurableObjectState;
  private readonly env: RelayEnv;
  private readonly core: DeviceSessionCore;

  constructor(ctx: DurableObjectState, env: RelayEnv) {
    this.ctx = ctx;
    this.env = env;
    this.core = new DeviceSessionCore(ctx.storage.sql, {
      getWebSockets: () => this.ctx.getWebSockets() as unknown as ManagedWebSocket[],
      scheduleAuthTimeoutCheck: async (atMs) => {
        const existing = await this.ctx.storage.getAlarm();
        if (existing === null || atMs < existing) {
          await this.ctx.storage.setAlarm(atMs);
        }
      },
      issuePairingCode: async (deviceId) => {
        const registryId = this.env.PAIRING_REGISTRY.idFromName("global");
        const stub = this.env.PAIRING_REGISTRY.get(registryId);
        const res = await stub.fetch("https://internal/internal/pairing/issue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ deviceId }),
        });
        if (!res.ok) {
          throw new Error(`PairingRegistry error: ${res.status}`);
        }
        return (await res.json()) as { code: string; expiresAt: number };
      },
    });
  }

  async alarm(): Promise<void> {
    this.core.pruneUnauthenticatedSockets();
    let earliestDeadline: number | null = null;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as {
        authenticated?: boolean;
        connectedAt?: number;
      } | null;
      if (att && !att.authenticated && typeof att.connectedAt === "number") {
        const deadline = att.connectedAt + 5000;
        if (earliestDeadline === null || deadline < earliestDeadline) {
          earliestDeadline = deadline;
        }
      }
    }
    if (earliestDeadline !== null) {
      await this.ctx.storage.setAlarm(earliestDeadline);
    }
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    await this.core.handleWebSocketMessage(ws as unknown as ManagedWebSocket, message);
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    this.core.handleWebSocketClose(ws as unknown as ManagedWebSocket);
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    this.core.handleWebSocketClose(ws as unknown as ManagedWebSocket);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // WebSocket upgrade from Chrome extension
    if (request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair) as [WebSocket, WebSocket];
      this.ctx.acceptWebSocket(server);
      this.core.onWebSocketAccepted(server as unknown as ManagedWebSocket);
      return new Response(null, { status: 101, webSocket: client });
    }

    try {
      if (request.method === "POST" && url.pathname === "/internal/device/register") {
        const body = (await request.json()) as { deviceId: string; deviceSecretHash: string };
        const result = this.core.registerDevice(body.deviceId, body.deviceSecretHash);
        return Response.json(result, { status: result.ok ? 201 : 409 });
      }

      if (request.method === "POST" && url.pathname === "/internal/agents/authorize") {
        const body = (await request.json()) as {
          clientId: string;
          agentName: string;
          scope: string;
        };
        const tokens = await this.core.authorizeAgent(body);
        if (!tokens) return Response.json({ error: "device_not_found" }, { status: 404 });
        return Response.json(tokens, { status: 201 });
      }

      if (request.method === "POST" && url.pathname === "/internal/tokens/verify") {
        const body = (await request.json()) as { agentId: string; tokenHash: string };
        const result = await this.core.verifyAccessToken(body.agentId, body.tokenHash);
        return Response.json(result);
      }

      if (request.method === "POST" && url.pathname === "/internal/tokens/refresh") {
        const body = (await request.json()) as {
          agentId: string;
          refreshTokenHash: string;
          clientId?: string;
        };
        const result = await this.core.rotateRefreshToken(body);
        return Response.json(result, {
          status: result.ok ? 200 : result.reason === "REVOKED" ? 401 : 400,
        });
      }

      if (request.method === "POST" && url.pathname === "/internal/tokens/revoke") {
        const body = (await request.json()) as { agentId: string; tokenHash: string };
        const revoked = this.core.revokeAgentByTokenHash(body.agentId, body.tokenHash);
        return Response.json({ revoked });
      }

      if (request.method === "POST" && url.pathname === "/internal/audit/record") {
        const body = (await request.json()) as AuditRecordInput;
        this.core.recordAudit(body);
        return Response.json({ ok: true });
      }

      if (request.method === "POST" && url.pathname === "/internal/rpc/call") {
        const body = (await request.json()) as {
          tool: McpToolName;
          args: Record<string, unknown>;
          agentId: string;
          agentName: string;
        };
        const outcome = await this.core.dispatchToolCall(body);
        return Response.json(outcome);
      }

      if (request.method === "GET" && url.pathname === "/internal/state") {
        return Response.json(this.core.getSnapshot());
      }

      return Response.json({ error: "not_found" }, { status: 404 });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Internal error";
      return Response.json({ error: "internal_error", message }, { status: 500 });
    }
  }
}

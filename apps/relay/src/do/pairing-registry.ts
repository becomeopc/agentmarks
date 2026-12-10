import {
  AUTH_CODE_TTL_MS,
  isAllowedOAuthRedirectUri,
  isValidPairingCode,
  MAX_PAIRING_ATTEMPTS_PER_WINDOW,
  normalizePairingCode,
  PAIRING_CODE_TTL_MS,
  PAIRING_RATE_WINDOW_MS,
} from "@agentmarks/protocol";
import { generatePairingCode, randomBase64Url, sha256Hex } from "../crypto.ts";
import type { AuthCodeRecord, RegisteredOAuthClient, SqlStorageLike } from "../types.ts";

export interface IssuePairingCodeResult {
  code: string;
  expiresAt: number;
}

export type ConsumePairingCodeResult =
  | { ok: true; deviceId: string }
  | { ok: false; error: "INVALID_OR_EXPIRED_CODE"; status: 400 }
  | { ok: false; error: "RATE_LIMITED"; status: 429; retryAfterSec: number };

export interface RegisterClientInput {
  clientName?: unknown;
  redirectUris?: unknown;
  tokenEndpointAuthMethod?: unknown;
}

export type RegisterClientResult =
  | { ok: true; client: RegisteredOAuthClient }
  | { ok: false; error: string; description: string; status: 400 };

export class PairingRegistryCore {
  private readonly sql: SqlStorageLike;
  private readonly now: () => number;

  constructor(sql: SqlStorageLike, now: () => number = () => Date.now()) {
    this.sql = sql;
    this.now = now;
    this.initSchema();
  }

  private initSchema(): void {
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS pairing_codes (
        code TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        used INTEGER NOT NULL DEFAULT 0
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS oauth_clients (
        client_id TEXT PRIMARY KEY,
        client_name TEXT NOT NULL,
        redirect_uris TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS auth_codes (
        code_hash TEXT PRIMARY KEY,
        device_id TEXT NOT NULL,
        client_id TEXT NOT NULL,
        client_name TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        code_challenge TEXT NOT NULL,
        scope TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        used INTEGER NOT NULL DEFAULT 0
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        ip TEXT NOT NULL,
        attempted_at INTEGER NOT NULL
      )
    `);
    this.sql.exec(`
      CREATE INDEX IF NOT EXISTS idx_rate_limits_ip_time
      ON rate_limits (ip, attempted_at)
    `);
  }

  issuePairingCode(deviceId: string): IssuePairingCodeResult {
    const now = this.now();
    // Clean expired codes and retire prior unused codes for this device
    this.sql.exec(
      "DELETE FROM pairing_codes WHERE expires_at <= ? OR (device_id = ? AND used = 0)",
      now,
      deviceId,
    );

    const expiresAt = now + PAIRING_CODE_TTL_MS;
    for (let attempt = 0; attempt < 16; attempt++) {
      const code = generatePairingCode();
      const existing = this.sql
        .exec<{ code: string }>("SELECT code FROM pairing_codes WHERE code = ?", code)
        .toArray();
      if (existing.length === 0) {
        this.sql.exec(
          "INSERT INTO pairing_codes (code, device_id, expires_at, used) VALUES (?, ?, ?, 0)",
          code,
          deviceId,
          expiresAt,
        );
        return { code, expiresAt };
      }
    }
    throw new Error("Failed to allocate a unique pairing code");
  }

  consumePairingCode(rawCode: string, clientIp: string): ConsumePairingCodeResult {
    const now = this.now();
    const windowStart = now - PAIRING_RATE_WINDOW_MS;
    const ipKey = clientIp.trim() || "unknown";

    // Prune stale rate-limit records for this IP
    this.sql.exec("DELETE FROM rate_limits WHERE ip = ? AND attempted_at <= ?", ipKey, windowStart);

    const recentFailures = this.sql
      .exec<{ attempted_at: number }>(
        "SELECT attempted_at FROM rate_limits WHERE ip = ? AND attempted_at > ? ORDER BY attempted_at ASC",
        ipKey,
        windowStart,
      )
      .toArray();

    if (recentFailures.length >= MAX_PAIRING_ATTEMPTS_PER_WINDOW) {
      const oldest = recentFailures[0]!.attempted_at;
      const retryAfterSec = Math.max(1, Math.ceil((oldest + PAIRING_RATE_WINDOW_MS - now) / 1000));
      return { ok: false, error: "RATE_LIMITED", status: 429, retryAfterSec };
    }

    const normalized = normalizePairingCode(rawCode);
    if (!isValidPairingCode(normalized)) {
      this.recordFailedAttempt(ipKey, now);
      return { ok: false, error: "INVALID_OR_EXPIRED_CODE", status: 400 };
    }

    const rows = this.sql
      .exec<{ code: string; device_id: string; expires_at: number; used: number }>(
        "SELECT code, device_id, expires_at, used FROM pairing_codes WHERE code = ?",
        normalized,
      )
      .toArray();

    const row = rows[0];
    if (!row || row.used !== 0 || row.expires_at <= now) {
      this.recordFailedAttempt(ipKey, now);
      return { ok: false, error: "INVALID_OR_EXPIRED_CODE", status: 400 };
    }

    // Strictly single-use: atomically mark consumed
    this.sql.exec("UPDATE pairing_codes SET used = 1 WHERE code = ? AND used = 0", normalized);
    return { ok: true, deviceId: row.device_id };
  }

  private recordFailedAttempt(ipKey: string, now: number): void {
    this.sql.exec("INSERT INTO rate_limits (ip, attempted_at) VALUES (?, ?)", ipKey, now);
  }

  registerClient(input: RegisterClientInput): RegisterClientResult {
    const { redirectUris, clientName, tokenEndpointAuthMethod } = input;
    if (!Array.isArray(redirectUris) || redirectUris.length === 0 || redirectUris.length > 20) {
      return {
        ok: false,
        error: "invalid_redirect_uri",
        description: "redirect_uris must be a non-empty array of valid URIs.",
        status: 400,
      };
    }

    const normalizedUris: string[] = [];
    for (const raw of redirectUris) {
      if (typeof raw !== "string" || !isAllowedOAuthRedirectUri(raw)) {
        return {
          ok: false,
          error: "invalid_redirect_uri",
          description: `Disallowed or malformed redirect_uri: ${String(raw)}`,
          status: 400,
        };
      }
      if (!normalizedUris.includes(raw)) {
        normalizedUris.push(raw);
      }
    }

    if (tokenEndpointAuthMethod !== undefined && tokenEndpointAuthMethod !== "none") {
      return {
        ok: false,
        error: "invalid_client_metadata",
        description: "Only public PKCE clients (token_endpoint_auth_method: 'none') are supported.",
        status: 400,
      };
    }

    const rawName = typeof clientName === "string" ? clientName.trim() : "";
    const safeName = rawName.length > 0 ? rawName.slice(0, 80) : "MCP Agent";

    const clientId = `am_client_${randomBase64Url(18)}`;
    const createdAt = this.now();

    this.sql.exec(
      "INSERT INTO oauth_clients (client_id, client_name, redirect_uris, created_at) VALUES (?, ?, ?, ?)",
      clientId,
      safeName,
      JSON.stringify(normalizedUris),
      createdAt,
    );

    return {
      ok: true,
      client: {
        clientId,
        clientName: safeName,
        redirectUris: normalizedUris,
        createdAt,
      },
    };
  }

  getClient(clientId: string): RegisteredOAuthClient | null {
    const rows = this.sql
      .exec<{ client_id: string; client_name: string; redirect_uris: string; created_at: number }>(
        "SELECT client_id, client_name, redirect_uris, created_at FROM oauth_clients WHERE client_id = ?",
        clientId,
      )
      .toArray();
    const row = rows[0];
    if (!row) return null;
    try {
      const redirectUris = JSON.parse(row.redirect_uris) as string[];
      return {
        clientId: row.client_id,
        clientName: row.client_name,
        redirectUris,
        createdAt: row.created_at,
      };
    } catch {
      return null;
    }
  }

  async issueAuthCode(
    params: Omit<AuthCodeRecord, "expiresAt">,
  ): Promise<{ code: string; expiresAt: number }> {
    const now = this.now();
    this.sql.exec("DELETE FROM auth_codes WHERE expires_at <= ?", now);

    const code = `am_ac_${randomBase64Url(32)}`;
    const codeHash = await sha256Hex(code);
    const expiresAt = now + AUTH_CODE_TTL_MS;

    this.sql.exec(
      `INSERT INTO auth_codes
        (code_hash, device_id, client_id, client_name, redirect_uri, code_challenge, scope, expires_at, used)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      codeHash,
      params.deviceId,
      params.clientId,
      params.clientName,
      params.redirectUri,
      params.codeChallenge,
      params.scope,
      expiresAt,
    );
    return { code, expiresAt };
  }

  async consumeAuthCode(rawCode: string): Promise<AuthCodeRecord | null> {
    const now = this.now();
    const codeHash = await sha256Hex(rawCode);
    const rows = this.sql
      .exec<{
        device_id: string;
        client_id: string;
        client_name: string;
        redirect_uri: string;
        code_challenge: string;
        scope: string;
        expires_at: number;
        used: number;
      }>(
        `SELECT device_id, client_id, client_name, redirect_uri, code_challenge, scope, expires_at, used
         FROM auth_codes WHERE code_hash = ?`,
        codeHash,
      )
      .toArray();

    const row = rows[0];
    if (!row || row.used !== 0 || row.expires_at <= now) {
      return null;
    }

    // Single-use: immediately mark consumed
    this.sql.exec("UPDATE auth_codes SET used = 1 WHERE code_hash = ? AND used = 0", codeHash);
    return {
      deviceId: row.device_id,
      clientId: row.client_id,
      clientName: row.client_name,
      redirectUri: row.redirect_uri,
      codeChallenge: row.code_challenge,
      scope: row.scope,
      expiresAt: row.expires_at,
    };
  }
}

export class PairingRegistry {
  private readonly core: PairingRegistryCore;

  constructor(ctx: DurableObjectState) {
    this.core = new PairingRegistryCore(ctx.storage.sql);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (request.method === "POST" && url.pathname === "/internal/pairing/issue") {
        const body = (await request.json()) as { deviceId: string };
        const result = this.core.issuePairingCode(body.deviceId);
        return Response.json(result);
      }

      if (request.method === "POST" && url.pathname === "/internal/pairing/consume") {
        const body = (await request.json()) as { code: string; clientIp: string };
        const result = this.core.consumePairingCode(body.code, body.clientIp);
        return Response.json(result, { status: result.ok ? 200 : result.status });
      }

      if (request.method === "POST" && url.pathname === "/internal/clients/register") {
        const body = (await request.json()) as RegisterClientInput;
        const result = this.core.registerClient(body);
        return Response.json(result, { status: result.ok ? 201 : result.status });
      }

      if (request.method === "GET" && url.pathname === "/internal/clients/get") {
        const clientId = url.searchParams.get("clientId") ?? "";
        const client = this.core.getClient(clientId);
        if (!client) return Response.json({ client: null }, { status: 404 });
        return Response.json({ client });
      }

      if (request.method === "POST" && url.pathname === "/internal/auth-codes/issue") {
        const body = (await request.json()) as Omit<AuthCodeRecord, "expiresAt">;
        const result = await this.core.issueAuthCode(body);
        return Response.json(result, { status: 201 });
      }

      if (request.method === "POST" && url.pathname === "/internal/auth-codes/consume") {
        const body = (await request.json()) as { code: string };
        const record = await this.core.consumeAuthCode(body.code);
        if (!record) return Response.json({ record: null }, { status: 404 });
        return Response.json({ record });
      }

      return Response.json({ error: "not_found" }, { status: 404 });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Internal error";
      return Response.json({ error: "internal_error", message }, { status: 500 });
    }
  }
}

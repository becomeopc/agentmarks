import { AGENTMARKS_BASE_PATH } from "@agentmarks/protocol";
import {
  constantTimeEqual,
  parseStructuredToken,
  randomBase64Url,
  sha256Base64Url,
  sha256Hex,
} from "./crypto.ts";
import { renderAuthorizePage, renderOAuthErrorPage } from "./oauth-ui.ts";
import type {
  AuthCodeRecord,
  AuthorizedAgentTokens,
  RegisteredOAuthClient,
  RelayEnv,
} from "./types.ts";

const CSRF_COOKIE_NAME = "am_csrf";
const DEFAULT_SCOPE = "bookmarks:read bookmarks:write";
const ALLOWED_SCOPES = new Set(["bookmarks:read", "bookmarks:write"]);
const PKCE_VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;
const PKCE_S256_CHALLENGE_RE = /^[A-Za-z0-9_-]{43}$/;

const OAUTH_HTML_SECURITY_HEADERS: Record<string, string> = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  Pragma: "no-cache",
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
};

function parseAndValidateScope(rawScope: string | null | undefined): string | null {
  const trimmed = rawScope?.trim();
  if (!trimmed) return DEFAULT_SCOPE;
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return DEFAULT_SCOPE;
  const unique: string[] = [];
  for (const p of parts) {
    if (!ALLOWED_SCOPES.has(p)) return null;
    if (!unique.includes(p)) unique.push(p);
  }
  return unique.join(" ");
}

export const OAUTH_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept",
};

function jsonWithCors(
  data: unknown,
  init?: { status?: number; headers?: Record<string, string> },
): Response {
  return new Response(JSON.stringify(data), {
    status: init?.status ?? 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...OAUTH_CORS_HEADERS,
      ...(init?.headers ?? {}),
    },
  });
}

function getPairingRegistry(env: RelayEnv): DurableObjectStub {
  return env.PAIRING_REGISTRY.get(env.PAIRING_REGISTRY.idFromName("global"));
}

function getDeviceSession(env: RelayEnv, deviceId: string): DurableObjectStub {
  return env.DEVICE_SESSION.get(env.DEVICE_SESSION.idFromName(deviceId));
}

function parseCookies(cookieHeader: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function buildCsrfCookie(nonce: string, isHttps: boolean): string {
  const attrs = [
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
    `Path=${AGENTMARKS_BASE_PATH}/oauth/authorize`,
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=600",
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

function buildClearCsrfCookie(isHttps: boolean): string {
  const attrs = [
    `${CSRF_COOKIE_NAME}=`,
    `Path=${AGENTMARKS_BASE_PATH}/oauth/authorize`,
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (isHttps) attrs.push("Secure");
  return attrs.join("; ");
}

function redirectWithParams(
  baseUri: string,
  params: Record<string, string>,
  headers?: Record<string, string>,
): Response {
  const target = new URL(baseUri);
  for (const [k, v] of Object.entries(params)) {
    if (v !== "") target.searchParams.set(k, v);
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: target.toString(),
      "Cache-Control": "no-store",
      ...(headers ?? {}),
    },
  });
}

function getClientIp(request: Request): string {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp && cfIp.trim()) return cfIp.trim();
  const xff = request.headers.get("X-Forwarded-For");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  return "127.0.0.1";
}

async function parseOAuthBody(request: Request): Promise<Record<string, string>> {
  const contentType = request.headers.get("Content-Type") ?? "";
  if (contentType.includes("application/json")) {
    const raw = (await request.json()) as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  }
  const text = await request.text();
  const params = new URLSearchParams(text);
  const out: Record<string, string> = {};
  for (const [k, v] of params.entries()) {
    out[k] = v;
  }
  return out;
}

async function fetchRegisteredClient(
  env: RelayEnv,
  clientId: string,
): Promise<RegisteredOAuthClient | null> {
  if (!clientId) return null;
  const registry = getPairingRegistry(env);
  const res = await registry.fetch(
    `https://internal/internal/clients/get?clientId=${encodeURIComponent(clientId)}`,
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { client: RegisteredOAuthClient | null };
  return data.client;
}

export function handleProtectedResourceMetadata(request: Request): Response {
  const origin = new URL(request.url).origin;
  const baseUrl = `${origin}${AGENTMARKS_BASE_PATH}`;
  return jsonWithCors({
    resource: `${baseUrl}/mcp`,
    authorization_servers: [baseUrl],
    scopes_supported: ["bookmarks:read", "bookmarks:write"],
    bearer_methods_supported: ["header"],
    resource_name: "AgentMarks",
  });
}

export function handleAuthorizationServerMetadata(request: Request): Response {
  const origin = new URL(request.url).origin;
  const baseUrl = `${origin}${AGENTMARKS_BASE_PATH}`;
  return jsonWithCors({
    issuer: baseUrl,
    authorization_endpoint: `${baseUrl}/oauth/authorize`,
    token_endpoint: `${baseUrl}/oauth/token`,
    registration_endpoint: `${baseUrl}/oauth/register`,
    revocation_endpoint: `${baseUrl}/oauth/revoke`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: ["bookmarks:read", "bookmarks:write"],
    service_documentation: baseUrl,
  });
}

export async function handleOAuthRegister(request: Request, env: RelayEnv): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonWithCors(
      { error: "invalid_client_metadata", error_description: "Request body must be valid JSON." },
      { status: 400 },
    );
  }

  const registry = getPairingRegistry(env);
  const res = await registry.fetch("https://internal/internal/clients/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      clientName: body.client_name,
      redirectUris: body.redirect_uris,
      tokenEndpointAuthMethod: body.token_endpoint_auth_method,
    }),
  });

  const payload = (await res.json()) as
    | { ok: true; client: RegisteredOAuthClient }
    | { ok: false; error: string; description: string };

  if (!payload.ok) {
    return jsonWithCors(
      { error: payload.error, error_description: payload.description },
      { status: 400 },
    );
  }

  return jsonWithCors(
    {
      client_id: payload.client.clientId,
      client_name: payload.client.clientName,
      redirect_uris: payload.client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      client_id_issued_at: Math.floor(payload.client.createdAt / 1000),
    },
    { status: 201 },
  );
}

export async function handleOAuthAuthorizeGet(request: Request, env: RelayEnv): Promise<Response> {
  const url = new URL(request.url);
  const isHttps = url.protocol === "https:";
  const clientId = url.searchParams.get("client_id") ?? "";
  const redirectUri = url.searchParams.get("redirect_uri") ?? "";
  const responseType = url.searchParams.get("response_type") ?? "";
  const codeChallenge = url.searchParams.get("code_challenge") ?? "";
  const codeChallengeMethod = url.searchParams.get("code_challenge_method") ?? "";
  const state = url.searchParams.get("state") ?? "";
  const validatedScope = parseAndValidateScope(url.searchParams.get("scope"));

  const client = await fetchRegisteredClient(env, clientId);
  if (!client || !client.redirectUris.includes(redirectUri)) {
    return new Response(
      renderOAuthErrorPage(
        "Unrecognized client or redirect URI",
        "The OAuth client_id or redirect_uri does not match a registered AgentMarks client.",
      ),
      {
        status: 400,
        headers: OAUTH_HTML_SECURITY_HEADERS,
      },
    );
  }

  if (!validatedScope) {
    return redirectWithParams(redirectUri, {
      error: "invalid_scope",
      error_description: "Requested scope must be a subset of bookmarks:read bookmarks:write.",
      state,
    });
  }
  const scope = validatedScope;

  if (responseType !== "code") {
    return redirectWithParams(redirectUri, {
      error: "unsupported_response_type",
      error_description: "Only response_type=code is supported.",
      state,
    });
  }

  if (codeChallengeMethod !== "S256" || !PKCE_S256_CHALLENGE_RE.test(codeChallenge)) {
    return redirectWithParams(redirectUri, {
      error: "invalid_request",
      error_description: "PKCE with valid S256 code_challenge is required.",
      state,
    });
  }

  const csrfToken = randomBase64Url(32);
  const html = renderAuthorizePage({
    clientName: client.clientName,
    clientId: client.clientId,
    redirectUri,
    codeChallenge,
    codeChallengeMethod,
    state,
    scope,
    csrfToken,
    actionUrl: `${AGENTMARKS_BASE_PATH}/oauth/authorize`,
  });

  return new Response(html, {
    status: 200,
    headers: {
      ...OAUTH_HTML_SECURITY_HEADERS,
      "Set-Cookie": buildCsrfCookie(csrfToken, isHttps),
    },
  });
}

export async function handleOAuthAuthorizePost(request: Request, env: RelayEnv): Promise<Response> {
  const url = new URL(request.url);
  const isHttps = url.protocol === "https:";
  const body = await parseOAuthBody(request);

  const clientId = body.client_id ?? "";
  const redirectUri = body.redirect_uri ?? "";
  const codeChallenge = body.code_challenge ?? "";
  const codeChallengeMethod = body.code_challenge_method ?? "";
  const state = body.state ?? "";
  const validatedScope = parseAndValidateScope(body.scope);
  const action = body.action ?? "allow";
  const pairingCode = body.pairing_code ?? "";
  const csrfForm = body._csrf ?? "";

  const client = await fetchRegisteredClient(env, clientId);
  if (!client || !client.redirectUris.includes(redirectUri)) {
    return new Response(
      renderOAuthErrorPage(
        "Unrecognized client or redirect URI",
        "The OAuth client_id or redirect_uri does not match a registered AgentMarks client.",
      ),
      {
        status: 400,
        headers: OAUTH_HTML_SECURITY_HEADERS,
      },
    );
  }

  const cookies = parseCookies(request.headers.get("Cookie"));
  const csrfCookie = cookies[CSRF_COOKIE_NAME] ?? "";
  if (!csrfCookie || !csrfForm || !constantTimeEqual(csrfCookie, csrfForm)) {
    return new Response(
      renderOAuthErrorPage(
        "Invalid or expired authorization session",
        "CSRF verification failed. Please return to your AI agent and restart the pairing flow.",
      ),
      {
        status: 403,
        headers: OAUTH_HTML_SECURITY_HEADERS,
      },
    );
  }

  if (action === "cancel") {
    return redirectWithParams(
      redirectUri,
      {
        error: "access_denied",
        error_description: "The user cancelled AgentMarks pairing.",
        state,
      },
      { "Set-Cookie": buildClearCsrfCookie(isHttps) },
    );
  }

  if (!validatedScope) {
    return redirectWithParams(
      redirectUri,
      {
        error: "invalid_scope",
        error_description: "Requested scope must be a subset of bookmarks:read bookmarks:write.",
        state,
      },
      { "Set-Cookie": buildClearCsrfCookie(isHttps) },
    );
  }
  const scope = validatedScope;

  if (codeChallengeMethod !== "S256" || !PKCE_S256_CHALLENGE_RE.test(codeChallenge)) {
    return redirectWithParams(
      redirectUri,
      {
        error: "invalid_request",
        error_description: "PKCE S256 challenge is required.",
        state,
      },
      { "Set-Cookie": buildClearCsrfCookie(isHttps) },
    );
  }

  const registry = getPairingRegistry(env);
  const consumeRes = await registry.fetch("https://internal/internal/pairing/consume", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: pairingCode, clientIp: getClientIp(request) }),
  });

  const consumePayload = (await consumeRes.json()) as
    | { ok: true; deviceId: string }
    | { ok: false; error: "INVALID_OR_EXPIRED_CODE"; status: 400 }
    | { ok: false; error: "RATE_LIMITED"; status: 429; retryAfterSec: number };

  if (!consumePayload.ok) {
    const nextCsrf = randomBase64Url(32);
    const isRateLimited = consumePayload.error === "RATE_LIMITED";
    const errorMessage = isRateLimited
      ? `Too many incorrect pairing attempts. Please wait ${consumePayload.retryAfterSec} seconds and generate a new code in Chrome.`
      : "That pairing code is invalid, already used, or expired. Open the AgentMarks Chrome Side Panel to copy a fresh 6-digit code.";

    const html = renderAuthorizePage({
      clientName: client.clientName,
      clientId: client.clientId,
      redirectUri,
      codeChallenge,
      codeChallengeMethod,
      state,
      scope,
      csrfToken: nextCsrf,
      actionUrl: `${AGENTMARKS_BASE_PATH}/oauth/authorize`,
      errorMessage,
      pairingCodeValue: isRateLimited ? "" : pairingCode,
    });

    const headers: Record<string, string> = {
      ...OAUTH_HTML_SECURITY_HEADERS,
      "Set-Cookie": buildCsrfCookie(nextCsrf, isHttps),
    };
    if (isRateLimited) {
      headers["Retry-After"] = String(consumePayload.retryAfterSec);
    }

    return new Response(html, {
      status: consumePayload.status,
      headers,
    });
  }

  const issueRes = await registry.fetch("https://internal/internal/auth-codes/issue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      deviceId: consumePayload.deviceId,
      clientId: client.clientId,
      clientName: client.clientName,
      redirectUri,
      codeChallenge,
      scope,
    }),
  });

  if (!issueRes.ok) {
    return new Response(
      renderOAuthErrorPage(
        "Pairing failed",
        "Could not issue an authorization code. Please retry.",
      ),
      { status: 500, headers: OAUTH_HTML_SECURITY_HEADERS },
    );
  }

  const { code } = (await issueRes.json()) as { code: string; expiresAt: number };
  return redirectWithParams(
    redirectUri,
    { code, state },
    { "Set-Cookie": buildClearCsrfCookie(isHttps) },
  );
}

export async function handleOAuthToken(request: Request, env: RelayEnv): Promise<Response> {
  const noStoreHeaders = {
    "Cache-Control": "no-store",
    Pragma: "no-cache",
  };

  let body: Record<string, string>;
  try {
    body = await parseOAuthBody(request);
  } catch {
    return jsonWithCors(
      { error: "invalid_request", error_description: "Malformed token request body." },
      { status: 400, headers: noStoreHeaders },
    );
  }

  const grantType = body.grant_type ?? "";

  if (grantType === "authorization_code") {
    const code = body.code ?? "";
    const redirectUri = body.redirect_uri ?? "";
    const clientId = body.client_id ?? "";
    const codeVerifier = body.code_verifier ?? "";

    if (!code || !redirectUri || !clientId || !codeVerifier) {
      return jsonWithCors(
        {
          error: "invalid_request",
          error_description: "code, redirect_uri, client_id, and code_verifier are required.",
        },
        { status: 400, headers: noStoreHeaders },
      );
    }

    if (!PKCE_VERIFIER_RE.test(codeVerifier)) {
      return jsonWithCors(
        {
          error: "invalid_grant",
          error_description:
            "PKCE code_verifier format is invalid (RFC 7636 requires 43-128 unreserved chars).",
        },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const registry = getPairingRegistry(env);
    const consumeRes = await registry.fetch("https://internal/internal/auth-codes/consume", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });

    if (!consumeRes.ok) {
      return jsonWithCors(
        {
          error: "invalid_grant",
          error_description: "Authorization code is invalid, expired, or already used.",
        },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const { record } = (await consumeRes.json()) as { record: AuthCodeRecord };
    if (record.clientId !== clientId || record.redirectUri !== redirectUri) {
      return jsonWithCors(
        {
          error: "invalid_grant",
          error_description: "client_id or redirect_uri does not match authorization request.",
        },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const computedChallenge = await sha256Base64Url(codeVerifier);
    if (!constantTimeEqual(computedChallenge, record.codeChallenge)) {
      return jsonWithCors(
        {
          error: "invalid_grant",
          error_description: "PKCE code_verifier verification failed.",
        },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const deviceStub = getDeviceSession(env, record.deviceId);
    const authRes = await deviceStub.fetch("https://internal/internal/agents/authorize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientId: record.clientId,
        agentName: record.clientName,
        scope: record.scope,
      }),
    });

    if (!authRes.ok) {
      return jsonWithCors(
        { error: "invalid_grant", error_description: "Paired Chrome device was not found." },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const tokens = (await authRes.json()) as AuthorizedAgentTokens;
    return jsonWithCors(
      {
        access_token: tokens.accessToken,
        token_type: "Bearer",
        expires_in: tokens.expiresIn,
        refresh_token: tokens.refreshToken,
        scope: tokens.scope,
      },
      { status: 200, headers: noStoreHeaders },
    );
  }

  if (grantType === "refresh_token") {
    const refreshToken = body.refresh_token ?? "";
    const clientId = body.client_id || undefined;
    const parsed = parseStructuredToken(refreshToken);

    if (!parsed || parsed.kind !== "refresh") {
      return jsonWithCors(
        { error: "invalid_grant", error_description: "Invalid refresh token." },
        { status: 400, headers: noStoreHeaders },
      );
    }

    const refreshTokenHash = await sha256Hex(refreshToken);
    const deviceStub = getDeviceSession(env, parsed.deviceId);
    const rotateRes = await deviceStub.fetch("https://internal/internal/tokens/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        agentId: parsed.agentId,
        refreshTokenHash,
        clientId,
      }),
    });

    const payload = (await rotateRes.json()) as
      | { ok: true; tokens: AuthorizedAgentTokens }
      | { ok: false; reason: "REVOKED" | "INVALID" | "CLIENT_MISMATCH" };

    if (!payload.ok) {
      const status = payload.reason === "REVOKED" ? 401 : 400;
      const description =
        payload.reason === "REVOKED"
          ? "Agent access has been revoked."
          : "Refresh token is invalid or has already been rotated.";
      return jsonWithCors(
        { error: "invalid_grant", error_description: description },
        { status, headers: noStoreHeaders },
      );
    }

    return jsonWithCors(
      {
        access_token: payload.tokens.accessToken,
        token_type: "Bearer",
        expires_in: payload.tokens.expiresIn,
        refresh_token: payload.tokens.refreshToken,
        scope: payload.tokens.scope,
      },
      { status: 200, headers: noStoreHeaders },
    );
  }

  return jsonWithCors(
    {
      error: "unsupported_grant_type",
      error_description: "Supported grant_types: authorization_code, refresh_token.",
    },
    { status: 400, headers: noStoreHeaders },
  );
}

export async function handleOAuthRevoke(request: Request, env: RelayEnv): Promise<Response> {
  let body: Record<string, string>;
  try {
    body = await parseOAuthBody(request);
  } catch {
    return jsonWithCors({ error: "invalid_request" }, { status: 400 });
  }

  const token = body.token ?? "";
  const parsed = parseStructuredToken(token);
  if (parsed) {
    const tokenHash = await sha256Hex(token);
    const deviceStub = getDeviceSession(env, parsed.deviceId);
    await deviceStub.fetch("https://internal/internal/tokens/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId: parsed.agentId, tokenHash }),
    });
  }

  // RFC 7009: revocation endpoint returns 200 OK even if token was already revoked or unknown
  return jsonWithCors({ revoked: true }, { status: 200 });
}

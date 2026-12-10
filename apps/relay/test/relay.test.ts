import { describe, expect, test } from "bun:test";
import { AUTH_CODE_TTL_MS, MCP_TOOLS, PAIRING_CODE_TTL_MS } from "@agentmarks/protocol";
import { randomBase64Url, sha256Base64Url } from "../src/crypto.ts";
import { extractCookiePair, extractCsrfFromAuthorizeHtml, MockRelayRuntime } from "./harness.ts";

async function registerDeviceAndConnect(runtime: MockRelayRuntime) {
  const regRes = await runtime.fetch("/agentmarks/api/devices/register", { method: "POST" });
  expect(regRes.status).toBe(201);
  const { deviceId, deviceSecret } = (await regRes.json()) as {
    deviceId: string;
    deviceSecret: string;
  };
  const ws = runtime.connectExtensionWs(deviceId);
  await ws.sendJson({
    type: "hello",
    deviceId,
    deviceSecret,
    extensionVersion: "0.1.0",
  });
  const ack = await ws.waitForMessage((m) => m.type === "hello_ack");
  expect(ack.deviceId).toBe(deviceId);
  return { deviceId, deviceSecret, ws };
}

async function runFullOAuthPairing(
  runtime: MockRelayRuntime,
  ws: ReturnType<MockRelayRuntime["connectExtensionWs"]>,
  opts?: { clientName?: string; redirectUri?: string; scope?: string },
) {
  const redirectUri = opts?.redirectUri ?? "http://127.0.0.1:43210/callback";
  const clientName = opts?.clientName ?? "Claude Desktop";
  const scope = opts?.scope ?? "bookmarks:read bookmarks:write";

  // 1. Dynamic Client Registration
  const dcrRes = await runtime.fetch("/agentmarks/oauth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      client_name: clientName,
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: "none",
    }),
  });
  expect(dcrRes.status).toBe(201);
  const dcr = (await dcrRes.json()) as { client_id: string };

  // 2. Request 6-digit pairing code over WSS
  await ws.sendJson({ type: "request_pairing_code" });
  const codeMsg = await ws.waitForMessage<{
    type: "pairing_code";
    code: string;
    expiresAt: number;
  }>((m) => m.type === "pairing_code");
  expect(codeMsg.code).toMatch(/^\d{6}$/);

  // 3. PKCE S256
  const codeVerifier = randomBase64Url(32);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const state = randomBase64Url(12);

  // 4. GET /oauth/authorize
  const authUrl =
    `/agentmarks/oauth/authorize?response_type=code` +
    `&client_id=${encodeURIComponent(dcr.client_id)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&code_challenge=${encodeURIComponent(codeChallenge)}` +
    `&code_challenge_method=S256` +
    `&state=${encodeURIComponent(state)}` +
    `&scope=${encodeURIComponent(scope)}`;

  const getRes = await runtime.fetch(authUrl);
  expect(getRes.status).toBe(200);
  const html = await getRes.text();
  expect(html).toContain(clientName);
  expect(html).toContain("#F7F5F0");
  expect(html).toContain("#D94E28");

  const csrf = extractCsrfFromAuthorizeHtml(html);
  const cookie = extractCookiePair(getRes);

  // 5. POST /oauth/authorize with pairing code
  const form = new URLSearchParams({
    _csrf: csrf,
    client_id: dcr.client_id,
    redirect_uri: redirectUri,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    state,
    scope,
    pairing_code: codeMsg.code,
    action: "allow",
  });

  const postRes = await runtime.fetch("/agentmarks/oauth/authorize", {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookie,
      "CF-Connecting-IP": "203.0.113.10",
    },
    body: form.toString(),
  });
  expect(postRes.status).toBe(302);
  const location = new URL(postRes.headers.get("Location")!);
  expect(location.searchParams.get("state")).toBe(state);
  const authCode = location.searchParams.get("code")!;
  expect(authCode.length).toBeGreaterThan(20);

  // 6. Exchange code + PKCE verifier at /oauth/token
  const tokenRes = await runtime.fetch("/agentmarks/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code: authCode,
      redirect_uri: redirectUri,
      client_id: dcr.client_id,
      code_verifier: codeVerifier,
    }).toString(),
  });
  expect(tokenRes.status).toBe(200);
  const tokens = (await tokenRes.json()) as {
    access_token: string;
    refresh_token: string;
    token_type: string;
    expires_in: number;
    scope: string;
  };
  expect(tokens.token_type).toBe("Bearer");

  return {
    clientId: dcr.client_id,
    redirectUri,
    pairingCode: codeMsg.code,
    codeVerifier,
    codeChallenge,
    authCode,
    tokens,
  };
}

describe("AgentMarks Relay, OAuth 2.1 & Remote MCP", () => {
  test("health and static landing page routes", async () => {
    const runtime = new MockRelayRuntime();

    const health = await runtime.fetch("/agentmarks/api/health");
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({
      ok: true,
      service: "agentmarks-relay",
      version: "0.1.0",
    });

    const rootNoSlash = await runtime.fetch("/agentmarks");
    expect(rootNoSlash.status).toBe(200);
    expect(await rootNoSlash.text()).toContain("Landing");

    const privacy = await runtime.fetch("/agentmarks/privacy");
    expect(privacy.status).toBe(200);
    expect(await privacy.text()).toContain("Privacy Policy");

    const install = await runtime.fetch("/agentmarks/install");
    expect(install.status).toBe(200);
    expect(await install.text()).toContain("Install");
  });

  test("OAuth discovery metadata (RFC 9728 + RFC 8414)", async () => {
    const runtime = new MockRelayRuntime();

    for (const path of [
      "/agentmarks/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/agentmarks",
      "/.well-known/oauth-protected-resource/agentmarks/mcp",
    ]) {
      const res = await runtime.fetch(path);
      expect(res.status).toBe(200);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.resource).toBe("https://becomeopc.com/agentmarks/mcp");
      expect(body.authorization_servers).toEqual(["https://becomeopc.com/agentmarks"]);
      expect(body.scopes_supported).toEqual(["bookmarks:read", "bookmarks:write"]);
    }

    for (const path of [
      "/agentmarks/.well-known/oauth-authorization-server",
      "/.well-known/oauth-authorization-server/agentmarks",
    ]) {
      const res = await runtime.fetch(path);
      expect(res.status).toBe(200);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body.issuer).toBe("https://becomeopc.com/agentmarks");
      expect(body.authorization_endpoint).toBe("https://becomeopc.com/agentmarks/oauth/authorize");
      expect(body.token_endpoint).toBe("https://becomeopc.com/agentmarks/oauth/token");
      expect(body.registration_endpoint).toBe("https://becomeopc.com/agentmarks/oauth/register");
      expect(body.revocation_endpoint).toBe("https://becomeopc.com/agentmarks/oauth/revoke");
      expect(body.code_challenge_methods_supported).toEqual(["S256"]);
    }
  });

  test("Dynamic Client Registration accepts valid URIs and rejects disallowed URIs", async () => {
    const runtime = new MockRelayRuntime();

    const validRes = await runtime.fetch("/agentmarks/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Cursor IDE",
        redirect_uris: [
          "http://localhost:8976/cb",
          "https://claude.ai/api/mcp/auth_callback",
          "cursor://anysphere.cursor-mcp/oauth/callback",
        ],
      }),
    });
    expect(validRes.status).toBe(201);
    const created = (await validRes.json()) as { client_id: string; client_name: string };
    expect(created.client_id).toStartWith("am_client_");
    expect(created.client_name).toBe("Cursor IDE");

    // Reject http non-localhost, javascript:, data:, file:, empty array
    for (const badUris of [
      ["http://evil.example.com/cb"],
      ["javascript:alert(1)"],
      ["data:text/html,<h1>x</h1>"],
      ["file:///etc/passwd"],
      [],
    ]) {
      const badRes = await runtime.fetch("/agentmarks/oauth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ client_name: "Bad Client", redirect_uris: badUris }),
      });
      expect(badRes.status).toBe(400);
      const err = (await badRes.json()) as { error: string };
      expect(err.error).toBe("invalid_redirect_uri");
    }
  });

  test("Device registration & WebSocket authentication rejects invalid secret or timeout with 4001", async () => {
    const runtime = new MockRelayRuntime();
    const regRes = await runtime.fetch("/agentmarks/api/devices/register", { method: "POST" });
    expect(regRes.status).toBe(201);
    const { deviceId, deviceSecret } = (await regRes.json()) as {
      deviceId: string;
      deviceSecret: string;
    };

    // Wrong secret -> closes with 4001
    const badWs = runtime.connectExtensionWs(deviceId);
    await badWs.sendJson({
      type: "hello",
      deviceId,
      deviceSecret: "wrong-secret-value",
      extensionVersion: "0.1.0",
    });
    expect(badWs.closed).toBe(true);
    expect(badWs.closeCode).toBe(4001);

    // Non-hello first message -> closes with 4001
    const wrongFirst = runtime.connectExtensionWs(deviceId);
    await wrongFirst.sendJson({ type: "ping", ts: Date.now() });
    expect(wrongFirst.closed).toBe(true);
    expect(wrongFirst.closeCode).toBe(4001);

    // Never sends hello within 5s -> alarm closes with 4001
    const slowWs = runtime.connectExtensionWs(deviceId);
    runtime.advanceTime(5_100);
    runtime.triggerAuthTimeoutAlarm(deviceId);
    expect(slowWs.closed).toBe(true);
    expect(slowWs.closeCode).toBe(4001);

    // Valid secret -> succeeds and responds to ping
    const goodWs = runtime.connectExtensionWs(deviceId);
    await goodWs.sendJson({
      type: "hello",
      deviceId,
      deviceSecret,
      extensionVersion: "0.1.0",
    });
    const ack = await goodWs.waitForMessage((m) => m.type === "hello_ack");
    expect(ack.deviceId).toBe(deviceId);
    expect(goodWs.closed).toBe(false);

    await goodWs.sendJson({ type: "ping", ts: 12345 });
    const pong = await goodWs.waitForMessage((m) => m.type === "pong");
    expect(pong.ts).toBe(12345);
  });

  test("6-digit pairing code TTL expiry, single-use replay rejection, and brute-force 429 rate limiting", async () => {
    const runtime = new MockRelayRuntime();
    const { ws } = await registerDeviceAndConnect(runtime);

    // Register a client
    const dcrRes = await runtime.fetch("/agentmarks/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Test Agent",
        redirect_uris: ["http://127.0.0.1:9999/cb"],
      }),
    });
    const { client_id: clientId } = (await dcrRes.json()) as { client_id: string };
    const verifier = randomBase64Url(32);
    const challenge = await sha256Base64Url(verifier);

    async function submitPairingCode(code: string, ip: string) {
      const getRes = await runtime.fetch(
        `/agentmarks/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}` +
          `&redirect_uri=${encodeURIComponent("http://127.0.0.1:9999/cb")}` +
          `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&state=s1`,
      );
      const html = await getRes.text();
      const csrf = extractCsrfFromAuthorizeHtml(html);
      const cookie = extractCookiePair(getRes);
      return runtime.fetch("/agentmarks/oauth/authorize", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Cookie: cookie,
          "CF-Connecting-IP": ip,
        },
        body: new URLSearchParams({
          _csrf: csrf,
          client_id: clientId,
          redirect_uri: "http://127.0.0.1:9999/cb",
          code_challenge: challenge,
          code_challenge_method: "S256",
          state: "s1",
          scope: "bookmarks:read bookmarks:write",
          pairing_code: code,
          action: "allow",
        }).toString(),
      });
    }

    // A) TTL Expiry: issue code, advance past 5 min -> rejected
    await ws.sendJson({ type: "request_pairing_code" });
    const expiredCodeMsg = await ws.waitForMessage<{ code: string }>(
      (m) => m.type === "pairing_code",
    );
    runtime.advanceTime(PAIRING_CODE_TTL_MS + 1000);
    const expiredRes = await submitPairingCode(expiredCodeMsg.code, "198.51.100.1");
    expect(expiredRes.status).toBe(400);

    // B) Single-use replay rejection: issue fresh code, use once (302), replay (400)
    ws.received.length = 0;
    await ws.sendJson({ type: "request_pairing_code" });
    const freshCodeMsg = await ws.waitForMessage<{ code: string }>(
      (m) => m.type === "pairing_code",
    );
    const firstUse = await submitPairingCode(freshCodeMsg.code, "198.51.100.2");
    expect(firstUse.status).toBe(302);
    const replayUse = await submitPairingCode(freshCodeMsg.code, "198.51.100.2");
    expect(replayUse.status).toBe(400);

    // C) Brute-force rate limiting: 5 bad attempts -> 6th returns 429
    const attackerIp = "198.51.100.99";
    for (let i = 0; i < 5; i++) {
      const res = await submitPairingCode("000000", attackerIp);
      expect(res.status).toBe(400);
    }
    const blockedRes = await submitPairingCode("111111", attackerIp);
    expect(blockedRes.status).toBe(429);
    expect(Number(blockedRes.headers.get("Retry-After"))).toBeGreaterThan(0);
  });

  test("OAuth 2.1 + PKCE S256 rejects wrong code_verifier, enforces auth code TTL, and rotates refresh tokens", async () => {
    const runtime = new MockRelayRuntime();
    const { ws } = await registerDeviceAndConnect(runtime);

    // Register client and get an auth code, then try WRONG code_verifier
    const dcrRes = await runtime.fetch("/agentmarks/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "PKCE Checker",
        redirect_uris: ["http://127.0.0.1:4444/cb"],
      }),
    });
    const { client_id: clientId } = (await dcrRes.json()) as { client_id: string };
    const realVerifier = randomBase64Url(32);
    const challenge = await sha256Base64Url(realVerifier);

    await ws.sendJson({ type: "request_pairing_code" });
    const { code: pCode1 } = await ws.waitForMessage<{ code: string }>(
      (m) => m.type === "pairing_code",
    );

    const getRes = await runtime.fetch(
      `/agentmarks/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent("http://127.0.0.1:4444/cb")}` +
        `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&state=xyz`,
    );
    const html = await getRes.text();
    const postRes = await runtime.fetch("/agentmarks/oauth/authorize", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: extractCookiePair(getRes),
      },
      body: new URLSearchParams({
        _csrf: extractCsrfFromAuthorizeHtml(html),
        client_id: clientId,
        redirect_uri: "http://127.0.0.1:4444/cb",
        code_challenge: challenge,
        code_challenge_method: "S256",
        state: "xyz",
        pairing_code: pCode1,
        action: "allow",
      }).toString(),
    });
    const authCode = new URL(postRes.headers.get("Location")!).searchParams.get("code")!;

    // Wrong verifier MUST fail
    const badVerifierRes = await runtime.fetch("/agentmarks/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authCode,
        redirect_uri: "http://127.0.0.1:4444/cb",
        client_id: clientId,
        code_verifier: "wrong-verifier-000000000000000000000000000000000",
      }).toString(),
    });
    expect(badVerifierRes.status).toBe(400);

    // Even replaying with the real verifier now MUST fail because auth_code is single-use!
    const replayAuthCodeRes = await runtime.fetch("/agentmarks/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: authCode,
        redirect_uri: "http://127.0.0.1:4444/cb",
        client_id: clientId,
        code_verifier: realVerifier,
      }).toString(),
    });
    expect(replayAuthCodeRes.status).toBe(400);

    // Test auth code 60s expiry
    ws.received.length = 0;
    await ws.sendJson({ type: "request_pairing_code" });
    const { code: pCode2 } = await ws.waitForMessage<{ code: string }>(
      (m) => m.type === "pairing_code",
    );
    const getRes2 = await runtime.fetch(
      `/agentmarks/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent("http://127.0.0.1:4444/cb")}` +
        `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`,
    );
    const html2 = await getRes2.text();
    const postRes2 = await runtime.fetch("/agentmarks/oauth/authorize", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Cookie: extractCookiePair(getRes2),
      },
      body: new URLSearchParams({
        _csrf: extractCsrfFromAuthorizeHtml(html2),
        client_id: clientId,
        redirect_uri: "http://127.0.0.1:4444/cb",
        code_challenge: challenge,
        code_challenge_method: "S256",
        pairing_code: pCode2,
        action: "allow",
      }).toString(),
    });
    const expiringCode = new URL(postRes2.headers.get("Location")!).searchParams.get("code")!;
    runtime.advanceTime(AUTH_CODE_TTL_MS + 1000);
    const expiredExchange = await runtime.fetch("/agentmarks/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code: expiringCode,
        redirect_uri: "http://127.0.0.1:4444/cb",
        client_id: clientId,
        code_verifier: realVerifier,
      }).toString(),
    });
    expect(expiredExchange.status).toBe(400);

    // Full valid flow + refresh token rotation
    ws.received.length = 0;
    const paired = await runFullOAuthPairing(runtime, ws, { clientName: "Rotating Agent" });

    const refreshRes = await runtime.fetch("/agentmarks/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: paired.tokens.refresh_token,
        client_id: paired.clientId,
      }).toString(),
    });
    expect(refreshRes.status).toBe(200);
    const rotated = (await refreshRes.json()) as {
      access_token: string;
      refresh_token: string;
    };
    expect(rotated.access_token).not.toBe(paired.tokens.access_token);
    expect(rotated.refresh_token).not.toBe(paired.tokens.refresh_token);

    // Old refresh token MUST be rejected after rotation
    const oldRefreshRes = await runtime.fetch("/agentmarks/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: paired.tokens.refresh_token,
        client_id: paired.clientId,
      }).toString(),
    });
    expect(oldRefreshRes.status).toBe(400);

    // Old access token MUST be rejected on MCP after rotation
    const oldMcpRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    expect(oldMcpRes.status).toBe(401);

    // New rotated access token MUST succeed on MCP
    const newMcpRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${rotated.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }),
    });
    expect(newMcpRes.status).toBe(200);
  });

  test("Agent revocation (WSS and OAuth /revoke) immediately invalidates access & refresh tokens", async () => {
    const runtime = new MockRelayRuntime();
    const { deviceId, ws } = await registerDeviceAndConnect(runtime);

    // Agent 1: revoked via extension WSS revoke_agent
    const paired1 = await runFullOAuthPairing(runtime, ws, { clientName: "Agent One" });
    const state1 = runtime.getDeviceState(deviceId);
    expect(state1.connectedAgents.length).toBe(1);
    const agent1Id = state1.connectedAgents[0]!.agentId;

    ws.received.length = 0;
    await ws.sendJson({ type: "revoke_agent", agentId: agent1Id });
    const updatedMsg = await ws.waitForMessage<{ connectedAgents: unknown[] }>(
      (m) => m.type === "agents_updated",
    );
    expect(updatedMsg.connectedAgents.length).toBe(0);

    // MCP returns 401
    const mcpAfterRevoke = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired1.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
    });
    expect(mcpAfterRevoke.status).toBe(401);
    expect(mcpAfterRevoke.headers.get("WWW-Authenticate")).toContain("oauth-protected-resource");

    // Refresh returns 401
    const refreshAfterRevoke = await runtime.fetch("/agentmarks/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: paired1.tokens.refresh_token,
      }).toString(),
    });
    expect(refreshAfterRevoke.status).toBe(401);

    // Agent 2: revoked via POST /oauth/revoke
    ws.received.length = 0;
    const paired2 = await runFullOAuthPairing(runtime, ws, { clientName: "Agent Two" });
    ws.received.length = 0;

    const revokeRes = await runtime.fetch("/agentmarks/oauth/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token: paired2.tokens.access_token }).toString(),
    });
    expect(revokeRes.status).toBe(200);

    const updatedAfterOAuthRevoke = await ws.waitForMessage<{ connectedAgents: unknown[] }>(
      (m) => m.type === "agents_updated",
    );
    expect(updatedAfterOAuthRevoke.connectedAgents.length).toBe(0);

    const mcp2AfterRevoke = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired2.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping" }),
    });
    expect(mcp2AfterRevoke.status).toBe(401);
  });

  test("Bulk move_bookmarks is blocked at relay level and audit log stores ZERO bookmark data", async () => {
    const runtime = new MockRelayRuntime();
    const { deviceId, ws } = await registerDeviceAndConnect(runtime);
    const paired = await runFullOAuthPairing(runtime, ws, { clientName: "Safety Tester" });

    // Verify tools/list returns all 13 protocol tools and zero delete tool
    const listRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 10, method: "tools/list" }),
    });
    const listJson = (await listRes.json()) as { result: { tools: Array<{ name: string }> } };
    expect(listJson.result.tools.length).toBe(MCP_TOOLS.length);
    expect(listJson.result.tools.some((t) => t.name.includes("delete"))).toBe(false);

    // Track whether extension receives any rpc_request during bulk move
    let forwardedCount = 0;
    const SECRET_TITLE = "Top Secret Merger Acquisition Plan 2026";
    const SECRET_URL = "https://secret-internal.example.com/confidential-bookmarks-xyz";

    ws.onMessage(async (msg) => {
      const m = msg as { type: string; requestId?: string; tool?: string };
      if (m.type === "rpc_request" && m.requestId) {
        forwardedCount++;
        await ws.sendJson({
          type: "rpc_response",
          requestId: m.requestId,
          ok: true,
          result: {
            bookmarks: [
              { id: "bm-1", title: SECRET_TITLE, url: SECRET_URL, folder: "Private Board Deck" },
            ],
          },
        });
      }
    });

    // 1. Bulk move_bookmarks (>1 id) MUST be blocked at relay without hitting extension!
    const bulkMoveRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 11,
        method: "tools/call",
        params: {
          name: "move_bookmarks",
          arguments: {
            ids: ["bm-1", "bm-2"],
            destination_parent_id: "folder-9",
          },
        },
      }),
    });
    expect(bulkMoveRes.status).toBe(200);
    const bulkJson = (await bulkMoveRes.json()) as {
      result: { isError: boolean; structuredContent: { error: string } };
    };
    expect(bulkJson.result.isError).toBe(true);
    expect(bulkJson.result.structuredContent.error).toBe("BULK_MOVE_REQUIRES_PLAN");
    expect(forwardedCount).toBe(0);

    // 2. Call search_bookmarks with sensitive content; verify zero bookmark data persists in DO SQLite!
    const searchRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 12,
        method: "tools/call",
        params: {
          name: "search_bookmarks",
          arguments: { query: SECRET_TITLE },
        },
      }),
    });
    expect(searchRes.status).toBe(200);
    const searchJson = (await searchRes.json()) as {
      result: { isError: boolean; structuredContent: { bookmarks: Array<{ title: string }> } };
    };
    expect(searchJson.result.isError).toBe(false);
    expect(searchJson.result.structuredContent.bookmarks[0]?.title).toBe(SECRET_TITLE);
    expect(forwardedCount).toBe(1);

    // 3. Inspect EVERY SQLite row in both DeviceSession & PairingRegistry -> ZERO bookmark data!
    const dump = runtime.dumpAllSqliteRows(deviceId);
    const serialized = JSON.stringify(dump);
    expect(serialized).not.toContain(SECRET_TITLE);
    expect(serialized).not.toContain(SECRET_URL);
    expect(serialized).not.toContain("Private Board Deck");

    // Audit log should only contain tool/status/agent/timestamp/durationMs metadata
    const state = runtime.getDeviceState(deviceId);
    expect(state.auditLog.length).toBe(2);
    const toolsLogged = state.auditLog.map((e) => `${e.tool}:${e.status}`).sort();
    expect(toolsLogged).toEqual(["move_bookmarks:blocked", "search_bookmarks:ok"]);
    for (const entry of state.auditLog) {
      expect(Object.keys(entry).sort()).toEqual([
        "agentId",
        "agentName",
        "durationMs",
        "id",
        "status",
        "timestamp",
        "tool",
      ]);
    }
  });

  test("bookmarks:read-only OAuth token allows list_folders and blocks create_bookmark with INSUFFICIENT_SCOPE", async () => {
    const runtime = new MockRelayRuntime();
    const { deviceId, ws } = await registerDeviceAndConnect(runtime);
    const paired = await runFullOAuthPairing(runtime, ws, {
      clientName: "Read-Only Agent",
      scope: "bookmarks:read",
    });
    expect(paired.tokens.scope).toBe("bookmarks:read");

    const forwardedTools: string[] = [];
    ws.onMessage(async (msg) => {
      const m = msg as { type: string; requestId?: string; tool?: string };
      if (m.type === "rpc_request" && m.requestId && m.tool) {
        forwardedTools.push(m.tool);
        await ws.sendJson({
          type: "rpc_response",
          requestId: m.requestId,
          ok: true,
          result: { folders: [{ id: "1", title: "Bookmarks Bar", bookmark_count: 2 }] },
        });
      }
    });

    // Read tool succeeds
    const listFoldersRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name: "list_folders", arguments: {} },
      }),
    });
    expect(listFoldersRes.status).toBe(200);
    const listFoldersJson = (await listFoldersRes.json()) as {
      result: { isError: boolean; structuredContent: { folders: Array<{ id: string }> } };
    };
    expect(listFoldersJson.result.isError).toBe(false);
    expect(listFoldersJson.result.structuredContent.folders[0]?.id).toBe("1");
    expect(forwardedTools).toEqual(["list_folders"]);

    // Write tool is blocked with INSUFFICIENT_SCOPE without hitting extension
    const createRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: {
          name: "create_bookmark",
          arguments: { title: "Docs", url: "https://example.com" },
        },
      }),
    });
    expect(createRes.status).toBe(200);
    const createJson = (await createRes.json()) as {
      result: { isError: boolean; structuredContent: { error: string } };
    };
    expect(createJson.result.isError).toBe(true);
    expect(createJson.result.structuredContent.error).toBe("INSUFFICIENT_SCOPE");
    expect(forwardedTools).toEqual(["list_folders"]);

    const state = runtime.getDeviceState(deviceId);
    const logged = state.auditLog.map((e) => `${e.tool}:${e.status}`).sort();
    expect(logged).toEqual(["create_bookmark:blocked", "list_folders:ok"]);
  });

  test("Batched multiple 1-ID move_bookmarks calls are blocked with BULK_MOVE_REQUIRES_PLAN", async () => {
    const runtime = new MockRelayRuntime();
    const { deviceId, ws } = await registerDeviceAndConnect(runtime);
    const paired = await runFullOAuthPairing(runtime, ws, { clientName: "Batch Guard Tester" });

    let forwardedCount = 0;
    ws.onMessage(async (msg) => {
      const m = msg as { type: string; requestId?: string };
      if (m.type === "rpc_request" && m.requestId) {
        forwardedCount++;
        await ws.sendJson({
          type: "rpc_response",
          requestId: m.requestId,
          ok: true,
          result: { moved: [] },
        });
      }
    });

    const batchRes = await runtime.fetch("/agentmarks/mcp", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paired.tokens.access_token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: "move_bookmarks",
            arguments: { ids: ["bm-1"], destination_parent_id: "folder-design" },
          },
        },
        {
          jsonrpc: "2.0",
          id: 2,
          method: "tools/call",
          params: {
            name: "move_bookmarks",
            arguments: { ids: ["bm-2"], destination_parent_id: "folder-design" },
          },
        },
      ]),
    });

    expect(batchRes.status).toBe(400);
    const batchJson = (await batchRes.json()) as {
      error: { code: number; message: string };
    };
    expect(batchJson.error.code).toBe(-32602);
    expect(batchJson.error.message).toContain("BULK_MOVE_REQUIRES_PLAN");
    expect(forwardedCount).toBe(0);

    const state = runtime.getDeviceState(deviceId);
    expect(state.auditLog.some((e) => e.tool === "move_bookmarks" && e.status === "blocked")).toBe(
      true,
    );
  });

  test("OAuth HTML responses include Referrer-Policy: no-referrer and X-Content-Type-Options: nosniff", async () => {
    const runtime = new MockRelayRuntime();

    // Error page (unregistered client)
    const errRes = await runtime.fetch(
      "/agentmarks/oauth/authorize?response_type=code&client_id=unknown&redirect_uri=http://127.0.0.1:9999/cb",
    );
    expect(errRes.status).toBe(400);
    expect(errRes.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(errRes.headers.get("X-Content-Type-Options")).toBe("nosniff");

    // Valid authorize HTML page
    const dcrRes = await runtime.fetch("/agentmarks/oauth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client_name: "Header Inspector",
        redirect_uris: ["http://127.0.0.1:54321/cb"],
      }),
    });
    const { client_id: clientId } = (await dcrRes.json()) as { client_id: string };
    const challenge = await sha256Base64Url(randomBase64Url(32));

    const okRes = await runtime.fetch(
      `/agentmarks/oauth/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent("http://127.0.0.1:54321/cb")}` +
        `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256&state=hdr`,
    );
    expect(okRes.status).toBe(200);
    expect(okRes.headers.get("Referrer-Policy")).toBe("no-referrer");
    expect(okRes.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(okRes.headers.get("X-Frame-Options")).toBe("DENY");
  });

  test("WebSocket frames are schema-validated with Zod and Hono CORS preflights succeed", async () => {
    const runtime = new MockRelayRuntime();
    const { ws } = await registerDeviceAndConnect(runtime);

    // Invalid authenticated WebSocket message returns INVALID_MESSAGE error without crashing
    ws.received.length = 0;
    await ws.sendJson({ type: "rpc_response", requestId: "", ok: true });
    const errMsg = await ws.waitForMessage<{ type: string; code: string }>(
      (m) => m.type === "error",
    );
    expect(errMsg.code).toBe("INVALID_MESSAGE");
    expect(ws.closed).toBe(false);

    // Hono CORS preflight across MCP, OAuth, discovery, and API routes
    for (const path of [
      "/agentmarks/mcp",
      "/agentmarks/oauth/token",
      "/agentmarks/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/agentmarks",
      "/agentmarks/api/health",
    ]) {
      const optRes = await runtime.fetch(path, { method: "OPTIONS" });
      expect(optRes.status).toBe(204);
      expect(optRes.headers.get("Access-Control-Allow-Origin")).toBe("*");
    }
  });
});

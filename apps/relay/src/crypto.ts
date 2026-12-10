import { PAIRING_CODE_LENGTH } from "@agentmarks/protocol";

const encoder = new TextEncoder();

export function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function randomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}

export function randomBase64Url(byteLength = 32): string {
  return bytesToBase64Url(randomBytes(byteLength));
}

export async function sha256Bytes(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(input));
  return new Uint8Array(digest);
}

export async function sha256Hex(input: string): Promise<string> {
  return bytesToHex(await sha256Bytes(input));
}

export async function sha256Base64Url(input: string): Promise<string> {
  return bytesToBase64Url(await sha256Bytes(input));
}

/**
 * Constant-time string comparison (UTF-8 byte level) to prevent timing attacks
 * on secret hashes, CSRF nonces, and PKCE challenges.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i++) {
    const ab = i < aBytes.length ? aBytes[i]! : 0;
    const bb = i < bBytes.length ? bBytes[i]! : 0;
    diff |= ab ^ bb;
  }
  return diff === 0;
}

/**
 * Cryptographically uniform 6-digit numeric pairing code using rejection sampling
 * to eliminate modulo bias.
 */
export function generatePairingCode(): string {
  const max = 10 ** PAIRING_CODE_LENGTH; // 1_000_000
  const limit = Math.floor(0x1_0000_0000 / max) * max;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    const val = buf[0]!;
    if (val < limit) {
      return String(val % max).padStart(PAIRING_CODE_LENGTH, "0");
    }
  }
}

export const ACCESS_TOKEN_PREFIX = "am_at_";
export const REFRESH_TOKEN_PREFIX = "am_rt_";

export function createAccessToken(deviceId: string, agentId: string): string {
  return `${ACCESS_TOKEN_PREFIX}${deviceId}.${agentId}.${randomBase64Url(32)}`;
}

export function createRefreshToken(deviceId: string, agentId: string): string {
  return `${REFRESH_TOKEN_PREFIX}${deviceId}.${agentId}.${randomBase64Url(32)}`;
}

export interface ParsedToken {
  kind: "access" | "refresh";
  deviceId: string;
  agentId: string;
  raw: string;
}

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{8,128}$/;

export function parseStructuredToken(token: string): ParsedToken | null {
  let kind: "access" | "refresh";
  let rest: string;
  if (token.startsWith(ACCESS_TOKEN_PREFIX)) {
    kind = "access";
    rest = token.slice(ACCESS_TOKEN_PREFIX.length);
  } else if (token.startsWith(REFRESH_TOKEN_PREFIX)) {
    kind = "refresh";
    rest = token.slice(REFRESH_TOKEN_PREFIX.length);
  } else {
    return null;
  }

  const parts = rest.split(".");
  if (parts.length !== 3) return null;
  const [deviceId, agentId, secret] = parts;
  if (!deviceId || !agentId || !secret) return null;
  if (!SAFE_ID_RE.test(deviceId) || !SAFE_ID_RE.test(agentId) || secret.length < 32) {
    return null;
  }
  return { kind, deviceId, agentId, raw: token };
}

export function isValidDeviceId(value: string): boolean {
  return SAFE_ID_RE.test(value);
}

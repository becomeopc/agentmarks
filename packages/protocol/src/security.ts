export const PAIRING_CODE_LENGTH = 6;
export const PAIRING_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes
export const AUTH_CODE_TTL_MS = 60 * 1000; // 60 seconds
export const ACCESS_TOKEN_TTL_SEC = 60 * 60 * 24 * 30; // 30 days (revocable anytime)
export const MAX_PAIRING_ATTEMPTS_PER_WINDOW = 5;
export const PAIRING_RATE_WINDOW_MS = 5 * 60 * 1000;

export function normalizePairingCode(input: string): string {
  return input.replace(/[\s\-·]/g, "").trim();
}

export function isValidPairingCode(input: string): boolean {
  const normalized = normalizePairingCode(input);
  return /^\d{6}$/.test(normalized);
}

export function formatPairingCode(code: string): string {
  const clean = normalizePairingCode(code);
  if (clean.length !== 6) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3)}`;
}

export function isAllowedBookmarkUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function isBulkMoveRequest(args: Record<string, unknown>): boolean {
  const ids = args.ids;
  return Array.isArray(ids) && ids.length > 1;
}

export function isAllowedOAuthRedirectUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    // OAuth 2.1 §2.3.1 disallows fragments in redirect URIs.
    if (parsed.hash !== "") {
      return false;
    }
    if (parsed.protocol === "https:") {
      return Boolean(parsed.hostname);
    }
    if (parsed.protocol === "http:") {
      return (
        parsed.hostname === "localhost" ||
        parsed.hostname === "127.0.0.1" ||
        parsed.hostname === "[::1]"
      );
    }
    // Support custom native app schemes (e.g. cursor://, claude://) used by desktop MCP clients
    if (/^[a-z][a-z0-9+.-]*:$/.test(parsed.protocol)) {
      return (
        parsed.protocol !== "javascript:" &&
        parsed.protocol !== "data:" &&
        parsed.protocol !== "vbscript:" &&
        parsed.protocol !== "file:" &&
        parsed.protocol !== "blob:" &&
        parsed.protocol !== "about:"
      );
    }
    return false;
  } catch {
    return false;
  }
}

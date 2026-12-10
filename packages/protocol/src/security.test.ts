import { describe, expect, test } from "bun:test";
import {
  formatPairingCode,
  isAllowedBookmarkUrl,
  isAllowedOAuthRedirectUri,
  isBulkMoveRequest,
  isMcpToolName,
  isValidPairingCode,
  MCP_TOOLS,
  normalizePairingCode,
} from "./index.ts";

describe("@agentmarks/protocol", () => {
  test("defines all 13 required MCP tools", () => {
    expect(MCP_TOOLS.length).toBe(13);
    const expected = [
      "bookmarks_status",
      "list_folders",
      "list_bookmarks",
      "search_bookmarks",
      "find_duplicates",
      "create_bookmark",
      "create_folder",
      "update_bookmark",
      "move_bookmarks",
      "propose_plan",
      "apply_plan",
      "undo_last_batch",
      "export_html",
    ];
    for (const name of expected) {
      expect(isMcpToolName(name)).toBe(true);
    }
    expect(isMcpToolName("delete_bookmark")).toBe(false);
  });

  test("normalizes and validates 6-digit pairing codes", () => {
    expect(normalizePairingCode("482 · 917")).toBe("482917");
    expect(isValidPairingCode("482-917")).toBe(true);
    expect(isValidPairingCode("12345")).toBe(false);
    expect(isValidPairingCode("12345a")).toBe(false);
    expect(formatPairingCode("482917")).toBe("482 917");
  });

  test("validates bookmark URLs and rejects javascript/data schemes", () => {
    expect(isAllowedBookmarkUrl("https://becomeopc.com/agentmarks")).toBe(true);
    expect(isAllowedBookmarkUrl("http://localhost:3000")).toBe(true);
    expect(isAllowedBookmarkUrl("javascript:alert(1)")).toBe(false);
    expect(isAllowedBookmarkUrl("data:text/html,hi")).toBe(false);
  });

  test("detects bulk move requests", () => {
    expect(isBulkMoveRequest({ ids: ["1"] })).toBe(false);
    expect(isBulkMoveRequest({ ids: ["1", "2"] })).toBe(true);
  });

  test("validates OAuth redirect URIs safely", () => {
    expect(isAllowedOAuthRedirectUri("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(isAllowedOAuthRedirectUri("http://127.0.0.1:41234/callback")).toBe(true);
    expect(isAllowedOAuthRedirectUri("cursor://anysphere.cursor-mcp/oauth/callback")).toBe(true);
    expect(isAllowedOAuthRedirectUri("http://evil.example.com/cb")).toBe(false);
    expect(isAllowedOAuthRedirectUri("javascript:alert(1)")).toBe(false);
  });
});

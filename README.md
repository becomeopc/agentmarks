# AgentMarks

> Give your AI agent hands to read, search, and organize your local Chrome bookmarks — over standard Remote MCP, with zero config files, zero accounts, preview-before-apply confirmation, and one-click undo.

- **Chrome Web Store:** https://chromewebstore.google.com/detail/khegkgkbohpbbpcpgkbhljppmjljchjc
- **Landing page:** https://becomeopc.com/agentmarks
- **Remote MCP endpoint:** `https://becomeopc.com/agentmarks/mcp`
- **OAuth 2.1 authorize page:** `https://becomeopc.com/agentmarks/oauth/authorize`
- **Extension WebSocket relay:** `wss://becomeopc.com/agentmarks/ws`
- **Privacy commitment:** https://becomeopc.com/agentmarks/privacy
- **Install & local build guide:** https://becomeopc.com/agentmarks/install

---

## Why AgentMarks

Bookmarks are personal infrastructure that almost nobody maintains by hand. AI agents like Claude are great at deduplicating, renaming, and organizing hundreds of links — they just cannot reach your local Chrome bookmarks without local Node runtimes, JSON config files, or uploading your whole bookmark tree to a third-party cloud service.

AgentMarks bridges that gap cleanly:

1. **Install the Chrome extension** — Open the Side Panel to see a fresh, single-use **6-digit pairing code** (5-minute TTL).
2. **Add the Custom Connector in Claude** — Paste `https://becomeopc.com/agentmarks/mcp`, enter the 6-digit code on the OAuth 2.1 + PKCE screen, and click **Allow**.
3. **Ask in plain English** — *"Find my duplicate bookmarks"* or *"Group my unsorted links into clean folders."* Bulk moves and deletions always pause in Chrome for your diff preview and approval.

---

## Architecture

```mermaid
flowchart LR
  Agent["AI Agent\n(Claude / Cursor / Codex)"]
  Relay["Cloudflare Edge Relay\n(Hono + @modelcontextprotocol/sdk\n+ Durable Objects SQLite)"]
  Ext["Chrome Extension (MV3)\n(React 19 + Side Panel\n+ BookmarksEngine)"]
  Chrome["Local Chrome Bookmarks\n(chrome.bookmarks API)"]

  Agent <-->|"Remote MCP\nStreamable HTTP + OAuth 2.1 PKCE"| Relay
  Relay <-->|"Authenticated WSS\n20s heartbeat keepalive"| Ext
  Ext <-->|"Local read/write\nPrivate folders filtered"| Chrome
```

### Monorepo Structure & Stack

| Workspace | Purpose | Standard Stack |
|---|---|---|
| [`packages/protocol`](./packages/protocol) | Shared MCP tool schemas, WebSocket RPC contract, security rules | TypeScript, **Zod v4** |
| [`apps/relay`](./apps/relay) | Remote MCP server, OAuth 2.1 + PKCE + DCR, WSS bridge, static site mount | **Cloudflare Workers**, **Durable Objects (SQLite)**, **Hono**, **`@modelcontextprotocol/sdk`** |
| [`apps/extension`](./apps/extension) | Manifest V3 Chrome extension, Side Panel UI, snapshots & undo engine | **React 19**, **Vite**, **Tailwind CSS v4**, **Lucide**, Chrome MV3 APIs |
| [`apps/web`](./apps/web) | Product landing page, privacy commitment, and pre-store install guide | **React 19**, **Vite**, **Tailwind CSS v4**, **Lucide** |
| [`apps/video`](./apps/video) | Programmatic 16:9 hero & 9:16 social product videos (source + rendered MP4s) | **Remotion 4**, React, FFmpeg |

Formatting and linting across the monorepo are enforced with **Biome** (`bun run lint`) and verified in GitHub Actions ([`.github/workflows/ci.yml`](./.github/workflows/ci.yml)).

---

## Connect to Claude (3 Steps)

1. **Install the Chrome extension** from the [Chrome Web Store](https://chromewebstore.google.com/detail/khegkgkbohpbbpcpgkbhljppmjljchjc) — or build from source locally:
   ```bash
   git clone https://github.com/becomeopc/agentmarks.git
   cd agentmarks
   bun install
   bun run build:extension
   ```
   (To load a local build, open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select `apps/extension/dist`.)
2. **Open the AgentMarks Side Panel** in Chrome. Wait for the green **Connected** indicator and note your **6-digit pairing code** (valid for 5 minutes, single-use).
3. **Add a Custom Connector in Claude** with URL:
   ```
   https://becomeopc.com/agentmarks/mcp
   ```
   Claude opens `https://becomeopc.com/agentmarks/oauth/authorize`. Enter your 6-digit code, verify permissions, and click **Allow**.
4. **Verify in Claude:** Ask *"Check my bookmarks_status and tell me how many bookmarks I have."*

---

## MCP Tools & Safety Boundaries

AgentMarks exposes **13 MCP tools** with a strict three-tier safety model enforced in both the relay and Chrome extension:

| Tier | Tools | Behavior |
|---|---|---|
| **Read** | `bookmarks_status`, `list_folders`, `list_bookmarks`, `search_bookmarks`, `find_duplicates`, `export_html` | Executes immediately; private folders and all their descendants are completely invisible. |
| **Single Write** | `create_bookmark`, `create_folder`, `update_bookmark`, `move_bookmarks` (1 item only) | Executes immediately and records a local audit log entry. Rejects `javascript:`/`data:` URLs and private folders. |
| **Guarded Batch** | `propose_plan`, `apply_plan`, `undo_last_batch` | All deletions, folder merges, and multi-bookmark moves (>1 item) **must** go through `propose_plan`. `apply_plan` is rejected (`PLAN_NOT_APPROVED`) until explicitly approved in the Chrome Side Panel, and automatically snapshots visible bookmarks for one-click `undo_last_batch`. |

There is **no direct delete tool** — deletions only exist as operations inside `propose_plan`.

---

## Privacy & Security Commitment

- **Zero bookmark storage on our servers:** The Cloudflare Worker + Durable Objects relay only forwards active tool requests and responses in memory. Bookmark titles, URLs, folder trees, search queries, and HTML exports are **never** written to disk, KV, R2, D1, or Durable Object SQLite.
- **Minimal operational logs:** Relay audit metadata stores only `{ timestamp, agentId, agentName, tool, status, durationMs }`.
- **Private folders stay on your device:** Any folder marked Private in the Side Panel (and every nested subfolder/bookmark inside it) is filtered out locally before data leaves Chrome and cannot be read, deleted, or merged by any agent.
- **Short-lived single-use pairing:** 6-digit codes are generated with CSPRNG, expire in 5 minutes, are atomically consumed on first use, and are IP rate-limited (HTTP 429 after 5 failed attempts).
- **OAuth 2.1 + PKCE + per-agent revocation:** Every connected agent gets its own device-bound token and can be revoked instantly from the Chrome Side Panel (immediately invalidating both access and refresh tokens).
- **Authenticated extension WSS:** Only a registered extension presenting its locally stored 256-bit `deviceSecret` in the initial WebSocket `hello` frame can hold a device session; unauthenticated sockets are closed with `4001`.

---

## Local Development

### Prerequisites

- [Bun](https://bun.sh) 1.2+
- [Cloudflare `cf` CLI](https://developers.cloudflare.com/) (for local Worker dev & deployment)
- Chrome (for loading the unpacked MV3 extension)
- FFmpeg (optional, only for re-rendering Remotion MP4 videos)

### Common Commands

```bash
# Install all workspace dependencies
bun install

# Run Biome lint + format checks
bun run lint

# Typecheck all 5 workspaces
bun run typecheck

# Run protocol, relay/OAuth/MCP, and extension unit/integration tests
bun test

# Run the reproducible full-chain E2E verification script
# (pair -> read -> single write -> bulk block -> plan preview -> approve -> apply -> undo -> revoke)
bun run verify:e2e

# Build landing page (outputs to apps/relay/public/agentmarks/) and Chrome extension
bun run build:web
bun run build:extension

# Local Cloudflare Worker development
bun run --cwd apps/relay dev

# Re-render product videos with Remotion (16:9 hero + 9:16 social promo)
bun run --cwd apps/video render:all
```

### Deployment (Cloudflare)

`apps/relay/cloudflare.config.ts` mounts the Worker and static landing page incrementally on `becomeopc.com/agentmarks*` and the RFC 9728 / RFC 8414 OAuth discovery subpaths without modifying `becomeopc.com/*`:

```bash
bun run build:web
cd apps/relay && cf deploy
```

---

## Known Limitations & Roadmap

- **Chrome Web Store review in progress:** Submitted as `khegkgkbohpbbpcpgkbhljppmjljchjc`; until Google completes review, you can install locally via Developer Mode (`Load unpacked` → `apps/extension/dist`).
- **Browser must be open:** Because bookmarks live locally in Chrome and are never cached in the cloud, Chrome must be open with AgentMarks enabled when your AI agent calls bookmark tools.
- **Claude first:** MVP prioritizes Claude Custom Connectors (and MCP clients supporting OAuth 2.1 + DCR + Streamable HTTP such as Cursor/Codex). ChatGPT custom MCP write policies remain under observation.
- **Planned next steps:** Edge Add-ons listing, multi-profile management, optional local-only direct MCP bridge for offline use, and dead-link hygiene checks.

---

## License

[MIT](./LICENSE) — A [BecomeOPC](https://becomeopc.com) product.

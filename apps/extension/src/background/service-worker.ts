import {
  type ExtensionToRelayMessage,
  isMcpToolName,
  type RelayToExtensionMessage,
} from "@agentmarks/protocol";
import type {
  BackgroundBroadcast,
  DeviceCredentials,
  ExtensionUiState,
  SidePanelRequest,
  SidePanelResponse,
} from "../shared/types.ts";
import { BookmarksEngine, createChromeBookmarksAdapter, EngineError } from "./bookmarks-engine.ts";
import { ChromeStateStore, normalizeRelayBaseUrl } from "./storage.ts";

const KEEPALIVE_ALARM_NAME = "agentmarks-keepalive";
const PING_INTERVAL_MS = 20_000;
const BASE_RECONNECT_DELAY_MS = 1_000;
const MAX_RECONNECT_DELAY_MS = 16_000;

const store = new ChromeStateStore();
const engine = new BookmarksEngine(createChromeBookmarksAdapter(), store);

let socket: WebSocket | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;
let isConnecting = false;
let intentionalClose = false;
let didRetryAuthReset = false;

function getExtensionVersion(): string {
  try {
    return chrome.runtime.getManifest().version || "0.1.0";
  } catch {
    return "0.1.0";
  }
}

function buildWsUrl(relayBaseUrl: string, deviceId: string): string {
  const normalized = normalizeRelayBaseUrl(relayBaseUrl);
  const wsBase = normalized.replace(/^https:\/\//i, "wss://").replace(/^http:\/\//i, "ws://");
  return `${wsBase}/ws?deviceId=${encodeURIComponent(deviceId)}`;
}

function buildRegisterUrl(relayBaseUrl: string): string {
  return `${normalizeRelayBaseUrl(relayBaseUrl)}/api/devices/register`;
}

function buildMcpUrl(relayBaseUrl: string): string {
  return `${normalizeRelayBaseUrl(relayBaseUrl)}/mcp`;
}

function clearTimers(): void {
  if (pingTimer !== null) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function sendRelayMessage(msg: ExtensionToRelayMessage): boolean {
  if (!socket || socket.readyState !== WebSocket.OPEN) {
    return false;
  }
  try {
    socket.send(JSON.stringify(msg));
    return true;
  } catch {
    return false;
  }
}

async function updatePendingBadge(pendingCount: number): Promise<void> {
  try {
    if (pendingCount > 0) {
      await chrome.action.setBadgeBackgroundColor({ color: "#D94E28" });
      await chrome.action.setBadgeText({ text: pendingCount > 9 ? "9+" : String(pendingCount) });
    } else {
      await chrome.action.setBadgeText({ text: "" });
    }
  } catch {
    // Ignore badge update errors in environments without action API.
  }
}

async function buildUiState(): Promise<ExtensionUiState> {
  const [relayBaseUrl, session, snapshot] = await Promise.all([
    store.getRelayBaseUrl(),
    store.getSessionState(),
    engine.getUiSnapshotData(),
  ]);
  const creds = await store.getDeviceCredentials(relayBaseUrl);

  // If pairing code is expired, clear it cleanly in the UI payload.
  const pairingCode =
    session.pairingCode && session.pairingCode.expiresAt > Date.now() ? session.pairingCode : null;

  await updatePendingBadge(snapshot.stats.pendingPlans);

  return {
    connectionStatus: session.connectionStatus,
    connectionError: session.connectionError,
    deviceId: creds?.deviceId ?? null,
    relayBaseUrl,
    mcpUrl: buildMcpUrl(relayBaseUrl),
    pairingCode,
    connectedAgents: session.connectedAgents,
    privateFolderIds: snapshot.privateFolderIds,
    folders: snapshot.folders,
    pendingPlans: snapshot.pendingPlans,
    recentPlans: snapshot.recentPlans,
    auditLog: snapshot.auditLog,
    stats: snapshot.stats,
    undoAvailable: snapshot.undoAvailable,
    lastBatch: snapshot.lastBatch,
  };
}

async function broadcastUiState(): Promise<void> {
  try {
    const state = await buildUiState();
    const message: BackgroundBroadcast = { type: "state_updated", state };
    await chrome.runtime.sendMessage(message);
  } catch {
    // Expected when no Side Panel view is currently open.
  }
}

async function ensureDeviceCredentials(relayBaseUrl: string): Promise<DeviceCredentials> {
  const existing = await store.getDeviceCredentials(relayBaseUrl);
  if (existing) {
    return existing;
  }

  const registerUrl = buildRegisterUrl(relayBaseUrl);
  const response = await fetch(registerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ extensionVersion: getExtensionVersion() }),
  });

  if (!response.ok) {
    throw new Error(`Device registration failed (HTTP ${response.status}).`);
  }

  const payload = (await response.json()) as {
    deviceId?: string;
    deviceSecret?: string;
  };
  if (!payload.deviceId || !payload.deviceSecret) {
    throw new Error("Relay returned incomplete device credentials.");
  }

  const creds: DeviceCredentials = {
    deviceId: payload.deviceId,
    deviceSecret: payload.deviceSecret,
    relayBaseUrl: normalizeRelayBaseUrl(relayBaseUrl),
  };
  await store.setDeviceCredentials(creds);
  return creds;
}

function scheduleReconnect(): void {
  if (reconnectTimer !== null) return;
  const delay = Math.min(BASE_RECONNECT_DELAY_MS * 2 ** reconnectAttempt, MAX_RECONNECT_DELAY_MS);
  reconnectAttempt = Math.min(reconnectAttempt + 1, 5);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void connectToRelay();
  }, delay);
}

async function handleRelayMessage(msg: RelayToExtensionMessage): Promise<void> {
  switch (msg.type) {
    case "hello_ack": {
      reconnectAttempt = 0;
      didRetryAuthReset = false;
      const validCode =
        msg.pairingCode && msg.pairingCode.expiresAt > Date.now() ? msg.pairingCode : null;
      await store.patchSessionState({
        connectionStatus: "connected",
        connectionError: null,
        connectedAgents: msg.connectedAgents ?? [],
        pairingCode: validCode,
      });
      if (!validCode) {
        sendRelayMessage({ type: "request_pairing_code" });
      }
      await broadcastUiState();
      break;
    }

    case "pong": {
      // Heartbeat acknowledged — keeps SW alive.
      break;
    }

    case "pairing_code": {
      await store.patchSessionState({
        pairingCode: { code: msg.code, expiresAt: msg.expiresAt },
      });
      await broadcastUiState();
      break;
    }

    case "agents_updated": {
      await store.patchSessionState({
        connectedAgents: msg.connectedAgents ?? [],
      });
      await broadcastUiState();
      break;
    }

    case "rpc_request": {
      if (!isMcpToolName(msg.tool)) {
        sendRelayMessage({
          type: "rpc_response",
          requestId: msg.requestId,
          ok: false,
          error: {
            code: "UNKNOWN_TOOL",
            message: `Unsupported tool "${String(msg.tool)}".`,
          },
        });
        return;
      }

      try {
        const result = await engine.executeTool(
          msg.tool,
          msg.args ?? {},
          msg.agentName || "AI Agent",
        );
        sendRelayMessage({
          type: "rpc_response",
          requestId: msg.requestId,
          ok: true,
          result,
        });
      } catch (err) {
        const code = err instanceof EngineError ? err.code : "INTERNAL_ERROR";
        const message = err instanceof Error ? err.message : "Failed to execute bookmark tool.";
        sendRelayMessage({
          type: "rpc_response",
          requestId: msg.requestId,
          ok: false,
          error: { code, message },
        });
      }

      await broadcastUiState();
      break;
    }

    case "error": {
      const lowerCode = (msg.code || "").toLowerCase();
      if (
        !didRetryAuthReset &&
        (lowerCode.includes("auth") ||
          lowerCode.includes("device") ||
          lowerCode.includes("unauthorized") ||
          lowerCode.includes("secret"))
      ) {
        didRetryAuthReset = true;
        const relayBaseUrl = await store.getRelayBaseUrl();
        await store.clearDeviceCredentials(relayBaseUrl);
        await reconnectNow();
        return;
      }

      await store.patchSessionState({
        connectionStatus: "error",
        connectionError: msg.message || "Relay reported an error.",
      });
      await broadcastUiState();
      break;
    }
  }
}

async function connectToRelay(): Promise<void> {
  if (isConnecting) return;
  if (
    socket &&
    (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)
  ) {
    return;
  }

  isConnecting = true;
  intentionalClose = false;
  clearTimers();

  try {
    await store.patchSessionState({
      connectionStatus: "connecting",
      connectionError: null,
    });
    await broadcastUiState();

    const relayBaseUrl = await store.getRelayBaseUrl();
    const creds = await ensureDeviceCredentials(relayBaseUrl);
    const wsUrl = buildWsUrl(relayBaseUrl, creds.deviceId);

    const ws = new WebSocket(wsUrl);
    socket = ws;

    ws.addEventListener("open", () => {
      isConnecting = false;
      sendRelayMessage({
        type: "hello",
        deviceId: creds.deviceId,
        deviceSecret: creds.deviceSecret,
        extensionVersion: getExtensionVersion(),
      });

      if (pingTimer !== null) {
        clearInterval(pingTimer);
      }
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          sendRelayMessage({ type: "ping", ts: Date.now() });
        }
      }, PING_INTERVAL_MS);
    });

    ws.addEventListener("message", (event) => {
      void (async () => {
        try {
          const text = typeof event.data === "string" ? event.data : "";
          if (!text) return;
          const parsed = JSON.parse(text) as RelayToExtensionMessage;
          await handleRelayMessage(parsed);
        } catch (err) {
          console.error("[AgentMarks] Failed to process relay message:", err);
        }
      })();
    });

    ws.addEventListener("close", (event) => {
      isConnecting = false;
      if (socket === ws) {
        socket = null;
      }
      if (pingTimer !== null) {
        clearInterval(pingTimer);
        pingTimer = null;
      }

      void (async () => {
        if (intentionalClose) {
          return;
        }
        await store.patchSessionState({
          connectionStatus: "disconnected",
          connectionError:
            event.reason || (event.code !== 1000 ? `Disconnected (code ${event.code})` : null),
        });
        await broadcastUiState();
        scheduleReconnect();
      })();
    });

    ws.addEventListener("error", () => {
      isConnecting = false;
      void (async () => {
        await store.patchSessionState({
          connectionStatus: "error",
          connectionError: "Could not reach AgentMarks relay. Retrying…",
        });
        await broadcastUiState();
      })();
    });
  } catch (err) {
    isConnecting = false;
    const message = err instanceof Error ? err.message : "Failed to connect to relay.";
    await store.patchSessionState({
      connectionStatus: "error",
      connectionError: message,
    });
    await broadcastUiState();
    scheduleReconnect();
  }
}

async function reconnectNow(): Promise<void> {
  reconnectAttempt = 0;
  intentionalClose = true;
  clearTimers();
  if (socket) {
    try {
      socket.close(1000, "Reconnecting");
    } catch {
      // Ignore close failures
    }
    socket = null;
  }
  isConnecting = false;
  await connectToRelay();
}

async function ensureKeepaliveAlarm(): Promise<void> {
  try {
    const existing = await chrome.alarms.get(KEEPALIVE_ALARM_NAME);
    if (!existing) {
      await chrome.alarms.create(KEEPALIVE_ALARM_NAME, { periodInMinutes: 1 });
    }
  } catch (err) {
    console.error("[AgentMarks] Failed to configure keepalive alarm:", err);
  }
}

async function configureSidePanelBehavior(): Promise<void> {
  try {
    if (chrome.sidePanel?.setPanelBehavior) {
      await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
    }
  } catch (err) {
    console.error("[AgentMarks] Failed to set sidePanel behavior:", err);
  }
}

async function handleSidePanelRequest(request: SidePanelRequest): Promise<SidePanelResponse> {
  try {
    switch (request.type) {
      case "get_state": {
        if (!socket || socket.readyState === WebSocket.CLOSED) {
          void connectToRelay();
        }
        const state = await buildUiState();
        return { ok: true, state };
      }

      case "refresh_pairing_code": {
        if (!socket || socket.readyState !== WebSocket.OPEN) {
          await reconnectNow();
        } else {
          sendRelayMessage({ type: "request_pairing_code" });
        }
        const state = await buildUiState();
        return { ok: true, state };
      }

      case "revoke_agent": {
        if (!request.agentId) {
          throw new EngineError("INVALID_ARGUMENT", "agentId is required.");
        }
        const sent = sendRelayMessage({ type: "revoke_agent", agentId: request.agentId });
        if (!sent) {
          throw new EngineError("OFFLINE", "Not connected to relay. Reconnect to revoke agent.");
        }
        // Optimistically remove from session state until relay confirms via agents_updated
        const session = await store.getSessionState();
        await store.patchSessionState({
          connectedAgents: session.connectedAgents.filter((a) => a.agentId !== request.agentId),
        });
        const state = await buildUiState();
        await broadcastUiState();
        return { ok: true, state };
      }

      case "toggle_private_folder": {
        await engine.togglePrivateFolder(request.folderId, request.isPrivate);
        const state = await buildUiState();
        await broadcastUiState();
        return { ok: true, state };
      }

      case "approve_plan": {
        const plan = await engine.approvePlan(request.planId);
        const state = await buildUiState();
        await broadcastUiState();
        return { ok: true, state, data: { plan } };
      }

      case "approve_and_apply_plan": {
        const { plan, result } = await engine.approveAndApplyPlan(request.planId);
        const state = await buildUiState();
        await broadcastUiState();
        return { ok: true, state, data: { plan, applyResult: result } };
      }

      case "reject_plan": {
        const plan = await engine.rejectPlan(request.planId);
        const state = await buildUiState();
        await broadcastUiState();
        return { ok: true, state, data: { plan } };
      }

      case "undo_last_batch": {
        const undoResult = await engine.executeTool(
          "undo_last_batch",
          request.batchId ? { batch_id: request.batchId } : {},
          "You (Chrome)",
        );
        const state = await buildUiState();
        await broadcastUiState();
        return {
          ok: true,
          state,
          data: {
            undoResult: undoResult as {
              batch_id: string;
              plan_id: string;
              restored_items: number;
              removed_created_folders: number;
              status: "undone";
            },
          },
        };
      }

      case "export_html_download": {
        const exportHtml = (await engine.executeTool("export_html", {}, "You (Chrome)")) as {
          filename: string;
          bookmark_count: number;
          folder_count: number;
          html: string;
        };
        const state = await buildUiState();
        await broadcastUiState();
        return { ok: true, state, data: { exportHtml } };
      }

      case "set_relay_url": {
        const raw = request.relayBaseUrl.trim();
        let parsed: URL;
        try {
          parsed = new URL(raw);
        } catch {
          throw new EngineError(
            "INVALID_URL",
            "Please enter a valid http:// or https:// relay URL.",
          );
        }
        if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
          throw new EngineError("INVALID_URL", "Relay URL must use https:// or http://.");
        }
        await store.setRelayBaseUrl(raw);
        await store.patchSessionState({
          pairingCode: null,
          connectedAgents: [],
          connectionError: null,
        });
        await reconnectNow();
        const state = await buildUiState();
        await broadcastUiState();
        return { ok: true, state };
      }

      case "reconnect": {
        await reconnectNow();
        const state = await buildUiState();
        return { ok: true, state };
      }
    }
  } catch (err) {
    const code = err instanceof EngineError ? err.code : "ERROR";
    const message = err instanceof Error ? err.message : "Action failed.";
    let state: ExtensionUiState | undefined;
    try {
      state = await buildUiState();
    } catch {
      state = undefined;
    }
    return { ok: false, code, message, state };
  }
}

// --- Top-level synchronous MV3 listener registrations ---

void configureSidePanelBehavior();
void ensureKeepaliveAlarm();

chrome.runtime.onInstalled.addListener(() => {
  void (async () => {
    await configureSidePanelBehavior();
    await ensureKeepaliveAlarm();
    await connectToRelay();
  })();
});

chrome.runtime.onStartup.addListener(() => {
  void (async () => {
    await configureSidePanelBehavior();
    await ensureKeepaliveAlarm();
    await connectToRelay();
  })();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== KEEPALIVE_ALARM_NAME) return;
  void (async () => {
    if (socket && socket.readyState === WebSocket.OPEN) {
      sendRelayMessage({ type: "ping", ts: Date.now() });
    } else if (!isConnecting) {
      await connectToRelay();
    }
  })();
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) {
    return false;
  }
  if (!message || typeof message !== "object" || !("type" in message)) {
    return false;
  }
  const req = message as SidePanelRequest | BackgroundBroadcast;
  if (req.type === "state_updated") {
    return false;
  }

  void (async () => {
    const response = await handleSidePanelRequest(req as SidePanelRequest);
    sendResponse(response);
  })();
  return true; // Keeps message channel open for async response.
});

// Broadcast bookmark changes to open Side Panel (debounced lightly).
let bookmarkRefreshTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleBookmarkStateBroadcast(): void {
  if (bookmarkRefreshTimer !== null) return;
  bookmarkRefreshTimer = setTimeout(() => {
    bookmarkRefreshTimer = null;
    void broadcastUiState();
  }, 250);
}

chrome.bookmarks.onCreated.addListener(scheduleBookmarkStateBroadcast);
chrome.bookmarks.onRemoved.addListener(scheduleBookmarkStateBroadcast);
chrome.bookmarks.onChanged.addListener(scheduleBookmarkStateBroadcast);
chrome.bookmarks.onMoved.addListener(scheduleBookmarkStateBroadcast);

// Kick off connection immediately when SW wakes up.
void connectToRelay();

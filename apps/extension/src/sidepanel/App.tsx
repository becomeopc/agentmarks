import {
  AGENTMARKS_MCP_URL,
  AGENTMARKS_PUBLIC_BASE_URL,
  PAIRING_CODE_TTL_MS,
  type StoredPlan,
} from "@agentmarks/protocol";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  Download,
  Folder,
  FolderLock,
  Lock,
  RefreshCw,
  Undo2,
  Unlock,
  Unplug,
  X,
} from "lucide-react";
import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  BackgroundBroadcast,
  ConnectionStatus,
  ExtensionUiState,
  SidePanelRequest,
  SidePanelResponse,
} from "../shared/types.ts";

type TabId = "overview" | "agents" | "privacy" | "activity";

const TABS: readonly { id: TabId; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "agents", label: "Agents" },
  { id: "privacy", label: "Privacy" },
  { id: "activity", label: "Activity" },
];

const STARTER_PROMPTS = [
  {
    label: "Organize my bookmarks by workflow",
    prompt:
      "Review my Chrome bookmarks with list_folders and list_bookmarks, then use propose_plan to organize them cleanly by workflow (Work, Reading, Tools, Reference) without deleting anything yet.",
  },
  {
    label: "Find and deduplicate saved links",
    prompt:
      "Run find_duplicates across my Chrome bookmarks and propose a safe deduplication plan using propose_plan so I can review every removal before applying.",
  },
  {
    label: "Audit and clean up stale folders",
    prompt:
      "Inspect my Chrome bookmark folders and suggest a tidy folder hierarchy with propose_plan that merges redundant folders and renames unclear titles.",
  },
];

const BTN_BASE =
  "inline-flex items-center justify-center gap-1.5 min-h-[32px] px-[11px] py-1.5 rounded-md border text-xs font-semibold cursor-pointer whitespace-nowrap transition-[background-color,border-color,transform,color] duration-150 ease-[var(--ease-tactile)] active:not-disabled:translate-y-[0.5px] disabled:opacity-50 disabled:cursor-not-allowed";

const BTN_DEFAULT = `${BTN_BASE} border-ink/16 bg-surface text-ink hover:not-disabled:bg-linen`;
const BTN_PRIMARY = `${BTN_BASE} border-ink bg-ink text-white hover:not-disabled:bg-[#2c2a26] hover:not-disabled:border-[#2c2a26]`;
const BTN_VERMILION = `${BTN_BASE} border-ribbon bg-ribbon text-white hover:not-disabled:bg-[#c1421f] hover:not-disabled:border-[#c1421f]`;
const BTN_DANGER_GHOST = `${BTN_BASE} border-crimson/25 bg-transparent text-crimson hover:not-disabled:bg-crimson/11`;
const BTN_SM = "min-h-[28px] px-[9px] py-1 text-[11.5px]";

const CARD_CLASS = "bg-surface rounded-xl shadow-[var(--shadow-card)] px-3.5 py-[13px]";

function formatCodeWithDot(code: string): string {
  const digits = code.replace(/\D/g, "");
  if (digits.length !== 6) return code;
  return `${digits.slice(0, 3)} · ${digits.slice(3)}`;
}

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.ceil(msRemaining / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${min}:${sec.toString().padStart(2, "0")}`;
}

function formatTimestamp(ts: number): string {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleTimeString();
  }
}

function formatRelativeTime(ts: number | null): string {
  if (!ts) return "Never used yet";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return formatTimestamp(ts);
}

function statusLabel(status: ConnectionStatus): string {
  switch (status) {
    case "connected":
      return "Connected";
    case "connecting":
      return "Reconnecting";
    case "error":
    case "disconnected":
      return "Offline";
  }
}

function statusPillClasses(status: ConnectionStatus): string {
  switch (status) {
    case "connected":
      return "bg-sage/11 text-sage border-sage/20";
    case "connecting":
      return "bg-amber/12 text-amber border-amber/22";
    case "error":
    case "disconnected":
      return "bg-crimson/11 text-crimson border-crimson/22";
  }
}

function opTypeLabel(type: string): string {
  switch (type) {
    case "create_folder":
      return "New Folder";
    case "move":
      return "Move";
    case "update":
      return "Update";
    case "delete":
      return "Delete";
    case "merge_folders":
      return "Merge";
    default:
      return type;
  }
}

function opTagClasses(type: string): string {
  switch (type) {
    case "delete":
    case "merge_folders":
      return "bg-crimson/11 text-crimson";
    case "create_folder":
      return "bg-sage/11 text-sage";
    case "move":
    case "update":
      return "bg-amber/12 text-amber";
    default:
      return "bg-linen text-ink-secondary";
  }
}

function auditStatusClasses(status: "ok" | "blocked" | "error"): string {
  switch (status) {
    case "ok":
      return "bg-sage/11 text-sage";
    case "blocked":
      return "bg-amber/12 text-amber";
    case "error":
      return "bg-crimson/11 text-crimson";
  }
}

async function sendSwRequest(request: SidePanelRequest): Promise<SidePanelResponse> {
  try {
    const response = (await chrome.runtime.sendMessage(request)) as SidePanelResponse | undefined;
    if (!response) {
      return {
        ok: false,
        code: "NO_RESPONSE",
        message: "Extension background worker did not respond.",
      };
    }
    return response;
  } catch (err) {
    return {
      ok: false,
      code: "RUNTIME_ERROR",
      message: err instanceof Error ? err.message : "Could not reach extension background.",
    };
  }
}

function triggerHtmlDownload(filename: string, html: string): void {
  const blob = new Blob([html], { type: "text/html;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function BrandRibbonIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="12" height="12" rx="2.5" fill="#F7F5F0" />
      <path d="M7.5 1.5H12.5V13.6L10 11.1L7.5 13.6V1.5Z" fill="#D94E28" />
      <rect x="3.7" y="5.2" width="2.6" height="1.1" rx="0.55" fill="#C9C3B8" />
      <rect x="3.7" y="7.5" width="2.6" height="1.1" rx="0.55" fill="#C9C3B8" />
      <rect x="3.7" y="9.8" width="2.0" height="1.1" rx="0.55" fill="#C9C3B8" />
    </svg>
  );
}

export function App() {
  const [state, setState] = useState<ExtensionUiState | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [relayInput, setRelayInput] = useState<string>(AGENTMARKS_PUBLIC_BASE_URL);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    overview: null,
    agents: null,
    privacy: null,
    activity: null,
  });

  const relayInputId = useId();
  const relayHintId = useId();

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  }, []);

  const refreshState = useCallback(async () => {
    const res = await sendSwRequest({ type: "get_state" });
    if (res.ok) {
      setState(res.state);
      setRelayInput(res.state.relayBaseUrl);
    } else if (res.state) {
      setState(res.state);
    }
  }, []);

  useEffect(() => {
    void refreshState();

    const onMessage = (message: unknown) => {
      if (
        message &&
        typeof message === "object" &&
        "type" in message &&
        (message as BackgroundBroadcast).type === "state_updated"
      ) {
        const next = (message as BackgroundBroadcast).state;
        setState(next);
      }
    };

    chrome.runtime.onMessage.addListener(onMessage);
    return () => {
      chrome.runtime.onMessage.removeListener(onMessage);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [refreshState]);

  // 1-second ticker for pairing code countdown
  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const runAction = useCallback(
    async (
      key: string,
      request: SidePanelRequest,
      onSuccess?: (res: Extract<SidePanelResponse, { ok: true }>) => void,
    ) => {
      setBusyAction(key);
      try {
        const res = await sendSwRequest(request);
        if (res.ok) {
          setState(res.state);
          onSuccess?.(res);
        } else {
          if (res.state) setState(res.state);
          showToast(res.message, true);
        }
      } finally {
        setBusyAction(null);
      }
    },
    [showToast],
  );

  const copyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`${label} copied`);
      } catch {
        showToast("Clipboard permission unavailable", true);
      }
    },
    [showToast],
  );

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;

    if (nextIdx !== null) {
      const targetTab = TABS[nextIdx];
      if (!targetTab) return;
      e.preventDefault();
      setActiveTab(targetTab.id);
      tabRefs.current[targetTab.id]?.focus();
    }
  };

  const handleSaveRelayUrl = async (rawUrl: string) => {
    const trimmed = rawUrl.trim();
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      showToast("Enter a valid https:// or http:// relay URL.", true);
      return;
    }

    // Request optional host permission directly during user gesture for localhost/127.0.0.1
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") &&
      chrome.permissions?.request
    ) {
      try {
        const originPattern = `${parsed.origin}/*`;
        const granted = await chrome.permissions.request({ origins: [originPattern] });
        if (!granted) {
          showToast("Host permission is required to connect to a local relay.", true);
          return;
        }
      } catch {
        // Proceed if browser doesn't require explicit grant
      }
    }

    await runAction("set_relay", { type: "set_relay_url", relayBaseUrl: trimmed }, (res) => {
      setRelayInput(res.state.relayBaseUrl);
      showToast("Relay URL updated — reconnecting");
    });
  };

  const pairingCountdown = useMemo(() => {
    if (!state?.pairingCode) return null;
    const remaining = state.pairingCode.expiresAt - nowMs;
    if (remaining <= 0) return null;
    const pct = Math.max(0, Math.min(100, (remaining / PAIRING_CODE_TTL_MS) * 100));
    return { remaining, pct };
  }, [state?.pairingCode, nowMs]);

  const pendingActionablePlans = useMemo(() => state?.pendingPlans ?? [], [state?.pendingPlans]);

  const renderPlanCard = (plan: StoredPlan) => {
    const isApprovedWaiting = plan.status === "approved";
    const totalDeletes = plan.counts.delete;
    const totalMerges = plan.counts.mergeFolders;

    return (
      <article
        key={plan.planId}
        className={`${CARD_CLASS} border-l-[3px] border-l-ribbon`}
        aria-label={`Plan: ${plan.title}`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <h2 className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-ink">
            {plan.title}
          </h2>
          <span
            className={`text-[10px] font-bold uppercase tracking-[0.04em] px-1.5 py-[1.5px] rounded-full shrink-0 ${
              isApprovedWaiting ? "bg-sage/11 text-sage" : "bg-amber/12 text-amber"
            }`}
          >
            {isApprovedWaiting ? "Approved" : "Needs Review"}
          </span>
        </div>

        <div className="flex items-center flex-wrap gap-1.5 mb-2 text-[11.5px] text-ink-secondary">
          <span>
            Proposed by <strong className="text-ink">{plan.agentName}</strong>
          </span>
          <span>·</span>
          <span className="tabular-nums">{formatTimestamp(plan.createdAt)}</span>
        </div>

        {plan.summary && <p className="m-0 mb-2 text-xs text-ink-secondary">{plan.summary}</p>}

        <div className="flex flex-wrap gap-[5px] mb-[9px]">
          {plan.counts.createFolder > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-linen text-ink tabular-nums">
              +{plan.counts.createFolder} folder{plan.counts.createFolder === 1 ? "" : "s"}
            </span>
          )}
          {plan.counts.move > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-linen text-ink tabular-nums">
              {plan.counts.move} move{plan.counts.move === 1 ? "" : "s"}
            </span>
          )}
          {plan.counts.update > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-linen text-ink tabular-nums">
              {plan.counts.update} rename{plan.counts.update === 1 ? "" : "s"}
            </span>
          )}
          {totalMerges > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ribbon/10 text-ribbon tabular-nums">
              {totalMerges} merge{totalMerges === 1 ? "" : "s"}
            </span>
          )}
          {totalDeletes > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-crimson/11 text-crimson tabular-nums">
              {totalDeletes} delete{totalDeletes === 1 ? "" : "s"}
            </span>
          )}
        </div>

        <ul
          className="list-none m-0 mb-2.5 max-h-[210px] overflow-y-auto flex flex-col gap-1.5 border border-ink/9 rounded-lg bg-canvas p-[7px]"
          aria-label="Planned bookmark changes"
        >
          {plan.preview.map((item) => (
            <li
              key={`${plan.planId}-${item.index}`}
              className={`flex flex-col gap-[3px] px-2 py-[7px] rounded-md border ${
                item.destructive ? "border-crimson/25 bg-[#fff9f8]" : "border-ink/9 bg-surface"
              }`}
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className={`text-[10px] font-bold uppercase tracking-[0.04em] px-1.5 py-[1.5px] rounded shrink-0 ${opTagClasses(item.type)}`}
                >
                  {opTypeLabel(item.type)}
                </span>
                <span className="text-xs font-semibold text-ink truncate">{item.label}</span>
              </div>
              {(item.before || item.after) && (
                <div className="flex items-center flex-wrap gap-[5px] text-[11px] text-ink-secondary break-words">
                  {item.before && (
                    <span className="text-ink-subtle line-through">{item.before}</span>
                  )}
                  {item.before && item.after && (
                    <ArrowRight className="w-3 h-3 text-ink-subtle shrink-0" aria-hidden="true" />
                  )}
                  {item.after && (
                    <span
                      className={`font-medium ${item.destructive ? "text-crimson" : "text-ink"}`}
                    >
                      {item.after}
                    </span>
                  )}
                </div>
              )}
              {item.reason && (
                <div className="text-[11px] text-ink-subtle italic">{item.reason}</div>
              )}
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className={`${BTN_PRIMARY} flex-1`}
            disabled={busyAction !== null}
            onClick={() =>
              void runAction(
                `apply:${plan.planId}`,
                { type: "approve_and_apply_plan", planId: plan.planId },
                (res) => {
                  const ops = res.data?.applyResult?.applied_operations ?? plan.preview.length;
                  showToast(`Applied ${ops} change${ops === 1 ? "" : "s"} (Undo ready)`);
                },
              )
            }
          >
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{busyAction === `apply:${plan.planId}` ? "Applying…" : "Approve & Apply"}</span>
          </button>

          {!isApprovedWaiting && (
            <button
              type="button"
              className={BTN_DEFAULT}
              disabled={busyAction !== null}
              onClick={() =>
                void runAction(
                  `approve:${plan.planId}`,
                  { type: "approve_plan", planId: plan.planId },
                  () => showToast("Approved — agent can now call apply_plan"),
                )
              }
            >
              Approve for Agent
            </button>
          )}

          <button
            type="button"
            className={BTN_DANGER_GHOST}
            disabled={busyAction !== null}
            onClick={() =>
              void runAction(
                `reject:${plan.planId}`,
                { type: "reject_plan", planId: plan.planId },
                () => showToast("Plan rejected"),
              )
            }
          >
            <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Reject</span>
          </button>
        </div>
      </article>
    );
  };

  const connectionStatus: ConnectionStatus = state?.connectionStatus ?? "connecting";
  const mcpUrl = state?.mcpUrl ?? AGENTMARKS_MCP_URL;

  return (
    <div className="flex flex-col min-h-screen max-w-full px-3 pt-3 pb-6 gap-2.5">
      <header className="flex items-center justify-between gap-2 px-0.5 pt-0.5 pb-1">
        <div className="flex items-center gap-[9px] min-w-0">
          <div className="grid place-items-center w-7 h-7 rounded-[7px] bg-ink shrink-0 shadow-[0_1px_2px_rgba(23,22,20,0.16)]">
            <BrandRibbonIcon />
          </div>
          <div className="min-w-0">
            <h1 className="m-0 text-[15px] font-semibold tracking-[-0.02em] text-ink leading-[1.15]">
              AgentMarks
            </h1>
            <div className="text-[11px] text-ink-subtle leading-[1.2]">AI Bookmark Bridge</div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`inline-flex items-center gap-1.5 px-[9px] py-1 rounded-full text-[11px] font-semibold leading-none border whitespace-nowrap ${statusPillClasses(connectionStatus)}`}
            data-status={connectionStatus}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full bg-current shrink-0 ${
                connectionStatus === "connecting" ? "animate-pulse-dot" : ""
              }`}
              aria-hidden="true"
            />
            {statusLabel(connectionStatus)}
          </span>
          <button
            type="button"
            className={`${BTN_DEFAULT} min-h-[28px] min-w-[28px] px-[7px] py-1`}
            aria-label="Reconnect to relay"
            disabled={busyAction === "reconnect"}
            onClick={() =>
              void runAction("reconnect", { type: "reconnect" }, () =>
                showToast("Reconnecting to relay…"),
              )
            }
          >
            <RefreshCw
              className={`w-[13px] h-[13px] ${busyAction === "reconnect" ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </button>
        </div>
      </header>

      {state?.connectionError && connectionStatus !== "connected" && (
        <div
          className="flex items-center justify-between gap-2 px-[11px] py-[9px] rounded-xl bg-crimson/11 border border-crimson/24 text-crimson text-xs"
          role="alert"
        >
          <span className="inline-flex items-center gap-1.5 min-w-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="break-words">{state.connectionError}</span>
          </span>
          <button
            type="button"
            className={`${BTN_DEFAULT} ${BTN_SM}`}
            disabled={busyAction === "reconnect"}
            onClick={() => void runAction("reconnect", { type: "reconnect" })}
          >
            Retry
          </button>
        </div>
      )}

      <nav aria-label="Sections">
        <div
          className="grid grid-cols-4 gap-1 p-[3px] bg-linen rounded-[9px] border border-ink/9"
          role="tablist"
        >
          {TABS.map((tab, idx) => {
            const isSelected = activeTab === tab.id;
            const pendingCount = state?.stats.pendingPlans ?? 0;
            const agentCount = state?.connectedAgents.length ?? 0;
            const privateCount = state?.stats.privateFolders ?? 0;

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`panel-${tab.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className={`inline-flex items-center justify-center gap-1 min-h-[30px] px-1.5 py-[5px] border-0 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap overflow-hidden transition-[background-color,color,box-shadow] duration-150 ease-[var(--ease-tactile)] ${
                  isSelected
                    ? "bg-surface text-ink shadow-[0_1px_2px_rgba(23,22,20,0.08),0_0_0_1px_rgba(23,22,20,0.09)]"
                    : "bg-transparent text-ink-secondary hover:text-ink"
                }`}
              >
                <span className="truncate">{tab.label}</span>
                {tab.id === "overview" && pendingCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold bg-ribbon text-white tabular-nums shrink-0">
                    {pendingCount}
                  </span>
                )}
                {tab.id === "agents" && agentCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold bg-linen-hover text-ink-secondary tabular-nums shrink-0">
                    {agentCount}
                  </span>
                )}
                {tab.id === "privacy" && privateCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold bg-linen-hover text-ink-secondary tabular-nums shrink-0">
                    {privateCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="flex flex-col gap-2.5">
        {/* OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div
            id="panel-overview"
            role="tabpanel"
            aria-labelledby="tab-overview"
            className="flex flex-col gap-2.5"
          >
            {pendingActionablePlans.map(renderPlanCard)}

            <section
              className={`${CARD_CLASS} flex flex-col gap-2.5`}
              aria-labelledby="pairing-heading"
            >
              <div>
                <h2
                  id="pairing-heading"
                  className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-ink"
                >
                  Pair an AI Assistant
                </h2>
                <p className="m-0 text-xs text-ink-secondary">
                  Enter this one-time code when connecting Claude or another MCP agent.
                </p>
              </div>

              <div className="flex items-center justify-between gap-2.5 px-3.5 py-3 bg-canvas rounded-[10px] border border-ink/9">
                {state?.pairingCode && pairingCountdown ? (
                  <>
                    <output
                      className="font-mono tabular-nums text-[26px] font-bold tracking-[0.06em] text-ink leading-[1.1] select-all"
                      aria-label="6-digit pairing code"
                    >
                      {formatCodeWithDot(state.pairingCode.code)}
                    </output>
                    <span className="text-[11px] font-semibold text-ink-secondary whitespace-nowrap tabular-nums">
                      Expires {formatCountdown(pairingCountdown.remaining)}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-sm text-ink-subtle">
                    {connectionStatus === "connected"
                      ? "Generating code…"
                      : "Connect to generate code"}
                  </span>
                )}
              </div>

              <div
                className="w-full h-[3px] bg-linen rounded-full overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className="h-full bg-ribbon rounded-full transition-[width] duration-[900ms] ease-linear"
                  style={{ width: `${pairingCountdown?.pct ?? 0}%` }}
                />
              </div>

              <div className="grid grid-cols-[1fr_auto] gap-1.5">
                <button
                  type="button"
                  className={BTN_PRIMARY}
                  disabled={!state?.pairingCode || !pairingCountdown}
                  onClick={() => {
                    if (state?.pairingCode) {
                      void copyText(state.pairingCode.code, "Pairing code");
                    }
                  }}
                >
                  <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Copy Code</span>
                </button>
                <button
                  type="button"
                  className={BTN_DEFAULT}
                  disabled={busyAction === "refresh_code"}
                  onClick={() =>
                    void runAction("refresh_code", { type: "refresh_pairing_code" }, () =>
                      showToast("Requested fresh pairing code"),
                    )
                  }
                >
                  <RefreshCw
                    className={`w-[13px] h-[13px] shrink-0 ${
                      busyAction === "refresh_code" ? "animate-spin" : ""
                    }`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              </div>

              <details className="disclosure group border-t border-ink/9 pt-[9px]">
                <summary className="list-none flex items-center gap-1.5 min-h-[26px] text-xs font-semibold text-ink-secondary hover:text-ink cursor-pointer select-none rounded-md">
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 transition-transform duration-150 group-open:rotate-90"
                    aria-hidden="true"
                  />
                  <span>Connect to Claude (3 quick steps)</span>
                </summary>
                <div className="pt-[9px] flex flex-col gap-2">
                  <ol className="m-0 pl-[18px] list-decimal flex flex-col gap-[5px] text-xs text-ink-secondary">
                    <li>
                      Open <strong className="text-ink">Claude → Settings → Connectors</strong> and
                      click <strong className="text-ink">Add custom connector</strong>.
                    </li>
                    <li>Paste the AgentMarks MCP URL below and click Connect.</li>
                    <li>
                      Enter the <strong className="text-ink">6-digit code</strong> above on the
                      authorization page.
                    </li>
                  </ol>
                  <div className="flex items-center gap-1.5 px-2 py-1.5 bg-canvas rounded-md border border-ink/9">
                    <span className="flex-1 min-w-0 truncate font-mono tabular-nums text-[11px] text-ink">
                      {mcpUrl}
                    </span>
                    <button
                      type="button"
                      className={`${BTN_DEFAULT} ${BTN_SM}`}
                      onClick={() => void copyText(mcpUrl, "Connector URL")}
                    >
                      <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Copy URL</span>
                    </button>
                  </div>
                </div>
              </details>
            </section>

            <section className="grid grid-cols-3 gap-1.5" aria-label="Bookmark summary">
              <div className="bg-surface rounded-[10px] shadow-[var(--shadow-card)] px-2.5 py-[9px] flex flex-col gap-0.5">
                <span className="font-mono tabular-nums text-[17px] font-bold text-ink leading-[1.15]">
                  {state?.stats.visibleBookmarks ?? 0}
                </span>
                <span className="text-[11px] text-ink-subtle">Visible links</span>
              </div>
              <div className="bg-surface rounded-[10px] shadow-[var(--shadow-card)] px-2.5 py-[9px] flex flex-col gap-0.5">
                <span className="font-mono tabular-nums text-[17px] font-bold text-ink leading-[1.15]">
                  {state?.stats.visibleFolders ?? 0}
                </span>
                <span className="text-[11px] text-ink-subtle">Folders</span>
              </div>
              <div className="bg-surface rounded-[10px] shadow-[var(--shadow-card)] px-2.5 py-[9px] flex flex-col gap-0.5">
                <span className="font-mono tabular-nums text-[17px] font-bold text-ink leading-[1.15]">
                  {state?.stats.privateFolders ?? 0}
                </span>
                <span className="text-[11px] text-ink-subtle">Private locked</span>
              </div>
            </section>

            <section className={CARD_CLASS} aria-labelledby="quick-actions-heading">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2
                  id="quick-actions-heading"
                  className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-ink"
                >
                  Safety &amp; Backups
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-[7px]">
                <button
                  type="button"
                  className={BTN_DEFAULT}
                  disabled={!state?.undoAvailable || busyAction !== null}
                  onClick={() =>
                    void runAction("undo", { type: "undo_last_batch" }, (res) => {
                      const restored = res.data?.undoResult?.restored_items ?? 0;
                      showToast(`Restored ${restored} bookmark item${restored === 1 ? "" : "s"}`);
                    })
                  }
                >
                  <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{busyAction === "undo" ? "Restoring…" : "Undo Last Batch"}</span>
                </button>
                <button
                  type="button"
                  className={BTN_DEFAULT}
                  disabled={busyAction !== null}
                  onClick={() =>
                    void runAction("export_html", { type: "export_html_download" }, (res) => {
                      const exp = res.data?.exportHtml;
                      if (exp) {
                        triggerHtmlDownload(exp.filename, exp.html);
                        showToast(`Exported ${exp.bookmark_count} bookmarks`);
                      }
                    })
                  }
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{busyAction === "export_html" ? "Exporting…" : "Export HTML"}</span>
                </button>
              </div>
              {state?.lastBatch && (
                <p className="m-0 mt-2 text-xs text-ink-secondary">
                  Ready to undo: <strong className="text-ink">{state.lastBatch.plan_title}</strong>{" "}
                  ({state.lastBatch.applied_operations} ops ·{" "}
                  <span className="tabular-nums">
                    {formatTimestamp(state.lastBatch.applied_at)}
                  </span>
                  )
                </p>
              )}
            </section>

            <section className={CARD_CLASS} aria-labelledby="starter-prompts-heading">
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2
                  id="starter-prompts-heading"
                  className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-ink"
                >
                  Starter Prompts for Claude
                </h2>
              </div>
              <div className="flex flex-col gap-1.5">
                {STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => void copyText(item.prompt, "Prompt")}
                    className="flex items-center justify-between gap-2 w-full text-left px-2.5 py-2 rounded-lg border border-ink/9 bg-canvas text-ink text-xs cursor-pointer transition-[background-color,border-color] duration-150 hover:bg-linen hover:border-ink/16"
                  >
                    <span className="min-w-0">{item.label}</span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-ribbon shrink-0">
                      <Copy className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Copy</span>
                    </span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* AGENTS TAB */}
        {activeTab === "agents" && (
          <div
            id="panel-agents"
            role="tabpanel"
            aria-labelledby="tab-agents"
            className="flex flex-col gap-2.5"
          >
            <div className={CARD_CLASS}>
              <h2 className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-ink">
                Connected AI Assistants
              </h2>
              <p className="m-0 mt-0.5 text-xs text-ink-secondary">
                Every assistant pairs with a scoped, revocable token. Revoking cuts access
                immediately.
              </p>
            </div>

            {state && state.connectedAgents.length > 0 ? (
              <ul className="list-none m-0 p-0 flex flex-col gap-[7px]">
                {state.connectedAgents.map((agent) => (
                  <li
                    key={agent.agentId}
                    className="flex items-center justify-between gap-2 px-[11px] py-2.5 rounded-[10px] bg-surface shadow-[var(--shadow-card)]"
                  >
                    <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                      <span className="text-[12.5px] font-semibold text-ink truncate">
                        {agent.agentName}
                      </span>
                      <div className="text-[11px] text-ink-subtle flex items-center flex-wrap gap-1.5">
                        <span>Connected {formatTimestamp(agent.createdAt)}</span>
                        <span>·</span>
                        <span>Last used: {formatRelativeTime(agent.lastUsedAt)}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`${BTN_DANGER_GHOST} ${BTN_SM}`}
                      disabled={busyAction !== null}
                      aria-label={`Revoke ${agent.agentName}`}
                      onClick={() =>
                        void runAction(
                          `revoke:${agent.agentId}`,
                          { type: "revoke_agent", agentId: agent.agentId },
                          () => showToast(`Revoked ${agent.agentName}`),
                        )
                      }
                    >
                      <Unplug className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span>Revoke</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center px-3.5 py-5 bg-surface rounded-xl shadow-[var(--shadow-card)] flex flex-col items-center gap-[5px]">
                <h3 className="m-0 text-[13px] font-semibold text-ink">
                  No assistants connected yet
                </h3>
                <p className="m-0 text-xs text-ink-secondary max-w-[280px]">
                  Copy your 6-digit pairing code from Overview to link Claude or any MCP-compatible
                  assistant.
                </p>
              </div>
            )}
          </div>
        )}

        {/* PRIVACY TAB */}
        {activeTab === "privacy" && (
          <div
            id="panel-privacy"
            role="tabpanel"
            aria-labelledby="tab-privacy"
            className="flex flex-col gap-2.5"
          >
            <div className={CARD_CLASS}>
              <div className="flex items-center justify-between gap-2 mb-1">
                <h2 className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-ink">
                  Private Folders
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ribbon/10 text-ribbon tabular-nums">
                  {state?.stats.privateFolders ?? 0} locked
                </span>
              </div>
              <p className="m-0 text-xs text-ink-secondary">
                Locked folders and all nested subfolders are completely invisible to AI agents—never
                listed, searched, modified, or exported.
              </p>
            </div>

            {state && state.folders.length > 0 ? (
              <ul className="list-none m-0 p-0 flex flex-col gap-[7px]">
                {state.folders.map((folder) => {
                  const locked = folder.isPrivate || folder.inheritedPrivate;
                  const indentPx = Math.min(folder.depth, 4) * 14;
                  return (
                    <li
                      key={folder.id}
                      className={`flex items-center justify-between gap-2 px-[11px] py-2.5 rounded-[10px] ${
                        locked
                          ? "bg-[#fdf9f7] shadow-[0_1px_2px_rgba(217,78,40,0.06),0_0_0_1px_rgba(217,78,40,0.28)]"
                          : "bg-surface shadow-[var(--shadow-card)]"
                      }`}
                    >
                      <div
                        className="flex flex-col gap-0.5 min-w-0 flex-1"
                        style={{ paddingLeft: `${indentPx}px` }}
                      >
                        <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink min-w-0">
                          {locked ? (
                            <FolderLock
                              className="w-3.5 h-3.5 shrink-0 text-ribbon"
                              aria-hidden="true"
                            />
                          ) : (
                            <Folder
                              className="w-3.5 h-3.5 shrink-0 text-ink-subtle"
                              aria-hidden="true"
                            />
                          )}
                          <span className="truncate">{folder.title}</span>
                        </span>
                        <div className="text-[11px] text-ink-subtle flex items-center flex-wrap gap-1.5">
                          <span className="tabular-nums">
                            {folder.bookmarkCount} bookmark{folder.bookmarkCount === 1 ? "" : "s"}
                          </span>
                          {folder.inheritedPrivate && (
                            <>
                              <span>·</span>
                              <span>Hidden by parent</span>
                            </>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-pressed={locked}
                        aria-label={
                          folder.inheritedPrivate
                            ? `${folder.title} is hidden by a private parent folder`
                            : `${folder.isPrivate ? "Unlock" : "Lock"} ${folder.title}`
                        }
                        disabled={folder.inheritedPrivate || busyAction === `priv:${folder.id}`}
                        onClick={() =>
                          void runAction(
                            `priv:${folder.id}`,
                            { type: "toggle_private_folder", folderId: folder.id },
                            () =>
                              showToast(
                                folder.isPrivate
                                  ? `"${folder.title}" is now visible to agents`
                                  : `"${folder.title}" hidden from agents`,
                              ),
                          )
                        }
                        className={`inline-flex items-center gap-1.5 min-h-[28px] px-[9px] py-1 rounded-full border text-[11px] font-semibold shrink-0 transition-[background-color,color,border-color] duration-150 disabled:opacity-65 disabled:cursor-default ${
                          locked
                            ? "bg-ribbon border-ribbon text-white cursor-pointer"
                            : "bg-canvas border-ink/16 text-ink-secondary hover:not-disabled:bg-linen hover:not-disabled:text-ink cursor-pointer"
                        }`}
                      >
                        {locked ? (
                          <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        ) : (
                          <Unlock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {folder.inheritedPrivate
                            ? "Inherited"
                            : folder.isPrivate
                              ? "Private"
                              : "Visible"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="text-center px-3.5 py-5 bg-surface rounded-xl shadow-[var(--shadow-card)] flex flex-col items-center gap-[5px]">
                <h3 className="m-0 text-[13px] font-semibold text-ink">
                  No bookmark folders found
                </h3>
                <p className="m-0 text-xs text-ink-secondary max-w-[280px]">
                  Your Chrome bookmark folders will appear here automatically.
                </p>
              </div>
            )}
          </div>
        )}

        {/* ACTIVITY TAB */}
        {activeTab === "activity" && (
          <div
            id="panel-activity"
            role="tabpanel"
            aria-labelledby="tab-activity"
            className="flex flex-col gap-2.5"
          >
            {state?.undoAvailable && state.lastBatch && (
              <div className={CARD_CLASS}>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <h2 className="m-0 text-[13px] font-semibold tracking-[-0.01em] text-ink">
                    Snapshot Available
                  </h2>
                  <button
                    type="button"
                    className={`${BTN_VERMILION} ${BTN_SM}`}
                    disabled={busyAction !== null}
                    onClick={() =>
                      void runAction("undo_act", { type: "undo_last_batch" }, (res) => {
                        const restored = res.data?.undoResult?.restored_items ?? 0;
                        showToast(`Undid last batch (${restored} restored)`);
                      })
                    }
                  >
                    <Undo2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Undo Last Batch</span>
                  </button>
                </div>
                <p className="m-0 text-xs text-ink-secondary">
                  <strong className="text-ink">{state.lastBatch.plan_title}</strong> (
                  {state.lastBatch.applied_operations} ops applied{" "}
                  {formatTimestamp(state.lastBatch.applied_at)})
                </p>
              </div>
            )}

            {state && state.auditLog.length > 0 ? (
              <ul
                className="list-none m-0 p-0 flex flex-col gap-[7px]"
                aria-label="Local activity log"
              >
                {state.auditLog.slice(0, 60).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-1 px-[11px] py-[9px] rounded-[10px] bg-surface shadow-[var(--shadow-card)]"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-[5px] min-w-0">
                        <span className="font-mono text-[10.5px] font-semibold px-1.5 py-[1.5px] rounded bg-linen text-ink truncate">
                          {entry.tool}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-[0.04em] px-1.5 py-[1.5px] rounded-full shrink-0 ${auditStatusClasses(entry.status)}`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <p className="m-0 text-xs text-ink break-words">{entry.summary}</p>
                    <div className="flex items-center justify-between text-[11px] text-ink-subtle">
                      <span>{entry.agentName}</span>
                      <span className="tabular-nums">{formatTimestamp(entry.timestamp)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-center px-3.5 py-5 bg-surface rounded-xl shadow-[var(--shadow-card)] flex flex-col items-center gap-[5px]">
                <h3 className="m-0 text-[13px] font-semibold text-ink">No activity recorded yet</h3>
                <p className="m-0 text-xs text-ink-secondary max-w-[280px]">
                  Every read, proposal, blocked rule, and applied plan is logged locally here.
                </p>
              </div>
            )}

            <section className={CARD_CLASS}>
              <details className="disclosure group">
                <summary className="list-none flex items-center gap-1.5 min-h-[26px] text-xs font-semibold text-ink-secondary hover:text-ink cursor-pointer select-none rounded-md">
                  <ChevronRight
                    className="w-3.5 h-3.5 shrink-0 transition-transform duration-150 group-open:rotate-90"
                    aria-hidden="true"
                  />
                  <span>Advanced Settings (Relay Server)</span>
                </summary>
                <div className="pt-[9px] flex flex-col gap-2">
                  <form
                    className="flex flex-col gap-[5px]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSaveRelayUrl(relayInput);
                    }}
                  >
                    <label htmlFor={relayInputId} className="text-[11.5px] font-semibold text-ink">
                      Relay Base URL
                    </label>
                    <span id={relayHintId} className="text-[11px] text-ink-subtle break-words">
                      Default: {AGENTMARKS_PUBLIC_BASE_URL} (use http://127.0.0.1:8787/agentmarks
                      for local dev)
                    </span>
                    <input
                      id={relayInputId}
                      type="url"
                      className="w-full min-h-[32px] px-[9px] py-1.5 rounded-md border border-ink/16 bg-canvas text-ink font-mono text-[11.5px] focus:bg-surface focus:border-ink"
                      aria-describedby={relayHintId}
                      value={relayInput}
                      onChange={(e) => setRelayInput(e.target.value)}
                      required
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="submit"
                        className={`${BTN_PRIMARY} ${BTN_SM}`}
                        disabled={busyAction === "set_relay"}
                      >
                        Save &amp; Reconnect
                      </button>
                      <button
                        type="button"
                        className={`${BTN_DEFAULT} ${BTN_SM}`}
                        disabled={busyAction === "set_relay"}
                        onClick={() => {
                          setRelayInput(AGENTMARKS_PUBLIC_BASE_URL);
                          void handleSaveRelayUrl(AGENTMARKS_PUBLIC_BASE_URL);
                        }}
                      >
                        Reset Default
                      </button>
                    </div>
                  </form>

                  {state?.deviceId && (
                    <div className="text-[11px] text-ink-subtle font-mono tabular-nums break-all">
                      Device ID: {state.deviceId}
                    </div>
                  )}
                </div>
              </details>
            </section>
          </div>
        )}
      </main>

      <div aria-live="polite" aria-atomic="true">
        {toast && (
          <div
            className={`fixed left-3 right-3 bottom-3 px-3 py-[9px] rounded-[9px] text-white text-xs font-medium shadow-[0_6px_18px_rgba(23,22,20,0.22)] flex items-center justify-between gap-2 z-20 ${
              toast.isError ? "bg-crimson" : "bg-ink"
            }`}
            role="status"
          >
            <span>{toast.message}</span>
          </div>
        )}
      </div>
    </div>
  );
}

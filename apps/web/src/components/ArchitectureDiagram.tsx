import { ArrowLeftRight } from "lucide-react";
import type React from "react";

export const ArchitectureDiagram: React.FC = () => (
  <div
    className="mt-9 grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr] gap-4 items-stretch"
    role="region"
    aria-label="AgentMarks pass-through architecture"
  >
    <div className="min-w-0 bg-surface border border-ink/9 rounded-2xl px-5 py-[22px] flex flex-col gap-2">
      <span className="font-mono tabular-nums text-[11px] text-ribbon font-semibold">
        01 · AI AGENT
      </span>
      <div className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
        Claude (Remote MCP)
      </div>
      <p className="m-0 text-[13.5px] text-ink-secondary leading-[1.55]">
        Calls standard MCP tools over HTTPS using a scoped OAuth 2.1 + PKCE token.
      </p>
    </div>

    <div
      className="flex items-center justify-center text-ribbon py-1 lg:py-0 lg:px-1"
      aria-hidden="true"
    >
      <ArrowLeftRight className="w-5 h-5 rotate-90 lg:rotate-0" />
    </div>

    <div className="min-w-0 bg-linen border border-dashed border-ink/16 rounded-2xl px-5 py-[22px] flex flex-col gap-2">
      <span className="font-mono tabular-nums text-[11px] text-ink-subtle font-semibold">
        02 · ZERO-STORAGE BRIDGE
      </span>
      <div className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
        Cloudflare Edge Relay
      </div>
      <p className="m-0 text-[13.5px] text-ink-secondary leading-[1.55]">
        Pass-through message bridge only. Never stores your bookmark titles, URLs, or folders on
        disk, KV, or databases.
      </p>
    </div>

    <div
      className="flex items-center justify-center text-ribbon py-1 lg:py-0 lg:px-1"
      aria-hidden="true"
    >
      <ArrowLeftRight className="w-5 h-5 rotate-90 lg:rotate-0" />
    </div>

    <div className="min-w-0 bg-surface border border-ink/9 rounded-2xl px-5 py-[22px] flex flex-col gap-2">
      <span className="font-mono tabular-nums text-[11px] text-sage font-semibold">
        03 · YOUR COMPUTER
      </span>
      <div className="text-[17px] font-semibold tracking-[-0.015em] text-ink">Chrome Extension</div>
      <p className="m-0 text-[13.5px] text-ink-secondary leading-[1.55]">
        Executes Chrome Bookmarks APIs locally, hides private folders before anything leaves Chrome,
        and keeps snapshots for 1-click undo.
      </p>
    </div>
  </div>
);

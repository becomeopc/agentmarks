import { AlertCircle, Check } from "lucide-react";
import type React from "react";

const CARD_SHELL =
  "mt-auto bg-surface border border-ink/9 rounded-[13px] p-3.5 min-h-[136px] flex flex-col justify-center gap-2.5 overflow-hidden";

export const StepOneIllustration: React.FC = () => (
  <div className={CARD_SHELL} aria-hidden="true">
    <div className="flex items-center justify-between text-[11px] text-ink-subtle">
      <span className="inline-flex items-center gap-1.5 font-semibold text-sage">
        <span className="w-1.5 h-1.5 rounded-full bg-sage" />
        Connected
      </span>
      <span className="font-mono tabular-nums">4:52 left</span>
    </div>
    <div className="flex items-center justify-center gap-1 sm:gap-[5px]">
      {["4", "8", "2", "·", "9", "1", "7"].map((ch, idx) =>
        ch === "·" ? (
          <span key={idx} className="font-mono text-ribbon font-semibold text-base">
            ·
          </span>
        ) : (
          <span
            key={idx}
            className="font-mono tabular-nums w-7 h-[34px] rounded-[7px] bg-canvas border border-ink/16 inline-flex items-center justify-center text-[15px] font-semibold text-ink"
          >
            {ch}
          </span>
        ),
      )}
    </div>
    <div className="h-1 rounded-full bg-linen overflow-hidden">
      <div className="w-[84%] h-full bg-ribbon rounded-full" />
    </div>
  </div>
);

export const StepTwoIllustration: React.FC = () => (
  <div className={CARD_SHELL} aria-hidden="true">
    <div className="font-mono text-[11px] text-ink-secondary bg-canvas border border-ink/9 rounded-lg px-2.5 py-1.5 truncate">
      https://becomeopc.com/agentmarks/mcp
    </div>
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <span className="text-xs text-ink-secondary inline-flex items-center gap-1.5">
        <Check className="w-3.5 h-3.5 text-sage shrink-0" strokeWidth={2.5} />
        <span>OAuth 2.1 · PKCE</span>
      </span>
      <span className="px-3 py-[5px] rounded-lg bg-ink text-white text-xs font-semibold">
        Allow
      </span>
    </div>
  </div>
);

export const StepThreeIllustration: React.FC = () => (
  <div className={CARD_SHELL} aria-hidden="true">
    <div className="text-[12.5px] leading-[1.45] bg-linen rounded-[11px_11px_3px_11px] px-2.5 py-2 text-ink">
      “Group my unsorted links into folders and find duplicates.”
    </div>
    <div className="flex gap-1.5 flex-wrap">
      <span className="font-mono text-[10.5px] px-2 py-[3px] rounded-md bg-sage/10 text-sage font-semibold inline-flex items-center gap-1">
        <Check className="w-3 h-3 shrink-0" strokeWidth={2.5} />
        find_duplicates
      </span>
      <span className="font-mono text-[10.5px] px-2 py-[3px] rounded-md bg-amber/11 text-amber font-semibold inline-flex items-center gap-1">
        <AlertCircle className="w-3 h-3 shrink-0" strokeWidth={2.2} />
        propose_plan
      </span>
    </div>
  </div>
);

import { Check, Lock, Undo2 } from "lucide-react";
import type React from "react";
import { useState } from "react";

const CHAOTIC_CHIPS = [
  { label: "Untitled", dup: false },
  { label: "New Folder (4)", dup: false },
  { label: "Stripe Docs (copy)", dup: true },
  { label: "ref_final_v2", dup: false },
  { label: "Figma - Copy (3)", dup: false },
  { label: "+337 unsorted", dup: true },
];

const TIDY_FOLDERS = [
  { name: "Workspace", count: 86, colorClass: "bg-ink" },
  { name: "AI & Tools", count: 94, colorClass: "bg-ribbon" },
  { name: "Design", count: 78, colorClass: "bg-amber" },
  { name: "Reading", count: 66, colorClass: "bg-sage" },
];

const PLAN_DIFFS = [
  {
    kind: "create",
    badge: "+ Folder",
    title: "AI & Tools",
    detail: "New folder in Bookmarks Bar",
  },
  {
    kind: "move",
    badge: "Move",
    title: "Figma Design Tokens",
    detail: "Unsorted → Design",
  },
  {
    kind: "move",
    badge: "Move",
    title: "Linear Q3 Roadmap",
    detail: "New Folder (4) → Workspace",
  },
  {
    kind: "rename",
    badge: "Rename",
    title: "ref_final_v2",
    detail: "→ Design System Notes",
  },
  {
    kind: "delete",
    badge: "Delete",
    title: "Stripe API Docs (copy)",
    detail: "Duplicate URL removed",
  },
] as const;

export const InteractiveSafetySim: React.FC = () => {
  const [applied, setApplied] = useState(false);

  return (
    <section
      className="min-w-0 bg-surface border border-ink/9 rounded-[18px] shadow-[var(--shadow-soft)] overflow-hidden"
      aria-label="Interactive AgentMarks Side Panel simulation"
    >
      {/* Chrome Top Bar */}
      <div className="bg-linen border-b border-ink/9 px-4 py-3 flex items-center justify-between gap-2.5 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div className="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <span className="w-[9px] h-[9px] rounded-full bg-linen-deep" />
            <span className="w-[9px] h-[9px] rounded-full bg-linen-deep" />
            <span className="w-[9px] h-[9px] rounded-full bg-linen-deep" />
          </div>
          <span className="font-mono text-xs text-ink-secondary truncate">
            Chrome Bookmarks Bar
          </span>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
            applied ? "bg-sage/10 text-sage" : "bg-amber/11 text-amber"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${applied ? "bg-sage" : "bg-amber"}`}
            aria-hidden="true"
          />
          {applied ? "Applied · Snapshot Ready" : "Awaiting Approval"}
        </span>
      </div>

      {/* Live Bookmark Bar Preview */}
      <div
        className="px-3.5 py-2.5 bg-surface border-b border-ink/9 flex flex-wrap gap-[7px] items-center min-h-[48px]"
        aria-live="polite"
      >
        {applied
          ? TIDY_FOLDERS.map((folder) => (
              <span
                key={folder.name}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-xs border border-ink/16 bg-canvas text-ink font-medium"
              >
                <span
                  aria-hidden="true"
                  className={`w-2 h-[7px] rounded-[2px] shrink-0 ${folder.colorClass}`}
                />
                <span>{folder.name}</span>
                <span className="font-mono tabular-nums text-[11px] text-ink-subtle">
                  {folder.count}
                </span>
              </span>
            ))
          : CHAOTIC_CHIPS.map((chip) => (
              <span
                key={chip.label}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[7px] text-xs border ${
                  chip.dup
                    ? "border-crimson/22 bg-crimson/9 text-crimson"
                    : "border-ink/9 bg-canvas text-ink-secondary"
                }`}
              >
                {chip.label}
              </span>
            ))}
      </div>

      {/* AgentMarks Side Panel Preview */}
      <div className="p-4 sm:p-[18px] bg-canvas flex flex-col gap-3.5">
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <div className="min-w-0">
            <div className="text-[15px] font-semibold tracking-[-0.015em] text-ink">
              {applied ? "Plan applied — 4 folders tidy" : "Organize 342 bookmarks"}
            </div>
            <div className="text-[12.5px] text-ink-secondary mt-0.5">
              {applied
                ? "Pre-apply snapshot stored locally in Chrome. Revert anytime in one click."
                : "4 folders · 324 moved · 18 duplicates removed"}
            </div>
          </div>
          <span className="font-mono text-[11.5px] text-ink-subtle">
            {applied ? "undo_last_batch" : "propose_plan"}
          </span>
        </div>

        {!applied ? (
          <div className="flex flex-col gap-[7px]">
            {PLAN_DIFFS.map((row) => {
              const isDelete = row.kind === "delete";
              const isCreate = row.kind === "create";
              return (
                <div
                  key={row.title}
                  className={`flex items-center justify-between gap-3 px-3 py-[9px] rounded-[10px] border text-[13px] ${
                    isDelete
                      ? "bg-crimson/9 border-crimson/20"
                      : isCreate
                        ? "bg-sage/10 border-sage/20"
                        : "bg-surface border-ink/9"
                  }`}
                >
                  <div className="min-w-0">
                    <div
                      className={`font-semibold break-words ${
                        isDelete ? "text-crimson line-through" : "text-ink"
                      }`}
                    >
                      {row.title}
                    </div>
                    <div
                      className={`text-[11.5px] break-words ${
                        isDelete ? "text-crimson" : "text-ink-secondary"
                      }`}
                    >
                      {row.detail}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] font-semibold px-2 py-[3px] rounded-md shrink-0 ${
                      isDelete
                        ? "bg-crimson/12 text-crimson"
                        : isCreate
                          ? "bg-sage/12 text-sage"
                          : "bg-linen text-ink-secondary"
                    }`}
                  >
                    {row.badge}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="bg-surface border border-sage/24 rounded-xl px-4 py-3.5 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                aria-hidden="true"
                className="w-[26px] h-[26px] rounded-full bg-sage/10 text-sage inline-flex items-center justify-center shrink-0"
              >
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
              </span>
              <div className="min-w-0">
                <div className="text-[13.5px] font-semibold text-ink">
                  Applied · 1-click Undo ready
                </div>
                <div className="text-xs text-ink-secondary">
                  18 duplicate URLs removed · 0 private items touched
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Private Folder Guarantee Row */}
        <div className="flex items-center justify-between gap-2.5 flex-wrap px-3 py-[9px] rounded-[10px] bg-linen border border-ink/9 text-[12.5px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <Lock className="w-3.5 h-3.5 text-ribbon shrink-0" aria-hidden="true" />
            <span>Personal Banking</span>
          </span>
          <span className="text-sage font-semibold text-xs">Hidden from Claude</span>
        </div>

        {/* Interactive Action Buttons */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {!applied ? (
            <button
              type="button"
              onClick={() => setApplied(true)}
              className="inline-flex items-center justify-center gap-2 px-[18px] py-[11px] rounded-[10px] text-[14.5px] font-medium tracking-[-0.01em] bg-ink text-white shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26] active:scale-[0.98] transition-[transform,background-color] duration-150 cursor-pointer whitespace-nowrap"
            >
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Approve &amp; Apply</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setApplied(false)}
              className="inline-flex items-center justify-center gap-2 px-[18px] py-[11px] rounded-[10px] text-[14.5px] font-medium tracking-[-0.01em] bg-surface text-ink border border-ink/16 hover:border-ink/30 hover:bg-[#fcfbf9] active:scale-[0.98] transition-[transform,background-color,border-color] duration-150 cursor-pointer whitespace-nowrap"
            >
              <Undo2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Undo Last Batch</span>
            </button>
          )}
          <span className="text-[12.5px] text-ink-subtle">
            {applied
              ? "Click Undo to snap your bookmarks right back."
              : "Try clicking Approve & Apply to test the live transition."}
          </span>
        </div>
      </div>
    </section>
  );
};

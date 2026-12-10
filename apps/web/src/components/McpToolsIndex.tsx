import { MCP_TOOLS, type McpToolName } from "@agentmarks/protocol";
import type React from "react";

type ToolTier = "Read" | "Single Write" | "Guarded Batch";

const TIER_MAP: Record<McpToolName, { tier: ToolTier; gate: string }> = {
  bookmarks_status: { tier: "Read", gate: "Instant · Read-only" },
  list_folders: { tier: "Read", gate: "Instant · Private folders hidden" },
  list_bookmarks: { tier: "Read", gate: "Instant · Private folders hidden" },
  search_bookmarks: { tier: "Read", gate: "Instant · Private folders hidden" },
  find_duplicates: { tier: "Read", gate: "Instant · Read-only analysis" },
  export_html: { tier: "Read", gate: "Instant · Visible bookmarks backup" },
  create_bookmark: { tier: "Single Write", gate: "Logged in local audit trail" },
  create_folder: { tier: "Single Write", gate: "Logged in local audit trail" },
  update_bookmark: { tier: "Single Write", gate: "Logged in local audit trail" },
  move_bookmarks: {
    tier: "Single Write",
    gate: "1 item only · >1 blocked to propose_plan",
  },
  propose_plan: {
    tier: "Guarded Batch",
    gate: "Opens Side Panel diff preview",
  },
  apply_plan: {
    tier: "Guarded Batch",
    gate: "Requires Chrome approval + auto snapshot",
  },
  undo_last_batch: {
    tier: "Guarded Batch",
    gate: "Restores pre-apply snapshot in Chrome",
  },
};

const TIER_ORDER: ToolTier[] = ["Read", "Single Write", "Guarded Batch"];

const TIER_BADGE_CLASSES: Record<ToolTier, string> = {
  Read: "bg-linen text-ink-secondary",
  "Single Write": "bg-sage/10 text-sage",
  "Guarded Batch": "bg-amber/11 text-amber",
};

export const McpToolsIndex: React.FC = () => {
  const sortedTools = [...MCP_TOOLS].sort(
    (a, b) => TIER_ORDER.indexOf(TIER_MAP[a.name].tier) - TIER_ORDER.indexOf(TIER_MAP[b.name].tier),
  );

  return (
    <div className="mt-8 border border-ink/9 rounded-2xl bg-surface overflow-x-auto max-w-full">
      <table className="w-full border-collapse text-left text-sm">
        <caption className="sr-only">
          Complete index of all 13 AgentMarks MCP tools grouped by safety tier
        </caption>
        <thead>
          <tr className="border-b border-ink/9 bg-canvas">
            <th
              scope="col"
              className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
            >
              Tool
            </th>
            <th
              scope="col"
              className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
            >
              Tier
            </th>
            <th
              scope="col"
              className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
            >
              Safety Behavior
            </th>
            <th
              scope="col"
              className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
            >
              What it does
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/9">
          {sortedTools.map((tool) => {
            const meta = TIER_MAP[tool.name];
            return (
              <tr key={tool.name}>
                <td className="px-4 sm:px-[18px] py-3.5 align-top">
                  <code className="font-mono text-[13px] font-semibold text-ink whitespace-nowrap">
                    {tool.name}
                  </code>
                </td>
                <td className="px-4 sm:px-[18px] py-3.5 align-top">
                  <span
                    className={`inline-block font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full whitespace-nowrap ${TIER_BADGE_CLASSES[meta.tier]}`}
                  >
                    {meta.tier}
                  </span>
                </td>
                <td className="px-4 sm:px-[18px] py-3.5 align-top text-ink-secondary whitespace-nowrap">
                  {meta.gate}
                </td>
                <td className="px-4 sm:px-[18px] py-3.5 align-top text-ink-secondary min-w-[240px] max-w-[460px]">
                  {tool.description}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

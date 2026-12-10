import type React from "react";
import { COLORS, FONTS, SHADOWS } from "../styles/tokens";

interface ClaudeChatSplitProps {
  toolStep: number; // 0..3 (1: list_folders, 2: find_duplicates, 3: propose_plan)
  compact?: boolean;
}

const TOOL_PILLS = [
  {
    name: "list_folders",
    result: "4 folders · 342 bookmarks",
    status: "done" as const,
  },
  {
    name: "find_duplicates",
    result: "18 duplicate URLs found",
    status: "done" as const,
  },
  {
    name: "propose_plan",
    result: "Diff preview sent to Chrome",
    status: "pending" as const,
  },
];

export const ClaudeChatSplit: React.FC<ClaudeChatSplitProps> = ({ toolStep, compact = false }) => {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: COLORS.surface,
        borderRadius: 18,
        boxShadow: SHADOWS.card,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: FONTS.sans,
        color: COLORS.ink,
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: compact ? "14px 20px" : "16px 22px",
          borderBottom: `1px solid ${COLORS.border}`,
          backgroundColor: COLORS.canvas,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: 26,
              height: 26,
              borderRadius: 7,
              backgroundColor: "#F3E5D8",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 2V22M2 12H22M4.93 4.93L19.07 19.07M19.07 4.93L4.93 19.07"
                stroke="#C46233"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </svg>
          </div>
          <span style={{ fontSize: 15, fontWeight: 600 }}>Claude</span>
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "4px 10px",
            borderRadius: 999,
            backgroundColor: COLORS.sageWash,
            color: COLORS.sage,
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: "50%",
              backgroundColor: COLORS.sage,
            }}
          />
          AgentMarks MCP
        </div>
      </div>

      {/* Messages */}
      <div
        style={{
          flex: 1,
          padding: compact ? "18px 20px" : "24px 24px",
          display: "flex",
          flexDirection: "column",
          gap: compact ? 14 : 20,
        }}
      >
        {/* User message */}
        <div
          style={{
            alignSelf: "flex-end",
            maxWidth: "88%",
            backgroundColor: COLORS.linen,
            border: `1px solid ${COLORS.border}`,
            borderRadius: "16px 16px 4px 16px",
            padding: compact ? "13px 16px" : "15px 18px",
            fontSize: compact ? 15.5 : 16.5,
            lineHeight: 1.45,
            fontWeight: 500,
          }}
        >
          “Clean up my bookmarks — group by Work, Design, AI, and remove duplicates.”
        </div>

        {/* Tool pills */}
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          {TOOL_PILLS.map((tool, index) => {
            const visible = toolStep > index;
            const completed = toolStep > index + 1 || (index === 2 && toolStep >= 3);
            if (!visible) return null;

            const isPending = tool.status === "pending";

            return (
              <div
                key={tool.name}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: compact ? "10px 14px" : "11px 15px",
                  borderRadius: 11,
                  backgroundColor: isPending ? COLORS.amberWash : COLORS.canvas,
                  border: `1px solid ${isPending ? "rgba(184, 107, 17, 0.24)" : COLORS.border}`,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: "50%",
                      backgroundColor: isPending ? "rgba(184, 107, 17, 0.16)" : COLORS.sageWash,
                      color: isPending ? COLORS.amber : COLORS.sage,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 11,
                      fontWeight: 700,
                    }}
                  >
                    {isPending ? "!" : completed ? "✓" : "…"}
                  </span>
                  <span
                    style={{
                      fontFamily: FONTS.mono,
                      fontSize: compact ? 13 : 13.5,
                      fontWeight: 600,
                      color: COLORS.ink,
                    }}
                  >
                    {tool.name}
                  </span>
                </div>
                <span
                  style={{
                    fontSize: compact ? 12.5 : 13,
                    color: isPending ? COLORS.amber : COLORS.inkSecondary,
                    fontWeight: isPending ? 600 : 400,
                  }}
                >
                  {tool.result}
                </span>
              </div>
            );
          })}
        </div>

        {/* Assistant response once propose_plan fired */}
        {toolStep >= 3 && !compact && (
          <div
            style={{
              fontSize: 15.5,
              lineHeight: 1.55,
              color: COLORS.inkSecondary,
              paddingTop: 4,
            }}
          >
            I’ve staged a cleanup plan for your 342 bookmarks. Review the diff in your Chrome Side
            Panel and click <strong style={{ color: COLORS.ink }}>Approve &amp; Apply</strong>{" "}
            whenever you’re ready.
          </div>
        )}
      </div>
    </div>
  );
};

import type React from "react";
import { COLORS, FONTS } from "../styles/tokens";
import { BrandMark } from "./BrandMark";

export type SidePanelMode = "pair" | "plan" | "applied";

interface SidePanelUIProps {
  mode: SidePanelMode;
  expiryFraction?: number; // 0..1 remaining
  expiryText?: string;
  diffRevealProgress?: number; // 0..1 for staggered diff rows
  approvePressed?: number; // 0..1 tactile button depression
  compact?: boolean;
  showShadowCard?: boolean;
}

const DIFF_ROWS = [
  {
    kind: "create" as const,
    badge: "+ Folder",
    title: "AI & Tools",
    detail: "New folder in Bookmarks Bar",
  },
  {
    kind: "move" as const,
    badge: "Move",
    title: "Figma Design Tokens",
    detail: "Unsorted → Design",
  },
  {
    kind: "move" as const,
    badge: "Move",
    title: "Linear Q3 Roadmap",
    detail: "New Folder (4) → Workspace",
  },
  {
    kind: "rename" as const,
    badge: "Rename",
    title: "ref_final_v2",
    detail: "→ Design System Notes",
  },
  {
    kind: "delete" as const,
    badge: "Delete",
    title: "Stripe API Docs (copy)",
    detail: "Duplicate URL removed",
  },
];

export const SidePanelUI: React.FC<SidePanelUIProps> = ({
  mode,
  expiryFraction = 0.86,
  expiryText = "4:48",
  diffRevealProgress = 1,
  approvePressed = 0,
  compact = false,
  showShadowCard = false,
}) => {
  const pad = compact ? 22 : 20;

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        backgroundColor: COLORS.canvas,
        display: "flex",
        flexDirection: "column",
        fontFamily: FONTS.sans,
        color: COLORS.ink,
        boxSizing: "border-box",
        borderRadius: showShadowCard ? 18 : 0,
        overflow: "hidden",
        border: showShadowCard ? `1px solid ${COLORS.border}` : "none",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: `${compact ? 18 : 16}px ${pad}px`,
          backgroundColor: COLORS.surface,
          borderBottom: `1px solid ${COLORS.border}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <BrandMark size={compact ? 30 : 26} />
          <div>
            <div
              style={{
                fontSize: compact ? 18 : 16,
                fontWeight: 600,
                letterSpacing: "-0.02em",
                lineHeight: 1.1,
              }}
            >
              AgentMarks
            </div>
            <div
              style={{
                fontSize: compact ? 12 : 11,
                color: COLORS.inkSubtle,
                marginTop: 2,
              }}
            >
              Chrome Side Panel
            </div>
          </div>
        </div>

        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 7,
            padding: "5px 11px",
            borderRadius: 999,
            backgroundColor: COLORS.sageWash,
            color: COLORS.sage,
            fontSize: compact ? 13 : 12,
            fontWeight: 600,
          }}
        >
          <span
            style={{
              width: 7,
              height: 7,
              borderRadius: "50%",
              backgroundColor: COLORS.sage,
            }}
          />
          Connected
        </div>
      </div>

      {/* Body */}
      <div
        style={{
          flex: 1,
          padding: pad,
          display: "flex",
          flexDirection: "column",
          gap: compact ? 18 : 15,
          overflow: "hidden",
        }}
      >
        {mode === "pair" && (
          <>
            <div
              style={{
                backgroundColor: COLORS.surface,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 14,
                padding: compact ? "22px 20px" : "18px 18px",
                display: "flex",
                flexDirection: "column",
                gap: 14,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: COLORS.inkSecondary,
                  }}
                >
                  Pairing Code
                </span>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 12,
                    color: COLORS.inkSubtle,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  Expires in {expiryText}
                </span>
              </div>

              {/* 6-digit tabular code */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: compact ? 10 : 8,
                  padding: "10px 0 6px",
                }}
              >
                {["4", "8", "2", "·", "9", "1", "7"].map((char, idx) =>
                  char === "·" ? (
                    <span
                      key={idx}
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: compact ? 30 : 26,
                        fontWeight: 600,
                        color: COLORS.ribbon,
                        padding: "0 2px",
                      }}
                    >
                      ·
                    </span>
                  ) : (
                    <div
                      key={idx}
                      style={{
                        width: compact ? 52 : 44,
                        height: compact ? 64 : 54,
                        borderRadius: 10,
                        backgroundColor: COLORS.canvas,
                        border: `1px solid ${COLORS.borderStrong}`,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontFamily: FONTS.mono,
                        fontSize: compact ? 30 : 25,
                        fontWeight: 600,
                        color: COLORS.ink,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {char}
                    </div>
                  ),
                )}
              </div>

              {/* Expiry Progress Bar */}
              <div
                style={{
                  width: "100%",
                  height: 5,
                  borderRadius: 999,
                  backgroundColor: COLORS.linen,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: `${Math.max(5, Math.min(100, expiryFraction * 100))}%`,
                    height: "100%",
                    borderRadius: 999,
                    backgroundColor: COLORS.ribbon,
                  }}
                />
              </div>

              <div
                style={{
                  fontSize: compact ? 14 : 12.5,
                  lineHeight: 1.5,
                  color: COLORS.inkSecondary,
                }}
              >
                Add{" "}
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: compact ? 12.5 : 11.5,
                    color: COLORS.ink,
                    backgroundColor: COLORS.linen,
                    padding: "2px 6px",
                    borderRadius: 5,
                  }}
                >
                  becomeopc.com/agentmarks/mcp
                </span>{" "}
                in Claude and enter this code once.
              </div>
            </div>

            {/* Library stats */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 10,
              }}
            >
              <div
                style={{
                  backgroundColor: COLORS.surface,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 12,
                  padding: "13px 14px",
                }}
              >
                <div style={{ fontSize: 11, color: COLORS.inkSubtle }}>Visible Bookmarks</div>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 22,
                    fontWeight: 600,
                    marginTop: 3,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  342
                </div>
              </div>
              <div
                style={{
                  backgroundColor: COLORS.surface,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 12,
                  padding: "13px 14px",
                }}
              >
                <div style={{ fontSize: 11, color: COLORS.inkSubtle }}>Private Folders</div>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 22,
                    fontWeight: 600,
                    marginTop: 3,
                    color: COLORS.sage,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  1
                </div>
              </div>
            </div>

            {/* Private folder badge */}
            <div
              style={{
                backgroundColor: COLORS.linen,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 12,
                padding: "12px 14px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <span style={{ fontSize: 14 }}>🔒</span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>Personal Banking</div>
                  <div style={{ fontSize: 11.5, color: COLORS.inkSecondary }}>
                    Hidden from Claude · Never leaves Chrome
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {mode === "plan" && (
          <>
            {/* Pending approval header card */}
            <div
              style={{
                backgroundColor: COLORS.surface,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 14,
                padding: compact ? "16px 18px" : "14px 16px",
                display: "flex",
                flexDirection: "column",
                gap: 10,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <span
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    padding: "4px 10px",
                    borderRadius: 999,
                    backgroundColor: COLORS.amberWash,
                    color: COLORS.amber,
                    fontSize: 11.5,
                    fontWeight: 600,
                  }}
                >
                  <span
                    style={{
                      width: 6,
                      height: 6,
                      borderRadius: "50%",
                      backgroundColor: COLORS.amber,
                    }}
                  />
                  Awaiting Approval
                </span>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 11,
                    color: COLORS.inkSubtle,
                  }}
                >
                  propose_plan
                </span>
              </div>

              <div>
                <div
                  style={{
                    fontSize: compact ? 18 : 16,
                    fontWeight: 600,
                    letterSpacing: "-0.02em",
                  }}
                >
                  Organize 342 bookmarks
                </div>
                <div
                  style={{
                    fontSize: compact ? 13 : 12.5,
                    color: COLORS.inkSecondary,
                    marginTop: 3,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  4 folders · 324 moved · 18 duplicates
                </div>
              </div>

              {/* Diff rows */}
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 7,
                  marginTop: 4,
                }}
              >
                {DIFF_ROWS.map((row, index) => {
                  const rowThreshold = index / DIFF_ROWS.length;
                  const rowAlpha = Math.max(
                    0,
                    Math.min(1, (diffRevealProgress - rowThreshold * 0.65) * 4),
                  );
                  const isDelete = row.kind === "delete";
                  const isCreate = row.kind === "create";

                  return (
                    <div
                      key={row.title}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 10,
                        padding: compact ? "9px 11px" : "8px 10px",
                        borderRadius: 9,
                        backgroundColor: isDelete
                          ? COLORS.crimsonWash
                          : isCreate
                            ? COLORS.sageWash
                            : COLORS.canvas,
                        border: `1px solid ${isDelete ? "rgba(192, 53, 43, 0.18)" : COLORS.border}`,
                        opacity: rowAlpha,
                        transform: `translateY(${(1 - rowAlpha) * 8}px)`,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: compact ? 13.5 : 12.5,
                            fontWeight: 600,
                            color: isDelete ? COLORS.crimson : COLORS.ink,
                            textDecoration: isDelete ? "line-through" : "none",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {row.title}
                        </div>
                        <div
                          style={{
                            fontSize: compact ? 11.5 : 11,
                            color: isDelete ? COLORS.crimson : COLORS.inkSecondary,
                            marginTop: 1,
                          }}
                        >
                          {row.detail}
                        </div>
                      </div>
                      <span
                        style={{
                          fontFamily: FONTS.mono,
                          fontSize: 10.5,
                          fontWeight: 600,
                          padding: "3px 7px",
                          borderRadius: 6,
                          flexShrink: 0,
                          backgroundColor: isDelete
                            ? "rgba(192, 53, 43, 0.12)"
                            : isCreate
                              ? "rgba(31, 122, 77, 0.12)"
                              : COLORS.linen,
                          color: isDelete
                            ? COLORS.crimson
                            : isCreate
                              ? COLORS.sage
                              : COLORS.inkSecondary,
                        }}
                      >
                        {row.badge}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Private folder badge */}
            <div
              style={{
                backgroundColor: COLORS.linen,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 11,
                padding: "10px 13px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 13 }}>🔒</span>
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>Personal Banking</span>
              </div>
              <span
                style={{
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: COLORS.sage,
                }}
              >
                Hidden from Claude
              </span>
            </div>

            {/* Action buttons */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1.6fr 1fr",
                gap: 10,
                marginTop: "auto",
              }}
            >
              <div
                style={{
                  backgroundColor: COLORS.ink,
                  color: "#FFFFFF",
                  borderRadius: 10,
                  padding: compact ? "13px 16px" : "12px 14px",
                  fontSize: compact ? 14.5 : 13.5,
                  fontWeight: 600,
                  textAlign: "center",
                  transform: `scale(${1 - approvePressed * 0.04})`,
                  boxShadow:
                    approvePressed > 0
                      ? `0 0 0 3px ${COLORS.ribbonWash}`
                      : "0 4px 12px rgba(23, 22, 20, 0.14)",
                }}
              >
                Approve &amp; Apply
              </div>
              <div
                style={{
                  backgroundColor: COLORS.surface,
                  color: COLORS.inkSecondary,
                  border: `1px solid ${COLORS.borderStrong}`,
                  borderRadius: 10,
                  padding: compact ? "13px 14px" : "12px 12px",
                  fontSize: compact ? 14 : 13,
                  fontWeight: 500,
                  textAlign: "center",
                }}
              >
                Reject
              </div>
            </div>
          </>
        )}

        {mode === "applied" && (
          <div
            style={{
              backgroundColor: COLORS.surface,
              border: `1px solid rgba(31, 122, 77, 0.24)`,
              borderRadius: 14,
              padding: "20px 18px",
              display: "flex",
              flexDirection: "column",
              gap: 14,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: "50%",
                  backgroundColor: COLORS.sageWash,
                  color: COLORS.sage,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 700,
                  fontSize: 15,
                }}
              >
                ✓
              </div>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600 }}>Plan Applied Cleanly</div>
                <div style={{ fontSize: 12, color: COLORS.inkSecondary }}>
                  Pre-apply snapshot saved locally
                </div>
              </div>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 10,
                backgroundColor: COLORS.canvas,
                fontFamily: FONTS.mono,
                fontSize: 12,
              }}
            >
              <div>
                <span style={{ color: COLORS.inkSubtle }}>Folders: </span>
                <strong>4</strong>
              </div>
              <div>
                <span style={{ color: COLORS.inkSubtle }}>Removed: </span>
                <strong>18</strong>
              </div>
            </div>
            <div
              style={{
                borderRadius: 10,
                border: `1px solid ${COLORS.borderStrong}`,
                padding: "10px 14px",
                textAlign: "center",
                fontSize: 13,
                fontWeight: 600,
                color: COLORS.ink,
                backgroundColor: COLORS.surface,
              }}
            >
              ↩ Undo Last Batch
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

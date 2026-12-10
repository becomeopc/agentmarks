import type React from "react";
import { COLORS, FONTS, SHADOWS } from "../styles/tokens";
import { BrandMark } from "./BrandMark";
import { type SidePanelMode, SidePanelUI } from "./SidePanelUI";

interface MacChromeWindowProps {
  width: number;
  height: number;
  tidyProgress?: number; // 0 = chaotic 342 bookmarks, 1 = 4 clean folders
  sidePanelProgress?: number; // 0 = closed, 1 = open (410px wide)
  sidePanelMode?: SidePanelMode;
  expiryFraction?: number;
  expiryText?: string;
  diffRevealProgress?: number;
  approvePressed?: number;
  pendingBadge?: boolean;
  pageContent?: React.ReactNode;
}

const CHAOTIC_BOOKMARKS = [
  { label: "Untitled", kind: "link", tint: "#C0352B" },
  { label: "New Folder (4)", kind: "folder", tint: "#B86B11" },
  { label: "Stripe Docs (copy)", kind: "link", tint: "#635BFF" },
  { label: "ref_final_v2", kind: "link", tint: "#5E5A52" },
  { label: "Figma - Copy (3)", kind: "link", tint: "#D94E28" },
  { label: "arXiv 2501.04", kind: "link", tint: "#1F7A4D" },
  { label: "Reading 2023", kind: "folder", tint: "#8C877D" },
  { label: "Untitled (2)", kind: "link", tint: "#C0352B" },
  { label: "linear.app/iss...", kind: "link", tint: "#171614" },
];

const TIDY_FOLDERS = [
  { name: "Workspace", count: 86, accent: "#171614" },
  { name: "AI & Tools", count: 94, accent: "#D94E28" },
  { name: "Design", count: 78, accent: "#B86B11" },
  { name: "Reading", count: 66, accent: "#1F7A4D" },
];

const CHAOTIC_GRID_ITEMS = [
  {
    title: "Untitled Document — Google Docs",
    url: "docs.google.com/document/d/1x9...",
    folder: "Unsorted",
  },
  {
    title: "Stripe API Reference (copy)",
    url: "stripe.com/docs/api",
    folder: "Bookmarks Bar",
    dup: true,
  },
  {
    title: "Stripe API Reference",
    url: "stripe.com/docs/api",
    folder: "New Folder (4)",
    dup: true,
  },
  { title: "Figma Tokens Spec — Copy (3)", url: "figma.com/file/k82n/tokens", folder: "Unsorted" },
  { title: "ref_final_v2_actual", url: "notion.so/design-notes-92a", folder: "New Folder (4)" },
  { title: "Linear — Q3 Product Roadmap", url: "linear.app/team/roadmap", folder: "Work old" },
  { title: "Anthropic MCP Specification", url: "modelcontextprotocol.io/docs", folder: "Unsorted" },
  { title: "Untitled", url: "arxiv.org/abs/2501.04192", folder: "Reading 2023" },
];

export const MacChromeWindow: React.FC<MacChromeWindowProps> = ({
  width,
  height,
  tidyProgress = 0,
  sidePanelProgress = 0,
  sidePanelMode = "pair",
  expiryFraction = 0.86,
  expiryText = "4:48",
  diffRevealProgress = 1,
  approvePressed = 0,
  pendingBadge = false,
  pageContent,
}) => {
  const sidePanelWidth = Math.round(sidePanelProgress * 412);
  const chaoticOpacity = Math.max(0, 1 - tidyProgress * 2.2);
  const tidyOpacity = Math.max(0, Math.min(1, (tidyProgress - 0.35) * 1.65));

  return (
    <div
      style={{
        width,
        height,
        borderRadius: 18,
        backgroundColor: COLORS.surface,
        boxShadow: SHADOWS.window,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        fontFamily: FONTS.sans,
        color: COLORS.ink,
      }}
    >
      {/* macOS Chrome Title + Tab Strip */}
      <div
        style={{
          height: 46,
          backgroundColor: COLORS.linen,
          borderBottom: `1px solid ${COLORS.border}`,
          display: "flex",
          alignItems: "flex-end",
          padding: "0 16px",
          gap: 16,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            height: 46,
          }}
        >
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              backgroundColor: "#FF5F57",
              border: "0.5px solid rgba(0,0,0,0.12)",
            }}
          />
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              backgroundColor: "#FEBC2E",
              border: "0.5px solid rgba(0,0,0,0.12)",
            }}
          />
          <span
            style={{
              width: 12,
              height: 12,
              borderRadius: "50%",
              backgroundColor: "#28C840",
              border: "0.5px solid rgba(0,0,0,0.12)",
            }}
          />
        </div>

        {/* Active Chrome Tab */}
        <div
          style={{
            height: 36,
            padding: "0 16px",
            borderRadius: "10px 10px 0 0",
            backgroundColor: COLORS.surface,
            display: "flex",
            alignItems: "center",
            gap: 9,
            fontSize: 13,
            fontWeight: 500,
            color: COLORS.ink,
            minWidth: 215,
            boxShadow: "0 -1px 0 rgba(23,22,20,0.06)",
          }}
        >
          <BrandMark size={16} />
          <span>Bookmark Manager</span>
          <span style={{ marginLeft: "auto", color: COLORS.inkSubtle, fontSize: 14 }}>×</span>
        </div>

        <div
          style={{
            height: 36,
            padding: "0 14px",
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 12.5,
            color: COLORS.inkSecondary,
          }}
        >
          <span>Claude — Workspace</span>
        </div>
      </div>

      {/* Omnibox + Extensions Toolbar */}
      <div
        style={{
          height: 48,
          backgroundColor: COLORS.surface,
          borderBottom: `1px solid ${COLORS.border}`,
          display: "flex",
          alignItems: "center",
          padding: "0 16px",
          gap: 14,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            color: COLORS.inkSubtle,
            fontSize: 16,
          }}
        >
          <span>←</span>
          <span>→</span>
          <span>↻</span>
        </div>

        <div
          style={{
            flex: 1,
            height: 32,
            borderRadius: 999,
            backgroundColor: COLORS.canvas,
            border: `1px solid ${COLORS.border}`,
            display: "flex",
            alignItems: "center",
            padding: "0 14px",
            gap: 8,
            fontSize: 13,
            color: COLORS.inkSecondary,
            fontFamily: FONTS.mono,
          }}
        >
          <span style={{ color: COLORS.sage, fontSize: 12 }}>●</span>
          <span>chrome://bookmarks</span>
        </div>

        {/* Pinned AgentMarks Extension Button */}
        <div
          style={{
            position: "relative",
            width: 34,
            height: 34,
            borderRadius: 9,
            backgroundColor: sidePanelProgress > 0.1 ? COLORS.ribbonWash : COLORS.canvas,
            border: `1px solid ${
              sidePanelProgress > 0.1 ? "rgba(217, 78, 40, 0.35)" : COLORS.border
            }`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <BrandMark size={20} />
          {pendingBadge && (
            <span
              style={{
                position: "absolute",
                top: -3,
                right: -3,
                width: 11,
                height: 11,
                borderRadius: "50%",
                backgroundColor: COLORS.amber,
                border: "2px solid #FFFFFF",
              }}
            />
          )}
        </div>
      </div>

      {/* Chrome Bookmark Bar */}
      <div
        style={{
          position: "relative",
          height: 44,
          backgroundColor: COLORS.surface,
          borderBottom: `1px solid ${COLORS.border}`,
          display: "flex",
          alignItems: "center",
          padding: "0 16px",
          overflow: "hidden",
        }}
      >
        {/* Chaotic Bookmark Bar */}
        {chaoticOpacity > 0.01 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              padding: "0 16px",
              display: "flex",
              alignItems: "center",
              gap: 8,
              opacity: chaoticOpacity,
              transform: `translateY(${(1 - chaoticOpacity) * -6}px)`,
            }}
          >
            {CHAOTIC_BOOKMARKS.map((item) => (
              <div
                key={item.label}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                  padding: "4px 9px",
                  borderRadius: 6,
                  backgroundColor: COLORS.canvas,
                  border: `1px solid ${COLORS.border}`,
                  fontSize: 12,
                  color: COLORS.inkSecondary,
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: item.kind === "folder" ? 2 : "50%",
                    backgroundColor: item.tint,
                    opacity: 0.75,
                  }}
                />
                <span>{item.label}</span>
              </div>
            ))}
            <div
              style={{
                marginLeft: "auto",
                padding: "4px 10px",
                borderRadius: 999,
                backgroundColor: COLORS.crimsonWash,
                color: COLORS.crimson,
                fontFamily: FONTS.mono,
                fontSize: 11.5,
                fontWeight: 600,
                flexShrink: 0,
              }}
            >
              +333 unsorted
            </div>
          </div>
        )}

        {/* Tidy 4-Folder Bookmark Bar */}
        {tidyOpacity > 0.01 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              padding: "0 16px",
              display: "flex",
              alignItems: "center",
              gap: 12,
              opacity: tidyOpacity,
              transform: `translateY(${(1 - tidyOpacity) * 8}px)`,
            }}
          >
            {TIDY_FOLDERS.map((folder) => (
              <div
                key={folder.name}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "5px 12px",
                  borderRadius: 8,
                  backgroundColor: COLORS.canvas,
                  border: `1px solid ${COLORS.borderStrong}`,
                  fontSize: 13,
                  fontWeight: 600,
                  color: COLORS.ink,
                }}
              >
                <span
                  style={{
                    width: 10,
                    height: 8,
                    borderRadius: 2,
                    backgroundColor: folder.accent,
                  }}
                />
                <span>{folder.name}</span>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 11.5,
                    color: COLORS.inkSubtle,
                    fontWeight: 500,
                  }}
                >
                  {folder.count}
                </span>
              </div>
            ))}
            <div
              style={{
                marginLeft: "auto",
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 11px",
                borderRadius: 999,
                backgroundColor: COLORS.sageWash,
                color: COLORS.sage,
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <span>✓</span>
              <span>4 folders · 18 duplicates removed</span>
            </div>
          </div>
        )}
      </div>

      {/* Main Content + Side Panel */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        {/* Main Chrome Viewport */}
        <div
          style={{
            flex: 1,
            backgroundColor: COLORS.canvas,
            padding: 26,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
            gap: 18,
          }}
        >
          {pageContent ? (
            pageContent
          ) : (
            <>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 12,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                      color: COLORS.inkSubtle,
                      fontWeight: 600,
                    }}
                  >
                    {tidyProgress > 0.5 ? "Organized Library" : "All Bookmarks"}
                  </div>
                  <div
                    style={{
                      fontFamily: FONTS.serif,
                      fontSize: 34,
                      letterSpacing: "-0.02em",
                      marginTop: 2,
                    }}
                  >
                    {tidyProgress > 0.5
                      ? "324 bookmarks across 4 calm folders"
                      : "342 unsorted bookmarks"}
                  </div>
                </div>
                <div
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 12.5,
                    color: tidyProgress > 0.5 ? COLORS.sage : COLORS.crimson,
                    backgroundColor: tidyProgress > 0.5 ? COLORS.sageWash : COLORS.crimsonWash,
                    padding: "5px 11px",
                    borderRadius: 999,
                    fontWeight: 600,
                  }}
                >
                  {tidyProgress > 0.5 ? "0 duplicates" : "18 duplicates · 9 unnamed"}
                </div>
              </div>

              {tidyProgress < 0.5 ? (
                <div
                  style={{
                    backgroundColor: COLORS.surface,
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 14,
                    overflow: "hidden",
                  }}
                >
                  {CHAOTIC_GRID_ITEMS.map((item, i) => (
                    <div
                      key={`${item.title}-${i}`}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        padding: "12px 16px",
                        borderBottom:
                          i < CHAOTIC_GRID_ITEMS.length - 1 ? `1px solid ${COLORS.border}` : "none",
                        backgroundColor: item.dup ? "rgba(192, 53, 43, 0.03)" : "transparent",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            backgroundColor: item.dup ? COLORS.crimson : COLORS.inkSubtle,
                            opacity: 0.6,
                          }}
                        />
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 500 }}>{item.title}</div>
                          <div
                            style={{
                              fontFamily: FONTS.mono,
                              fontSize: 11.5,
                              color: COLORS.inkSubtle,
                              marginTop: 1,
                            }}
                          >
                            {item.url}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {item.dup && (
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              color: COLORS.crimson,
                              backgroundColor: COLORS.crimsonWash,
                              padding: "2px 8px",
                              borderRadius: 999,
                            }}
                          >
                            Duplicate
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: 12,
                            color: COLORS.inkSecondary,
                            backgroundColor: COLORS.linen,
                            padding: "3px 9px",
                            borderRadius: 6,
                          }}
                        >
                          {item.folder}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 16,
                  }}
                >
                  {TIDY_FOLDERS.map((folder) => (
                    <div
                      key={folder.name}
                      style={{
                        backgroundColor: COLORS.surface,
                        border: `1px solid ${COLORS.border}`,
                        borderRadius: 14,
                        padding: 20,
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
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <span
                            style={{
                              width: 14,
                              height: 11,
                              borderRadius: 3,
                              backgroundColor: folder.accent,
                            }}
                          />
                          <span style={{ fontSize: 18, fontWeight: 600 }}>{folder.name}</span>
                        </div>
                        <span
                          style={{
                            fontFamily: FONTS.mono,
                            fontSize: 13,
                            color: COLORS.inkSecondary,
                            backgroundColor: COLORS.canvas,
                            padding: "3px 9px",
                            borderRadius: 999,
                          }}
                        >
                          {folder.count} links
                        </span>
                      </div>
                      <div
                        style={{
                          height: 1,
                          backgroundColor: COLORS.border,
                        }}
                      />
                      <div style={{ fontSize: 13, color: COLORS.inkSecondary }}>
                        Cleaned, renamed &amp; deduplicated by Claude
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right Chrome Side Panel */}
        {sidePanelWidth > 2 && (
          <div
            style={{
              width: sidePanelWidth,
              flexShrink: 0,
              borderLeft: `1px solid ${COLORS.borderStrong}`,
              backgroundColor: COLORS.canvas,
              overflow: "hidden",
            }}
          >
            <div style={{ width: 412, height: "100%" }}>
              <SidePanelUI
                mode={sidePanelMode}
                expiryFraction={expiryFraction}
                expiryText={expiryText}
                diffRevealProgress={diffRevealProgress}
                approvePressed={approvePressed}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

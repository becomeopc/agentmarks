import type React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedCursor } from "../components/AnimatedCursor";
import { BrandMark } from "../components/BrandMark";
import { ClaudeChatSplit } from "../components/ClaudeChatSplit";
import { ClaudeConnectorModal } from "../components/ClaudeConnectorModal";
import { SidePanelUI } from "../components/SidePanelUI";
import { ToastBanner } from "../components/ToastBanner";
import { COLORS, FONTS, SHADOWS } from "../styles/tokens";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

const MESSY_ITEMS = [
  { title: "Untitled", meta: "Bookmarks Bar", dup: false },
  { title: "New Folder (4)", meta: "67 unsorted links", dup: false },
  { title: "Stripe API Docs (copy)", meta: "stripe.com/docs/api", dup: true },
  { title: "Stripe API Docs", meta: "stripe.com/docs/api", dup: true },
  { title: "ref_final_v2_actual", meta: "notion.so/design-92a", dup: false },
  { title: "Figma Tokens — Copy (3)", meta: "figma.com/file/k82n", dup: false },
  { title: "Untitled (2)", meta: "arxiv.org/abs/2501.04", dup: false },
];

const TIDY_FOLDERS = [
  { name: "Workspace", count: 86, accent: "#171614", sub: "Linear, Docs, Sprint Notes" },
  { name: "AI & Tools", count: 94, accent: "#D94E28", sub: "MCP Spec, Claude, Models" },
  { name: "Design", count: 78, accent: "#B86B11", sub: "Figma Tokens, Type, Systems" },
  { name: "Reading", count: 66, accent: "#1F7A4D", sub: "Essays, Papers, Bookmarks" },
];

export const AgentMarksVertical: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // 900 frames @ 30fps = 30.0s
  // S1: 0-135 (Messy Bookmarks)
  // S2: 135-280 (6-digit Code in Side Panel)
  // S3: 280-455 (OAuth Authorize + Claude Connected)
  // S4: 455-690 (Claude Ask + Plan Diff Preview + Approve)
  // S5: 690-810 (Tidy 4 Folders + Undo Toast)
  // S6: 810-900 (Vertical End Card)

  const s1Opacity =
    interpolate(frame, [0, 16], [0, 1], clamp) * interpolate(frame, [122, 138], [1, 0], clamp);
  const s2Opacity =
    interpolate(frame, [132, 148], [0, 1], clamp) * interpolate(frame, [268, 284], [1, 0], clamp);
  const s3Opacity =
    interpolate(frame, [278, 294], [0, 1], clamp) * interpolate(frame, [442, 458], [1, 0], clamp);
  const s4Opacity =
    interpolate(frame, [452, 468], [0, 1], clamp) * interpolate(frame, [676, 694], [1, 0], clamp);
  const s5Opacity =
    interpolate(frame, [686, 704], [0, 1], clamp) * interpolate(frame, [796, 814], [1, 0], clamp);
  const s6Opacity = interpolate(frame, [806, 828], [0, 1], clamp);

  const stepIndex = frame < 135 ? 1 : frame < 280 ? 2 : frame < 455 ? 3 : frame < 690 ? 4 : 5;

  // S2 expiry
  const expiryFraction = interpolate(frame, [140, 280], [0.95, 0.8], clamp);
  const expirySec = Math.round(interpolate(frame, [140, 280], [57, 49], clamp));

  // S3 OAuth typing & click
  const typedDigits = Math.floor(interpolate(frame, [306, 366], [0, 6.99], clamp));
  const s3CursorOpacity =
    interpolate(frame, [370, 378], [0, 1], clamp) * interpolate(frame, [414, 424], [1, 0], clamp);
  const s3CursorX = interpolate(frame, [370, 392], [780, 462], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s3CursorY = interpolate(frame, [370, 392], [1500, 1340], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s3ClickProgress = interpolate(frame, [393, 406], [0, 1], clamp);
  const allowPressed =
    frame >= 393 && frame <= 401 ? interpolate(frame, [393, 397, 401], [0, 1, 0], clamp) : 0;
  const confirmedProgress = interpolate(frame, [404, 414], [0, 1], clamp);

  // S4 Claude ask + Plan diff + Approve click
  const toolStep = frame < 480 ? 1 : frame < 508 ? 2 : 3;
  const diffReveal = interpolate(frame, [526, 606], [0, 1], clamp);
  const s4CursorOpacity =
    interpolate(frame, [622, 632], [0, 1], clamp) * interpolate(frame, [676, 688], [1, 0], clamp);
  const s4CursorX = interpolate(frame, [622, 650], [790, 410], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s4CursorY = interpolate(frame, [622, 650], [1320, 1595], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s4ClickProgress = interpolate(frame, [652, 666], [0, 1], clamp);
  const approvePressed =
    frame >= 652 && frame <= 661 ? interpolate(frame, [652, 656, 661], [0, 1, 0], clamp) : 0;

  // S5 Tidy cards + Toast
  const s5Spring = spring({
    frame: Math.max(0, frame - 692),
    fps,
    config: { damping: 20, stiffness: 135 },
  });
  const toastSpring = spring({
    frame: Math.max(0, frame - 716),
    fps,
    config: { damping: 18, stiffness: 165 },
  });

  const progressRatio = interpolate(frame, [0, 810], [0, 1], clamp);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        backgroundColor: COLORS.canvas,
        fontFamily: FONTS.sans,
        color: COLORS.ink,
        overflow: "hidden",
      }}
    >
      {/* Architectural inner border */}
      <div
        style={{
          position: "absolute",
          inset: 28,
          borderRadius: 28,
          border: `1px solid ${COLORS.border}`,
          pointerEvents: "none",
        }}
      />

      {/* Persistent Minimal Header (Scenes 1-5) */}
      {frame < 814 && (
        <div
          style={{
            position: "absolute",
            top: 68,
            left: 72,
            right: 72,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: interpolate(frame, [796, 814], [1, 0], clamp),
            zIndex: 30,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <BrandMark size={40} />
            <span
              style={{
                fontSize: 26,
                fontWeight: 600,
                letterSpacing: "-0.025em",
              }}
            >
              AgentMarks
            </span>
          </div>
          <div
            style={{
              fontFamily: FONTS.mono,
              fontSize: 18,
              fontWeight: 600,
              color: COLORS.inkSecondary,
              backgroundColor: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              padding: "8px 16px",
              borderRadius: 999,
            }}
          >
            0{stepIndex} / 05
          </div>
        </div>
      )}

      {/* SCENE 1: Messy Bookmarks */}
      {s1Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "190px 72px 140px",
            display: "flex",
            flexDirection: "column",
            gap: 48,
            opacity: s1Opacity,
          }}
        >
          <div>
            <div
              style={{
                display: "inline-block",
                fontFamily: FONTS.mono,
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: COLORS.ribbon,
                backgroundColor: COLORS.ribbonWash,
                padding: "7px 16px",
                borderRadius: 999,
                marginBottom: 22,
              }}
            >
              Chrome Bookmarks
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 88,
                lineHeight: 1.02,
                letterSpacing: "-0.025em",
              }}
            >
              342 bookmarks.{" "}
              <span style={{ fontStyle: "italic", color: COLORS.ribbon }}>Zero desire</span> to sort
              them.
            </div>
          </div>

          <div
            style={{
              backgroundColor: COLORS.surface,
              borderRadius: 24,
              boxShadow: SHADOWS.window,
              overflow: "hidden",
              flex: 1,
              display: "flex",
              flexDirection: "column",
            }}
          >
            <div
              style={{
                padding: "20px 26px",
                backgroundColor: COLORS.linen,
                borderBottom: `1px solid ${COLORS.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", gap: 10 }}>
                <span
                  style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#FF5F57" }}
                />
                <span
                  style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#FEBC2E" }}
                />
                <span
                  style={{ width: 13, height: 13, borderRadius: "50%", backgroundColor: "#28C840" }}
                />
              </div>
              <span
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 16,
                  color: COLORS.crimson,
                  fontWeight: 600,
                }}
              >
                18 duplicates · 333 unsorted
              </span>
            </div>
            <div style={{ padding: "12px 0", flex: 1 }}>
              {MESSY_ITEMS.map((item, i) => (
                <div
                  key={`${item.title}-${i}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "22px 28px",
                    borderBottom:
                      i < MESSY_ITEMS.length - 1 ? `1px solid ${COLORS.border}` : "none",
                    backgroundColor: item.dup ? "rgba(192, 53, 43, 0.035)" : "transparent",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 24, fontWeight: 600 }}>{item.title}</div>
                    <div
                      style={{
                        fontFamily: FONTS.mono,
                        fontSize: 17,
                        color: COLORS.inkSubtle,
                        marginTop: 4,
                      }}
                    >
                      {item.meta}
                    </div>
                  </div>
                  {item.dup && (
                    <span
                      style={{
                        fontSize: 16,
                        fontWeight: 600,
                        color: COLORS.crimson,
                        backgroundColor: COLORS.crimsonWash,
                        padding: "6px 14px",
                        borderRadius: 999,
                      }}
                    >
                      Duplicate
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SCENE 2: 6-Digit Pairing Code in Side Panel */}
      {s2Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "190px 72px 140px",
            display: "flex",
            flexDirection: "column",
            gap: 44,
            opacity: s2Opacity,
          }}
        >
          <div>
            <div
              style={{
                display: "inline-block",
                fontFamily: FONTS.mono,
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: COLORS.ribbon,
                backgroundColor: COLORS.ribbonWash,
                padding: "7px 16px",
                borderRadius: 999,
                marginBottom: 20,
              }}
            >
              Step 01 · Install Extension
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 84,
                lineHeight: 1.04,
                letterSpacing: "-0.025em",
              }}
            >
              Open the Side Panel. Get a <span style={{ fontStyle: "italic" }}>6-digit code.</span>
            </div>
          </div>

          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div
              style={{
                width: 680,
                height: 760,
                transform: "scale(1.32)",
                transformOrigin: "center center",
                boxShadow: SHADOWS.window,
                borderRadius: 18,
              }}
            >
              <SidePanelUI
                mode="pair"
                expiryFraction={expiryFraction}
                expiryText={`4:${expirySec}`}
                compact
                showShadowCard
              />
            </div>
          </div>
        </div>
      )}

      {/* SCENE 3: Connect Claude via OAuth 6-Digit Modal */}
      {s3Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "190px 72px 140px",
            display: "flex",
            flexDirection: "column",
            gap: 44,
            opacity: s3Opacity,
          }}
        >
          <div>
            <div
              style={{
                display: "inline-block",
                fontFamily: FONTS.mono,
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: COLORS.ribbon,
                backgroundColor: COLORS.ribbonWash,
                padding: "7px 16px",
                borderRadius: 999,
                marginBottom: 20,
              }}
            >
              Step 02 · Connect Claude
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 82,
                lineHeight: 1.04,
                letterSpacing: "-0.025em",
              }}
            >
              {confirmedProgress > 0.5 ? (
                <>
                  Claude connected.{" "}
                  <span style={{ fontStyle: "italic", color: COLORS.sage }}>
                    Zero config files.
                  </span>
                </>
              ) : (
                <>
                  Type the code. Click <span style={{ fontStyle: "italic" }}>Allow.</span>
                </>
              )}
            </div>
          </div>

          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ transform: "scale(1.34)", transformOrigin: "center center" }}>
              <ClaudeConnectorModal
                typedDigits={typedDigits}
                allowPressed={allowPressed}
                confirmedProgress={confirmedProgress}
                width={660}
              />
            </div>
          </div>
        </div>
      )}

      {s3CursorOpacity > 0.01 && (
        <AnimatedCursor
          x={s3CursorX}
          y={s3CursorY}
          opacity={s3CursorOpacity}
          clickProgress={s3ClickProgress}
          scale={1.35}
        />
      )}

      {/* SCENE 4: Ask Claude + Preview & Approve in Side Panel */}
      {s4Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "178px 72px 128px",
            display: "flex",
            flexDirection: "column",
            gap: 28,
            opacity: s4Opacity,
          }}
        >
          <div>
            <div
              style={{
                display: "inline-block",
                fontFamily: FONTS.mono,
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: COLORS.ribbon,
                backgroundColor: COLORS.ribbonWash,
                padding: "7px 16px",
                borderRadius: 999,
                marginBottom: 16,
              }}
            >
              Step 03 · Preview &amp; Approve
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 76,
                lineHeight: 1.04,
                letterSpacing: "-0.025em",
              }}
            >
              Claude proposes.{" "}
              <span style={{ fontStyle: "italic", color: COLORS.ribbon }}>You approve.</span>
            </div>
          </div>

          {/* Stacked Claude prompt card */}
          <div style={{ height: 390 }}>
            <ClaudeChatSplit toolStep={toolStep} compact />
          </div>

          {/* Stacked AgentMarks Plan Diff Card */}
          <div
            style={{
              flex: 1,
              boxShadow: SHADOWS.window,
              borderRadius: 18,
              overflow: "hidden",
            }}
          >
            <SidePanelUI
              mode="plan"
              diffRevealProgress={diffReveal}
              approvePressed={approvePressed}
              compact
              showShadowCard
            />
          </div>
        </div>
      )}

      {s4CursorOpacity > 0.01 && (
        <AnimatedCursor
          x={s4CursorX}
          y={s4CursorY}
          opacity={s4CursorOpacity}
          clickProgress={s4ClickProgress}
          scale={1.35}
        />
      )}

      {/* SCENE 5: Tidy Bookmarks + Undo Toast */}
      {s5Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "190px 72px 150px",
            display: "flex",
            flexDirection: "column",
            gap: 40,
            opacity: s5Opacity,
          }}
        >
          <div>
            <div
              style={{
                display: "inline-block",
                fontFamily: FONTS.mono,
                fontSize: 17,
                fontWeight: 600,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: COLORS.sage,
                backgroundColor: COLORS.sageWash,
                padding: "7px 16px",
                borderRadius: 999,
                marginBottom: 20,
              }}
            >
              Applied Cleanly
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 84,
                lineHeight: 1.04,
                letterSpacing: "-0.025em",
              }}
            >
              4 calm folders.{" "}
              <span style={{ fontStyle: "italic", color: COLORS.sage }}>1-click Undo ready.</span>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 20,
              transform: `translateY(${(1 - s5Spring) * 24}px)`,
            }}
          >
            {TIDY_FOLDERS.map((folder) => (
              <div
                key={folder.name}
                style={{
                  backgroundColor: COLORS.surface,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 22,
                  padding: "28px 32px",
                  boxShadow: SHADOWS.card,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
                  <span
                    style={{
                      width: 22,
                      height: 18,
                      borderRadius: 5,
                      backgroundColor: folder.accent,
                      flexShrink: 0,
                    }}
                  />
                  <div>
                    <div style={{ fontSize: 30, fontWeight: 600 }}>{folder.name}</div>
                    <div
                      style={{
                        fontSize: 20,
                        color: COLORS.inkSecondary,
                        marginTop: 4,
                      }}
                    >
                      {folder.sub}
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    fontFamily: FONTS.mono,
                    fontSize: 22,
                    fontWeight: 600,
                    color: COLORS.ink,
                    backgroundColor: COLORS.canvas,
                    border: `1px solid ${COLORS.border}`,
                    padding: "8px 18px",
                    borderRadius: 999,
                  }}
                >
                  {folder.count}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: "auto",
              display: "flex",
              justifyContent: "center",
            }}
          >
            <ToastBanner
              title="Applied · 1-click Undo ready"
              actionLabel="Undo"
              opacity={toastSpring}
              translateY={(1 - toastSpring) * 20}
              compact
            />
          </div>
        </div>
      )}

      {/* Bottom Progress Rail (Scenes 1-5) */}
      {frame < 814 && (
        <div
          style={{
            position: "absolute",
            left: 72,
            right: 72,
            bottom: 72,
            height: 5,
            borderRadius: 999,
            backgroundColor: COLORS.linen,
            overflow: "hidden",
            opacity: interpolate(frame, [796, 814], [1, 0], clamp),
          }}
        >
          <div
            style={{
              width: `${progressRatio * 100}%`,
              height: "100%",
              backgroundColor: COLORS.ribbon,
              borderRadius: 999,
            }}
          />
        </div>
      )}

      {/* SCENE 6: Vertical End Card */}
      {s6Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            backgroundColor: COLORS.canvas,
            padding: "0 86px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 36,
            opacity: s6Opacity,
            zIndex: 60,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <BrandMark size={74} />
            <span
              style={{
                fontSize: 48,
                fontWeight: 600,
                letterSpacing: "-0.03em",
              }}
            >
              AgentMarks
            </span>
          </div>

          <div
            style={{
              fontFamily: FONTS.serif,
              fontSize: 96,
              lineHeight: 1.02,
              letterSpacing: "-0.025em",
            }}
          >
            Give your AI agent{" "}
            <span style={{ fontStyle: "italic", color: COLORS.ribbon }}>hands</span> for your
            bookmarks.
          </div>

          <div
            style={{
              padding: "18px 34px",
              borderRadius: 999,
              backgroundColor: COLORS.ink,
              color: "#FFFFFF",
              fontFamily: FONTS.mono,
              fontSize: 28,
              fontWeight: 500,
              marginTop: 12,
            }}
          >
            becomeopc.com/agentmarks
          </div>

          <div
            style={{
              fontSize: 22,
              color: COLORS.inkSubtle,
              marginTop: 10,
            }}
          >
            A BecomeOPC product · Remote MCP for Chrome
          </div>
        </div>
      )}
    </div>
  );
};

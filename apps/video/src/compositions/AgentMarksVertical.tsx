import type React from "react";
import {
  Audio,
  Easing,
  interpolate,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { AnimatedCursor } from "../components/AnimatedCursor";
import { BrandMark } from "../components/BrandMark";
import { ClaudeChatSplit } from "../components/ClaudeChatSplit";
import { ClaudeConnectorModal } from "../components/ClaudeConnectorModal";
import { SidePanelUI } from "../components/SidePanelUI";
import { type SubtitleCue, SubtitleDock } from "../components/SubtitleDock";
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
];

const TIDY_FOLDERS = [
  { name: "Workspace", count: 86, accent: "#171614", sub: "Linear, Docs, Sprint Notes" },
  { name: "AI & Tools", count: 94, accent: "#D94E28", sub: "MCP Spec, Claude, Models" },
  { name: "Design", count: 78, accent: "#B86B11", sub: "Figma Tokens, Type, Systems" },
  { name: "Reading", count: 66, accent: "#1F7A4D", sub: "Essays, Papers, Bookmarks" },
];

// 1020 frames @ 30fps = 34.0s
// S1: 0-138   (0.0-4.6s)  Messy Bookmarks Hook
// S2: 138-300 (4.6-10.0s) Step 01 · 6-digit Pairing Code in Chrome Side Panel
// S3: 300-495 (10.0-16.5s) Step 02 · OAuth Authorize + Claude Connected
// S4: 495-750 (16.5-25.0s) Step 03 · Claude MCP Ask + Visual Plan Diff Preview + Approve
// S5: 750-885 (25.0-29.5s) Payoff · 4 Calm Folders + 1-Click Undo Ready
// S6: 885-1020 (29.5-34.0s) End Card · becomeopc.com/agentmarks + Chrome Web Store
const SUBTITLE_CUES: readonly SubtitleCue[] = [
  {
    from: 6,
    to: 72,
    zh: "浏览器里躺着 342 个乱七八糟的书签？",
    en: "342 messy Chrome bookmarks piling up?",
    accent: "ribbon",
  },
  {
    from: 74,
    to: 136,
    zh: "不想手动整理——不如直接交给 Claude。",
    en: "Stop sorting by hand — let Claude do it for you.",
    accent: "ribbon",
  },
  {
    from: 142,
    to: 222,
    tag: "STEP 1",
    zh: "装上 AgentMarks 扩展，打开 Chrome 侧边栏。",
    en: "Install AgentMarks and open the Chrome Side Panel.",
    accent: "ribbon",
  },
  {
    from: 224,
    to: 298,
    tag: "PAIRING",
    zh: "自动生成 6 位一次性配对码，5 分钟自动失效。",
    en: "A single-use 6-digit pairing code appears automatically.",
    accent: "ribbon",
  },
  {
    from: 304,
    to: 416,
    tag: "STEP 2",
    zh: "在 Claude 添加连接器，输入 6 位码点允许。",
    en: "Add the MCP connector in Claude, type the code, click Allow.",
    accent: "ribbon",
  },
  {
    from: 420,
    to: 492,
    tag: "CONNECTED",
    zh: "零配置文件、不用注册账号，两分钟连上本地书签。",
    en: "No config files. No accounts. Connected via OAuth 2.1 + PKCE.",
    accent: "sage",
  },
  {
    from: 500,
    to: 594,
    tag: "STEP 3",
    zh: "直接对 Claude 说「帮我分类去重」，MCP 自动规划。",
    en: "Ask in plain English — Claude calls Remote MCP tools automatically.",
    accent: "ribbon",
  },
  {
    from: 596,
    to: 746,
    tag: "SAFETY",
    zh: "批量改动与删除必须先在扩展里确认，私人目录完全不可见。",
    en: "Bulk edits & deletes pause for diff approval. Private folders stay hidden.",
    accent: "amber",
  },
  {
    from: 754,
    to: 880,
    tag: "DONE",
    zh: "点一下同意，瞬间变成 4 个清爽目录，还自带一键撤销。",
    en: "One click → 4 calm folders, backed by automatic 1-click Undo.",
    accent: "sage",
  },
  {
    from: 892,
    to: 1012,
    tag: "OPEN SOURCE",
    zh: "给你的 AI 装上一双整理本地书签的手 · 免费开源。",
    en: "Give your AI agent hands for your bookmarks · becomeopc.com/agentmarks",
    accent: "ribbon",
  },
];

// Exact frame timings for 6-digit pairing code typing (4-8-2-9-1-7)
const DIGIT_FRAMES = [324, 335, 346, 357, 368, 379] as const;

export const AgentMarksVertical: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Scene envelopes (smooth 14-frame crossfades with subtle upward glide)
  const s1Opacity =
    interpolate(frame, [0, 14], [0, 1], clamp) * interpolate(frame, [126, 140], [1, 0], clamp);
  const s2Opacity =
    interpolate(frame, [134, 150], [0, 1], clamp) * interpolate(frame, [288, 302], [1, 0], clamp);
  const s3Opacity =
    interpolate(frame, [296, 312], [0, 1], clamp) * interpolate(frame, [482, 498], [1, 0], clamp);
  const s4Opacity =
    interpolate(frame, [492, 508], [0, 1], clamp) * interpolate(frame, [738, 754], [1, 0], clamp);
  const s5Opacity =
    interpolate(frame, [748, 764], [0, 1], clamp) * interpolate(frame, [872, 888], [1, 0], clamp);
  const s6Opacity = interpolate(frame, [882, 902], [0, 1], clamp);

  const stepIndex = frame < 138 ? 1 : frame < 300 ? 2 : frame < 495 ? 3 : frame < 750 ? 4 : 5;

  // S2 Side Panel breathing entrance + expiry countdown
  const s2Spring = spring({
    frame: Math.max(0, frame - 140),
    fps,
    config: { damping: 20, stiffness: 145 },
  });
  const expiryFraction = interpolate(frame, [145, 298], [0.96, 0.8], clamp);
  const expirySec = Math.round(interpolate(frame, [145, 298], [58, 48], clamp));

  // S3 OAuth typing & Allow click
  const typedDigits = DIGIT_FRAMES.filter((f) => frame >= f).length;
  const s3Spring = spring({
    frame: Math.max(0, frame - 300),
    fps,
    config: { damping: 21, stiffness: 150 },
  });
  const s3CursorOpacity =
    interpolate(frame, [388, 396], [0, 1], clamp) * interpolate(frame, [434, 444], [1, 0], clamp);
  const s3CursorX = interpolate(frame, [388, 412], [790, 456], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s3CursorY = interpolate(frame, [388, 412], [1420, 1218], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s3ClickProgress = interpolate(frame, [414, 428], [0, 1], clamp);
  const allowPressed =
    frame >= 414 && frame <= 423 ? interpolate(frame, [414, 418, 423], [0, 1, 0], clamp) : 0;
  const confirmedProgress = interpolate(frame, [425, 437], [0, 1], clamp);

  // S4 Claude ask + Plan diff + Approve click
  const toolStep = frame < 515 ? 0 : frame < 548 ? 1 : frame < 580 ? 2 : 3;
  const diffReveal = interpolate(frame, [595, 678], [0, 1], clamp);
  const s4CursorOpacity =
    interpolate(frame, [682, 692], [0, 1], clamp) * interpolate(frame, [734, 746], [1, 0], clamp);
  const s4CursorX = interpolate(frame, [682, 708], [790, 405], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s4CursorY = interpolate(frame, [682, 708], [1260, 1468], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s4ClickProgress = interpolate(frame, [711, 725], [0, 1], clamp);
  const approvePressed =
    frame >= 711 && frame <= 720 ? interpolate(frame, [711, 715, 720], [0, 1, 0], clamp) : 0;

  // S5 Tidy cards + Toast
  const toastSpring = spring({
    frame: Math.max(0, frame - 782),
    fps,
    config: { damping: 18, stiffness: 165 },
  });

  // S6 End Card spring
  const s6Spring = spring({
    frame: Math.max(0, frame - 888),
    fps,
    config: { damping: 20, stiffness: 135 },
  });

  const progressRatio = interpolate(frame, [0, 885], [0, 1], clamp);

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
      {/* ===================== STUDIO AUDIO LAYER ===================== */}
      {/* Warm editorial Rhodes + lo-fi groove BGM (108 BPM, Dmaj9) */}
      <Audio src={staticFile("audio/bgm-social-34s.wav")} volume={0.42} />

      {/* Soft linen-paper scene transition whooshes */}
      {[135, 297, 493, 749, 883].map((f) => (
        <Sequence key={`whoosh-${f}`} from={f} durationInFrames={16}>
          <Audio src={staticFile("audio/whoosh-soft.wav")} volume={0.34} />
        </Sequence>
      ))}

      {/* Frame-accurate key taps on 6-digit pairing code: 4 - 8 - 2 - 9 - 1 - 7 */}
      {DIGIT_FRAMES.map((f) => (
        <Sequence key={`key-${f}`} from={f} durationInFrames={6}>
          <Audio src={staticFile("audio/key-tap.wav")} volume={0.58} />
        </Sequence>
      ))}

      {/* Mouse click on "Allow" + ascending crystalline connect chime */}
      <Sequence from={414} durationInFrames={8}>
        <Audio src={staticFile("audio/ui-click.wav")} volume={0.68} />
      </Sequence>
      <Sequence from={426} durationInFrames={30}>
        <Audio src={staticFile("audio/chime-connect.wav")} volume={0.58} />
      </Sequence>

      {/* MCP tool call pops (list_folders -> find_duplicates -> propose_plan) + diff reveal */}
      {[515, 548, 580, 602].map((f) => (
        <Sequence key={`pop-${f}`} from={f} durationInFrames={8}>
          <Audio src={staticFile("audio/tool-pop.wav")} volume={0.46} />
        </Sequence>
      ))}

      {/* Mouse click on "Approve & Apply" */}
      <Sequence from={711} durationInFrames={8}>
        <Audio src={staticFile("audio/ui-click.wav")} volume={0.72} />
      </Sequence>

      {/* Lush Dmaj9 payoff chime when bookmarks snap into 4 tidy folders + Undo toast pop */}
      <Sequence from={754} durationInFrames={42}>
        <Audio src={staticFile("audio/chime-tidy.wav")} volume={0.62} />
      </Sequence>
      <Sequence from={782} durationInFrames={8}>
        <Audio src={staticFile("audio/tool-pop.wav")} volume={0.44} />
      </Sequence>

      {/* Subtle glass shimmer on final brand lockup */}
      <Sequence from={894} durationInFrames={32}>
        <Audio src={staticFile("audio/end-resolve.wav")} volume={0.45} />
      </Sequence>

      {/* ===================== VISUAL STAGE LAYER ===================== */}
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
      {frame < 888 && (
        <div
          style={{
            position: "absolute",
            top: 66,
            left: 68,
            right: 68,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            opacity: interpolate(frame, [872, 888], [1, 0], clamp),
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

      {/* SCENE 1: Messy Bookmarks Hook */}
      {s1Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            padding: "168px 68px 340px",
            display: "flex",
            flexDirection: "column",
            gap: 38,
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
                marginBottom: 18,
              }}
            >
              Chrome Bookmarks
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 84,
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
                padding: "18px 26px",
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
            <div style={{ padding: "8px 0", flex: 1 }}>
              {MESSY_ITEMS.map((item, i) => {
                const rowSpring = spring({
                  frame: Math.max(0, frame - (8 + i * 5)),
                  fps,
                  config: { damping: 22, stiffness: 180 },
                });
                return (
                  <div
                    key={`${item.title}-${i}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "20px 28px",
                      borderBottom:
                        i < MESSY_ITEMS.length - 1 ? `1px solid ${COLORS.border}` : "none",
                      backgroundColor: item.dup ? "rgba(192, 53, 43, 0.035)" : "transparent",
                      opacity: rowSpring,
                      transform: `translateY(${(1 - rowSpring) * 14}px)`,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 23, fontWeight: 600 }}>{item.title}</div>
                      <div
                        style={{
                          fontFamily: FONTS.mono,
                          fontSize: 16,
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
                          fontSize: 15,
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
                );
              })}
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
            padding: "168px 68px 340px",
            display: "flex",
            flexDirection: "column",
            gap: 36,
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
                marginBottom: 18,
              }}
            >
              Step 01 · Install Extension
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 80,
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
                height: 720,
                transform: `scale(${interpolate(s2Spring, [0, 1], [1.14, 1.24])}) translateY(${(1 - s2Spring) * 24}px)`,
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
            padding: "168px 68px 340px",
            display: "flex",
            flexDirection: "column",
            gap: 36,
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
                color: confirmedProgress > 0.5 ? COLORS.sage : COLORS.ribbon,
                backgroundColor: confirmedProgress > 0.5 ? COLORS.sageWash : COLORS.ribbonWash,
                padding: "7px 16px",
                borderRadius: 999,
                marginBottom: 18,
              }}
            >
              {confirmedProgress > 0.5 ? "OAuth 2.1 · Paired" : "Step 02 · Connect Claude"}
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 80,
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
            <div
              style={{
                transform: `scale(${interpolate(s3Spring, [0, 1], [1.2, 1.32])}) translateY(${(1 - s3Spring) * 20}px)`,
                transformOrigin: "center center",
              }}
            >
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
            padding: "160px 68px 330px",
            display: "flex",
            flexDirection: "column",
            gap: 22,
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
                marginBottom: 14,
              }}
            >
              Step 03 · Preview &amp; Approve
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 72,
                lineHeight: 1.04,
                letterSpacing: "-0.025em",
              }}
            >
              Claude proposes.{" "}
              <span style={{ fontStyle: "italic", color: COLORS.ribbon }}>You decide.</span>
            </div>
          </div>

          {/* Stacked Claude prompt card */}
          <div style={{ height: 340 }}>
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
            padding: "168px 68px 340px",
            display: "flex",
            flexDirection: "column",
            gap: 32,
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
                marginBottom: 18,
              }}
            >
              Applied Cleanly
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 80,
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
              gap: 18,
            }}
          >
            {TIDY_FOLDERS.map((folder, idx) => {
              const cardSpring = spring({
                frame: Math.max(0, frame - (752 + idx * 5)),
                fps,
                config: { damping: 18, stiffness: 160 },
              });
              return (
                <div
                  key={folder.name}
                  style={{
                    backgroundColor: COLORS.surface,
                    border: `1px solid ${COLORS.border}`,
                    borderRadius: 22,
                    padding: "24px 30px",
                    boxShadow: SHADOWS.card,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    opacity: cardSpring,
                    transform: `translateY(${(1 - cardSpring) * 22}px) scale(${interpolate(cardSpring, [0, 1], [0.97, 1])})`,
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
                      <div style={{ fontSize: 28, fontWeight: 600 }}>{folder.name}</div>
                      <div
                        style={{
                          fontSize: 19,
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
                      fontSize: 21,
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
              );
            })}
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

      {/* SCENE 6: Vertical End Card */}
      {s6Opacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            backgroundColor: COLORS.canvas,
            padding: "0 80px 200px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 32,
            opacity: s6Opacity,
            transform: `translateY(${(1 - s6Spring) * 20}px)`,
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
              fontSize: 92,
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
              marginTop: 8,
              boxShadow: "0 12px 28px rgba(23, 22, 20, 0.16)",
            }}
          >
            becomeopc.com/agentmarks
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              fontFamily: FONTS.mono,
              fontSize: 19,
              color: COLORS.inkSecondary,
              backgroundColor: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              padding: "10px 22px",
              borderRadius: 999,
            }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: "50%",
                backgroundColor: COLORS.sage,
              }}
            />
            Chrome Extension · Remote MCP · Free &amp; Open Source
          </div>

          <div
            style={{
              fontSize: 20,
              color: COLORS.inkSubtle,
              marginTop: 2,
            }}
          >
            A BecomeOPC product
          </div>
        </div>
      )}

      {/* Persistent Bilingual Editorial Subtitle Dock (Social Safe Zone) */}
      <SubtitleDock cues={SUBTITLE_CUES} bottom={124} />

      {/* Bottom Progress Rail (Scenes 1-5) */}
      {frame < 888 && (
        <div
          style={{
            position: "absolute",
            left: 68,
            right: 68,
            bottom: 72,
            height: 5,
            borderRadius: 999,
            backgroundColor: COLORS.linen,
            overflow: "hidden",
            opacity: interpolate(frame, [872, 888], [1, 0], clamp),
            zIndex: 70,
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
    </div>
  );
};

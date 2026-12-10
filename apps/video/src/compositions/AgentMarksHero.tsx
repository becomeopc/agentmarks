import type React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AnimatedCursor } from "../components/AnimatedCursor";
import { BrandMark } from "../components/BrandMark";
import { ClaudeChatSplit } from "../components/ClaudeChatSplit";
import { ClaudeConnectorModal } from "../components/ClaudeConnectorModal";
import { MacChromeWindow } from "../components/MacChromeWindow";
import type { SidePanelMode } from "../components/SidePanelUI";
import { ToastBanner } from "../components/ToastBanner";
import { COLORS, FONTS } from "../styles/tokens";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

interface EditorialCaptionProps {
  eyebrow: string;
  headline: React.ReactNode;
  opacity: number;
  translateY?: number;
}

const EditorialCaption: React.FC<EditorialCaptionProps> = ({
  eyebrow,
  headline,
  opacity,
  translateY = 0,
}) => {
  if (opacity <= 0.01) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: 52,
        left: 96,
        right: 96,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        opacity,
        transform: `translateY(${translateY}px)`,
        zIndex: 40,
      }}
    >
      <div
        style={{
          fontFamily: FONTS.mono,
          fontSize: 14,
          fontWeight: 600,
          letterSpacing: "0.09em",
          textTransform: "uppercase",
          color: COLORS.ribbon,
          backgroundColor: COLORS.ribbonWash,
          padding: "5px 14px",
          borderRadius: 999,
          marginBottom: 14,
        }}
      >
        {eyebrow}
      </div>
      <div
        style={{
          fontFamily: FONTS.serif,
          fontSize: 60,
          lineHeight: 1.06,
          letterSpacing: "-0.02em",
          color: COLORS.ink,
        }}
      >
        {headline}
      </div>
    </div>
  );
};

export const AgentMarksHero: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Scene boundaries (30fps, 1080 frames = 36s):
  // S1: 0 - 150 (0-5s)
  // S2: 150 - 330 (5-11s)
  // S3: 330 - 540 (11-18s)
  // S4: 540 - 690 (18-23s)
  // S5: 690 - 900 (23-30s)
  // S6: 900 - 1005 (30-33.5s)
  // S7: 1005 - 1080 (33.5-36s)

  // --- Scene Visibility Envelopes ---
  const chromeMainVisible =
    interpolate(frame, [0, 18], [0, 1], clamp) * interpolate(frame, [318, 336], [1, 0], clamp);

  const oauthVisible =
    interpolate(frame, [328, 346], [0, 1], clamp) * interpolate(frame, [526, 544], [1, 0], clamp);

  const splitVisible =
    interpolate(frame, [536, 554], [0, 1], clamp) * interpolate(frame, [680, 698], [1, 0], clamp);

  const reviewAndTidyVisible =
    interpolate(frame, [688, 706], [0, 1], clamp) * interpolate(frame, [992, 1012], [1, 0], clamp);

  const endCardVisible = interpolate(frame, [1004, 1026], [0, 1], clamp);

  // --- S1 & S2 Chrome Animation ---
  const s1Scale = interpolate(frame, [0, 150], [0.97, 1.0], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });

  // Side panel opens at f=184 after cursor clicks toolbar icon
  const sidePanelOpen = spring({
    frame: Math.max(0, frame - 184),
    fps,
    config: { damping: 24, stiffness: 150, mass: 0.9 },
  });

  // Subtle camera pan towards the right side panel in Scene 2
  const s2CameraX = interpolate(frame, [186, 232], [0, -54], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s2CameraScale = interpolate(frame, [186, 232], [1, 1.05], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });

  // Expiry timer in Scene 2
  const expiryFraction = interpolate(frame, [185, 330], [0.94, 0.78], clamp);
  const expirySec = Math.max(41, Math.round(interpolate(frame, [185, 330], [56, 48], clamp)));

  // Cursor in Scene 2 (clicks toolbar AgentMarks icon at x=1572, y=282)
  const s2CursorOpacity =
    interpolate(frame, [154, 162], [0, 1], clamp) * interpolate(frame, [202, 214], [1, 0], clamp);
  const s2CursorX = interpolate(frame, [154, 178], [1220, 1580], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s2CursorY = interpolate(frame, [154, 178], [480, 286], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s2ClickProgress = interpolate(frame, [179, 192], [0, 1], clamp);

  // --- S3 OAuth Authorize Modal Animation ---
  const oauthEntry = spring({
    frame: Math.max(0, frame - 332),
    fps,
    config: { damping: 22, stiffness: 140 },
  });
  const typedDigits = Math.floor(interpolate(frame, [362, 426], [0, 6.99], clamp));
  const s3CursorOpacity =
    interpolate(frame, [430, 438], [0, 1], clamp) * interpolate(frame, [478, 490], [1, 0], clamp);
  const s3CursorX = interpolate(frame, [430, 452], [1160, 868], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s3CursorY = interpolate(frame, [430, 452], [860, 742], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s3ClickProgress = interpolate(frame, [453, 466], [0, 1], clamp);
  const allowPressed =
    frame >= 453 && frame <= 461 ? interpolate(frame, [453, 457, 461], [0, 1, 0], clamp) : 0;
  const confirmedProgress = interpolate(frame, [464, 474], [0, 1], clamp);

  // --- S4 Split Claude + Chrome ---
  const toolStep = frame < 572 ? 0 : frame < 606 ? 1 : frame < 640 ? 2 : 3;
  const splitEntry = spring({
    frame: Math.max(0, frame - 540),
    fps,
    config: { damping: 24, stiffness: 145 },
  });

  // --- S5 Review Plan & S6 Instant Tidiness ---
  // Focus zoom onto Side Panel during S5 (f=695..895), then pull smoothly back in S6 (f=895..930)
  const focusProgress =
    interpolate(frame, [694, 730], [0, 1], {
      ...clamp,
      easing: Easing.out(Easing.cubic),
    }) *
    interpolate(frame, [890, 926], [1, 0], {
      ...clamp,
      easing: Easing.inOut(Easing.cubic),
    });

  const s5CameraScale = interpolate(focusProgress, [0, 1], [1.0, 1.035]);
  const s5CameraX = interpolate(focusProgress, [0, 1], [0, -145]);
  const s5CameraY = interpolate(focusProgress, [0, 1], [0, 48]);

  const diffRevealProgress = interpolate(frame, [714, 795], [0, 1], clamp);

  // Cursor clicks Approve & Apply in Scene 5
  const s5CursorOpacity =
    interpolate(frame, [826, 836], [0, 1], clamp) * interpolate(frame, [886, 898], [1, 0], clamp);
  const s5CursorX = interpolate(frame, [826, 858], [1080, 1254], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s5CursorY = interpolate(frame, [826, 858], [680, 1020], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const s5ClickProgress = interpolate(frame, [860, 874], [0, 1], clamp);
  const approvePressed =
    frame >= 860 && frame <= 869 ? interpolate(frame, [860, 864, 869], [0, 1, 0], clamp) : 0;

  const isApplied = frame >= 878;
  const reviewPanelMode: SidePanelMode = isApplied ? "applied" : "plan";

  const tidyProgress = spring({
    frame: Math.max(0, frame - 898),
    fps,
    config: { damping: 20, stiffness: 135 },
  });

  const toastEntry = spring({
    frame: Math.max(0, frame - 922),
    fps,
    config: { damping: 18, stiffness: 160 },
  });

  // --- Scene Captions ---
  const cap1 =
    interpolate(frame, [6, 22], [0, 1], clamp) * interpolate(frame, [136, 150], [1, 0], clamp);
  const cap2 =
    interpolate(frame, [154, 170], [0, 1], clamp) * interpolate(frame, [316, 330], [1, 0], clamp);
  const cap3 =
    interpolate(frame, [336, 352], [0, 1], clamp) * interpolate(frame, [524, 538], [1, 0], clamp);
  const cap4 =
    interpolate(frame, [544, 560], [0, 1], clamp) * interpolate(frame, [676, 690], [1, 0], clamp);
  const cap5 =
    interpolate(frame, [696, 712], [0, 1], clamp) * interpolate(frame, [886, 900], [1, 0], clamp);
  const cap6 =
    interpolate(frame, [904, 920], [0, 1], clamp) * interpolate(frame, [992, 1006], [1, 0], clamp);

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
      {/* Subtle Architectural Hairline Grid Backdrop */}
      <div
        style={{
          position: "absolute",
          inset: 28,
          borderRadius: 24,
          border: `1px solid ${COLORS.border}`,
          pointerEvents: "none",
        }}
      />

      {/* Top Editorial Captions */}
      <EditorialCaption
        eyebrow="The Everyday Mess"
        headline={
          <>
            342 bookmarks.{" "}
            <span style={{ fontStyle: "italic", color: COLORS.ribbon }}>Zero desire</span> to sort
            them.
          </>
        }
        opacity={cap1}
        translateY={(1 - cap1) * 10}
      />
      <EditorialCaption
        eyebrow="Step 01 · Open AgentMarks"
        headline={
          <>
            Install the extension. Get a <span style={{ fontStyle: "italic" }}>6-digit code.</span>
          </>
        }
        opacity={cap2}
        translateY={(1 - cap2) * 10}
      />
      <EditorialCaption
        eyebrow="Step 02 · Connect Claude"
        headline={
          confirmedProgress > 0.5 ? (
            <>
              Claude connected —{" "}
              <span style={{ fontStyle: "italic", color: COLORS.sage }}>
                no account, no config file.
              </span>
            </>
          ) : (
            <>
              Paste the URL. Enter your <span style={{ fontStyle: "italic" }}>6-digit code.</span>
            </>
          )
        }
        opacity={cap3}
        translateY={(1 - cap3) * 10}
      />
      <EditorialCaption
        eyebrow="Step 03 · Just Ask"
        headline={
          <>
            Ask Claude in <span style={{ fontStyle: "italic" }}>plain English.</span>
          </>
        }
        opacity={cap4}
        translateY={(1 - cap4) * 10}
      />
      <EditorialCaption
        eyebrow="Human-in-the-Loop Safety"
        headline={
          <>
            Your agent proposes.{" "}
            <span style={{ fontStyle: "italic", color: COLORS.ribbon }}>You decide.</span>
          </>
        }
        opacity={cap5}
        translateY={(1 - cap5) * 10}
      />
      <EditorialCaption
        eyebrow="Instant Tidiness"
        headline={
          <>
            4 calm folders.{" "}
            <span style={{ fontStyle: "italic", color: COLORS.sage }}>1-click Undo ready.</span>
          </>
        }
        opacity={cap6}
        translateY={(1 - cap6) * 10}
      />

      {/* SCENES 1 & 2: Main macOS Chrome Window (Chaotic -> Side Panel Pairing Code) */}
      {chromeMainVisible > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 150,
            opacity: chromeMainVisible,
            transform: `translateX(${s2CameraX}px) scale(${s1Scale * s2CameraScale})`,
          }}
        >
          <MacChromeWindow
            width={1420}
            height={780}
            tidyProgress={0}
            sidePanelProgress={sidePanelOpen}
            sidePanelMode="pair"
            expiryFraction={expiryFraction}
            expiryText={`4:${expirySec}`}
          />
        </div>
      )}

      {s2CursorOpacity > 0.01 && (
        <AnimatedCursor
          x={s2CursorX}
          y={s2CursorY}
          opacity={s2CursorOpacity}
          clickProgress={s2ClickProgress}
        />
      )}

      {/* SCENE 3: Claude Connector OAuth 6-Digit Modal */}
      {oauthVisible > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 146,
            opacity: oauthVisible,
            transform: `translateY(${(1 - oauthEntry) * 28}px) scale(${0.96 + oauthEntry * 0.04})`,
          }}
        >
          <ClaudeConnectorModal
            typedDigits={typedDigits}
            allowPressed={allowPressed}
            confirmedProgress={confirmedProgress}
            width={680}
          />
        </div>
      )}

      {s3CursorOpacity > 0.01 && (
        <AnimatedCursor
          x={s3CursorX}
          y={s3CursorY}
          opacity={s3CursorOpacity}
          clickProgress={s3ClickProgress}
        />
      )}

      {/* SCENE 4: Split View — Claude Chat (Left) + Chrome with Badge (Right) */}
      {splitVisible > 0.01 && (
        <div
          style={{
            position: "absolute",
            left: 96,
            right: 96,
            top: 222,
            bottom: 72,
            display: "grid",
            gridTemplateColumns: "0.95fr 1.25fr",
            gap: 28,
            opacity: splitVisible,
            transform: `translateY(${(1 - splitEntry) * 24}px)`,
          }}
        >
          <ClaudeChatSplit toolStep={toolStep} />
          <div style={{ display: "flex", alignItems: "stretch" }}>
            <MacChromeWindow
              width={935}
              height={786}
              tidyProgress={0}
              sidePanelProgress={0}
              pendingBadge={toolStep >= 3}
            />
          </div>
        </div>
      )}

      {/* SCENES 5 & 6: Plan Diff Review in Chrome Side Panel -> Tidy 4 Folders + Undo Toast */}
      {reviewAndTidyVisible > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            paddingTop: 150,
            opacity: reviewAndTidyVisible,
            transform: `translate(${s5CameraX}px, ${s5CameraY}px) scale(${s5CameraScale})`,
            transformOrigin: "center center",
          }}
        >
          <MacChromeWindow
            width={1420}
            height={780}
            tidyProgress={tidyProgress}
            sidePanelProgress={1}
            sidePanelMode={reviewPanelMode}
            diffRevealProgress={diffRevealProgress}
            approvePressed={approvePressed}
          />
        </div>
      )}

      {s5CursorOpacity > 0.01 && (
        <AnimatedCursor
          x={s5CursorX}
          y={s5CursorY}
          opacity={s5CursorOpacity}
          clickProgress={s5ClickProgress}
        />
      )}

      {/* Scene 6 Floating Undo Toast */}
      {frame >= 918 && frame <= 1008 && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 58,
            display: "flex",
            justifyContent: "center",
            zIndex: 60,
          }}
        >
          <ToastBanner
            title="Applied · 1-click Undo ready"
            actionLabel="Undo"
            opacity={toastEntry * interpolate(frame, [990, 1006], [1, 0], clamp)}
            translateY={(1 - toastEntry) * 24}
          />
        </div>
      )}

      {/* SCENE 7: Clean Editorial End Card */}
      {endCardVisible > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            width: "100%",
            height: "100%",
            backgroundColor: COLORS.canvas,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            textAlign: "center",
            gap: 28,
            opacity: endCardVisible,
            zIndex: 70,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              transform: `scale(${0.92 + endCardVisible * 0.08})`,
            }}
          >
            <BrandMark size={64} />
            <span
              style={{
                fontFamily: FONTS.sans,
                fontSize: 40,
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
              fontSize: 82,
              lineHeight: 1.04,
              letterSpacing: "-0.025em",
              maxWidth: 1120,
              color: COLORS.ink,
            }}
          >
            Give your AI agent{" "}
            <span style={{ fontStyle: "italic", color: COLORS.ribbon }}>hands</span> for your
            bookmarks.
          </div>

          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 12,
              padding: "13px 26px",
              borderRadius: 999,
              backgroundColor: COLORS.ink,
              color: "#FFFFFF",
              fontFamily: FONTS.mono,
              fontSize: 22,
              fontWeight: 500,
              marginTop: 8,
            }}
          >
            <span>becomeopc.com/agentmarks</span>
          </div>

          <div
            style={{
              fontFamily: FONTS.sans,
              fontSize: 17,
              color: COLORS.inkSubtle,
              letterSpacing: "0.02em",
              marginTop: 12,
            }}
          >
            A BecomeOPC product · Remote MCP for Chrome Bookmarks
          </div>
        </div>
      )}
    </div>
  );
};

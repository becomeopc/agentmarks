import type React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { COLORS, FONTS } from "../styles/tokens";

export interface SubtitleCue {
  from: number;
  to: number;
  tag?: string;
  zh: string;
  en: string;
  accent?: "ribbon" | "sage" | "amber";
}

interface SubtitleDockProps {
  cues: readonly SubtitleCue[];
  bottom?: number;
}

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const SubtitleDock: React.FC<SubtitleDockProps> = ({ cues, bottom = 144 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const active = cues.find((c) => frame >= c.from && frame < c.to);
  if (!active) return null;

  const localFrame = frame - active.from;
  const remaining = active.to - frame;

  const enter = spring({
    frame: localFrame,
    fps,
    config: { damping: 22, stiffness: 210, mass: 0.7 },
  });
  const exit = interpolate(remaining, [0, 8], [0, 1], clamp);
  const opacity = Math.min(enter, exit);
  const translateY = (1 - enter) * 14 + (1 - exit) * -6;
  const cueProgress = interpolate(frame, [active.from, active.to], [0, 1], clamp);

  const accentColor =
    active.accent === "sage" ? "#4ADE80" : active.accent === "amber" ? "#FBBF24" : COLORS.ribbon;

  return (
    <div
      style={{
        position: "absolute",
        left: 56,
        right: 56,
        bottom,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        zIndex: 80,
        opacity,
        transform: `translateY(${translateY}px)`,
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 968,
          backgroundColor: "rgba(23, 22, 20, 0.92)",
          border: "1px solid rgba(255, 255, 255, 0.12)",
          borderRadius: 24,
          padding: "22px 30px 18px",
          boxShadow: "0 20px 44px rgba(23, 22, 20, 0.24), 0 4px 12px rgba(23, 22, 20, 0.14)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: 8,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          {active.tag && (
            <span
              style={{
                fontFamily: FONTS.mono,
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: accentColor,
                backgroundColor: "rgba(255, 255, 255, 0.08)",
                padding: "4px 11px",
                borderRadius: 999,
              }}
            >
              {active.tag}
            </span>
          )}
          <span
            style={{
              fontFamily:
                '"PingFang SC", "Noto Sans SC", "Hiragino Sans GB", "Inter", -apple-system, sans-serif',
              fontSize: 31,
              fontWeight: 600,
              lineHeight: 1.32,
              letterSpacing: "-0.01em",
              color: "#FAF8F4",
            }}
          >
            {active.zh}
          </span>
        </div>

        <div
          style={{
            fontFamily: FONTS.sans,
            fontSize: 19,
            fontWeight: 500,
            lineHeight: 1.35,
            color: "rgba(247, 245, 240, 0.72)",
            letterSpacing: "-0.005em",
          }}
        >
          {active.en}
        </div>

        {/* Crisp cue progress bar at bottom edge */}
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            height: 3,
            backgroundColor: "rgba(255, 255, 255, 0.08)",
          }}
        >
          <div
            style={{
              width: `${cueProgress * 100}%`,
              height: "100%",
              backgroundColor: accentColor,
            }}
          />
        </div>
      </div>
    </div>
  );
};

import type React from "react";
import { COLORS } from "../styles/tokens";

interface AnimatedCursorProps {
  x: number;
  y: number;
  opacity?: number;
  clickProgress?: number; // 0 = idle, 0..1 = click animation
  scale?: number;
}

export const AnimatedCursor: React.FC<AnimatedCursorProps> = ({
  x,
  y,
  opacity = 1,
  clickProgress = 0,
  scale = 1,
}) => {
  if (opacity <= 0.01) return null;

  const isPressing = clickProgress > 0 && clickProgress < 0.45;
  const pressScale = isPressing ? 0.88 : 1;
  const rippleScale = 0.4 + clickProgress * 1.9;
  const rippleOpacity =
    clickProgress > 0 && clickProgress < 1 ? Math.max(0, 1 - clickProgress) * 0.55 : 0;

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        opacity,
        pointerEvents: "none",
        zIndex: 80,
        transform: `translate(-4px, -3px) scale(${scale * pressScale})`,
        transformOrigin: "4px 3px",
      }}
    >
      {rippleOpacity > 0.01 && (
        <div
          style={{
            position: "absolute",
            left: -18,
            top: -18,
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: `2.5px solid ${COLORS.ribbon}`,
            opacity: rippleOpacity,
            transform: `scale(${rippleScale})`,
          }}
        />
      )}
      <svg
        width="30"
        height="34"
        viewBox="0 0 30 34"
        fill="none"
        style={{
          filter: "drop-shadow(0 5px 10px rgba(23, 22, 20, 0.28))",
        }}
      >
        <path
          d="M4.2 2.4L24.8 18.2L15.4 19.6L19.4 28.8L15.2 30.6L11.2 21.4L4.2 27.6V2.4Z"
          fill={COLORS.ink}
          stroke="#FFFFFF"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
};

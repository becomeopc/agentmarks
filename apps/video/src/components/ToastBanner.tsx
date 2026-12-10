import type React from "react";
import { COLORS, FONTS, SHADOWS } from "../styles/tokens";

interface ToastBannerProps {
  title?: string;
  actionLabel?: string;
  opacity?: number;
  translateY?: number;
  compact?: boolean;
}

export const ToastBanner: React.FC<ToastBannerProps> = ({
  title = "Applied · 1-click Undo ready",
  actionLabel = "Undo",
  opacity = 1,
  translateY = 0,
  compact = false,
}) => {
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: compact ? 14 : 16,
        padding: compact ? "14px 18px 14px 20px" : "15px 20px 15px 22px",
        borderRadius: 999,
        backgroundColor: COLORS.ink,
        color: "#FFFFFF",
        boxShadow: SHADOWS.toast,
        opacity,
        transform: `translateY(${translateY}px)`,
        fontFamily: FONTS.sans,
      }}
    >
      <span
        style={{
          width: 10,
          height: 10,
          borderRadius: "50%",
          backgroundColor: "#4ADE80",
          boxShadow: "0 0 0 4px rgba(74, 222, 128, 0.18)",
          flexShrink: 0,
        }}
      />
      <span
        style={{
          fontSize: compact ? 20 : 18,
          fontWeight: 500,
          letterSpacing: "-0.01em",
          whiteSpace: "nowrap",
        }}
      >
        {title}
      </span>
      <span
        style={{
          padding: compact ? "6px 14px" : "6px 13px",
          borderRadius: 999,
          backgroundColor: "rgba(255, 255, 255, 0.14)",
          border: "1px solid rgba(255, 255, 255, 0.18)",
          fontSize: compact ? 16 : 14,
          fontWeight: 600,
          color: "#FFFFFF",
          letterSpacing: "0.01em",
        }}
      >
        {actionLabel}
      </span>
    </div>
  );
};

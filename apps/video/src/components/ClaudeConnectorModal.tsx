import React from "react";
import { COLORS, FONTS, SHADOWS } from "../styles/tokens";
import { BrandMark } from "./BrandMark";

interface ClaudeConnectorModalProps {
  typedDigits: number; // 0..6
  allowPressed?: number; // 0..1
  confirmedProgress?: number; // 0..1
  width?: number;
}

const CODE_DIGITS = ["4", "8", "2", "9", "1", "7"];

const ClaudeMark: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <div
    style={{
      width: size,
      height: size,
      borderRadius: 9,
      backgroundColor: "#F3E5D8",
      border: "1px solid rgba(184, 107, 17, 0.22)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <svg width={size * 0.6} height={size * 0.6} viewBox="0 0 24 24" fill="none">
      <path
        d="M12 2V22M2 12H22M4.93 4.93L19.07 19.07M19.07 4.93L4.93 19.07"
        stroke="#C46233"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  </div>
);

export const ClaudeConnectorModal: React.FC<ClaudeConnectorModalProps> = ({
  typedDigits,
  allowPressed = 0,
  confirmedProgress = 0,
  width = 640,
}) => {
  const isConfirmed = confirmedProgress > 0.5;

  return (
    <div
      style={{
        width,
        backgroundColor: COLORS.surface,
        borderRadius: 20,
        boxShadow: SHADOWS.window,
        overflow: "hidden",
        fontFamily: FONTS.sans,
        color: COLORS.ink,
      }}
    >
      {/* OAuth Browser Address Bar */}
      <div
        style={{
          height: 46,
          backgroundColor: COLORS.linen,
          borderBottom: `1px solid ${COLORS.border}`,
          padding: "0 18px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", gap: 7 }}>
          <span
            style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#FF5F57" }}
          />
          <span
            style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#FEBC2E" }}
          />
          <span
            style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#28C840" }}
          />
        </div>
        <div
          style={{
            padding: "5px 14px",
            borderRadius: 999,
            backgroundColor: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            fontFamily: FONTS.mono,
            fontSize: 12.5,
            color: COLORS.inkSecondary,
            display: "flex",
            alignItems: "center",
            gap: 7,
          }}
        >
          <span style={{ color: COLORS.sage }}>🔒</span>
          <span>becomeopc.com/agentmarks/oauth/authorize</span>
        </div>
        <div style={{ width: 42 }} />
      </div>

      {/* Modal Body */}
      <div style={{ padding: "34px 40px 36px" }}>
        {!isConfirmed ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Lockup */}
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <ClaudeMark size={40} />
              <span
                style={{
                  fontFamily: FONTS.mono,
                  fontSize: 18,
                  color: COLORS.inkSubtle,
                }}
              >
                ⇄
              </span>
              <BrandMark size={40} />
              <span
                style={{
                  marginLeft: "auto",
                  fontFamily: FONTS.mono,
                  fontSize: 11.5,
                  color: COLORS.inkSubtle,
                  backgroundColor: COLORS.canvas,
                  padding: "4px 10px",
                  borderRadius: 999,
                  border: `1px solid ${COLORS.border}`,
                }}
              >
                OAuth 2.1 · PKCE
              </span>
            </div>

            <div>
              <div
                style={{
                  fontFamily: FONTS.serif,
                  fontSize: 36,
                  lineHeight: 1.08,
                  letterSpacing: "-0.02em",
                }}
              >
                Connect Claude to your Chrome bookmarks
              </div>
              <div
                style={{
                  fontSize: 15.5,
                  color: COLORS.inkSecondary,
                  marginTop: 8,
                }}
              >
                Enter the 6-digit code shown in your AgentMarks Side Panel.
              </div>
            </div>

            {/* 6-digit OAuth inputs */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 10,
                padding: "8px 0",
              }}
            >
              {CODE_DIGITS.map((digit, index) => {
                const isFilled = index < typedDigits;
                const isActive = index === typedDigits && typedDigits < 6;
                return (
                  <React.Fragment key={index}>
                    {index === 3 && (
                      <span
                        style={{
                          fontFamily: FONTS.mono,
                          fontSize: 28,
                          color: COLORS.ribbon,
                          fontWeight: 600,
                          padding: "0 4px",
                        }}
                      >
                        ·
                      </span>
                    )}
                    <div
                      style={{
                        width: 68,
                        height: 78,
                        borderRadius: 12,
                        backgroundColor: isFilled ? COLORS.canvas : COLORS.surface,
                        border: isActive
                          ? `2px solid ${COLORS.ribbon}`
                          : isFilled
                            ? `1.5px solid ${COLORS.ink}`
                            : `1.5px solid ${COLORS.borderStrong}`,
                        boxShadow: isActive ? `0 0 0 4px ${COLORS.ribbonWash}` : "none",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontFamily: FONTS.mono,
                        fontSize: 34,
                        fontWeight: 600,
                        color: COLORS.ink,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {isFilled ? digit : ""}
                    </div>
                  </React.Fragment>
                );
              })}
            </div>

            {/* Permissions summary */}
            <div
              style={{
                backgroundColor: COLORS.canvas,
                border: `1px solid ${COLORS.border}`,
                borderRadius: 12,
                padding: "14px 16px",
                display: "flex",
                flexDirection: "column",
                gap: 7,
                fontSize: 13.5,
                color: COLORS.inkSecondary,
              }}
            >
              <div>
                <span style={{ color: COLORS.sage, fontWeight: 700 }}>✓ </span>
                Read &amp; search non-private Chrome bookmarks
              </div>
              <div>
                <span style={{ color: COLORS.sage, fontWeight: 700 }}>✓ </span>
                Bulk moves &amp; deletions always pause for your approval in Chrome
              </div>
              <div>
                <span style={{ color: COLORS.sage, fontWeight: 700 }}>✓ </span>
                Zero bookmark data stored on servers
              </div>
            </div>

            {/* Buttons */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1.6fr 1fr",
                gap: 12,
              }}
            >
              <div
                style={{
                  backgroundColor: COLORS.ink,
                  color: "#FFFFFF",
                  borderRadius: 11,
                  padding: "15px 20px",
                  textAlign: "center",
                  fontSize: 16,
                  fontWeight: 600,
                  transform: `scale(${1 - allowPressed * 0.04})`,
                  boxShadow:
                    allowPressed > 0
                      ? `0 0 0 4px ${COLORS.ribbonWash}`
                      : "0 6px 16px rgba(23, 22, 20, 0.16)",
                }}
              >
                Allow
              </div>
              <div
                style={{
                  backgroundColor: COLORS.surface,
                  color: COLORS.inkSecondary,
                  border: `1px solid ${COLORS.borderStrong}`,
                  borderRadius: 11,
                  padding: "15px 20px",
                  textAlign: "center",
                  fontSize: 15.5,
                  fontWeight: 500,
                }}
              >
                Cancel
              </div>
            </div>
          </div>
        ) : (
          <div
            style={{
              padding: "36px 16px",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              textAlign: "center",
              gap: 18,
            }}
          >
            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: "50%",
                backgroundColor: COLORS.sageWash,
                border: `2px solid rgba(31, 122, 77, 0.28)`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: COLORS.sage,
                fontSize: 34,
                fontWeight: 700,
              }}
            >
              ✓
            </div>
            <div
              style={{
                fontFamily: FONTS.serif,
                fontSize: 40,
                lineHeight: 1.08,
                letterSpacing: "-0.02em",
              }}
            >
              Claude connected
            </div>
            <div
              style={{
                fontSize: 17,
                color: COLORS.inkSecondary,
                maxWidth: 420,
              }}
            >
              No account, no config file. You can revoke access anytime from the AgentMarks Side
              Panel.
            </div>
            <div
              style={{
                marginTop: 6,
                padding: "7px 14px",
                borderRadius: 999,
                backgroundColor: COLORS.canvas,
                border: `1px solid ${COLORS.border}`,
                fontFamily: FONTS.mono,
                fontSize: 12.5,
                color: COLORS.inkSecondary,
              }}
            >
              MCP endpoint active · 13 bookmark tools ready
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

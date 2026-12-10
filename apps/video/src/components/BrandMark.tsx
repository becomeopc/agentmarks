import type React from "react";
import { COLORS } from "../styles/tokens";

interface BrandMarkProps {
  size?: number;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 28 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      style={{ display: "block", flexShrink: 0 }}
    >
      <rect width="32" height="32" rx="8" fill={COLORS.ribbonWash} />
      <path
        d="M9.5 6.5C9.5 5.67157 10.1716 5 11 5H21C21.8284 5 22.5 5.67157 22.5 6.5V26.2C22.5 26.826 21.8058 27.2028 21.2804 26.8623L16 23.44L10.7196 26.8623C10.1942 27.2028 9.5 26.826 9.5 26.2V6.5Z"
        fill={COLORS.ribbon}
      />
      <path
        d="M12.75 9.5H19.25"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.82"
      />
      <path
        d="M12.75 13H17.25"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.56"
      />
    </svg>
  );
};

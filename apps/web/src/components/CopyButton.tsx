import { Check, Copy } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";

interface CopyButtonProps {
  text: string;
  label: string;
  copiedLabel?: string;
  variant?: "primary" | "secondary" | "dark";
  size?: "md" | "sm";
  className?: string;
}

const VARIANT_CLASSES = {
  primary:
    "bg-ink text-white border-transparent shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26]",
  secondary: "bg-surface text-ink border-ink/16 hover:border-ink/30 hover:bg-[#fcfbf9]",
  dark: "bg-surface/10 text-[#f4f1ea] border-white/15 hover:bg-surface/16 hover:border-white/25",
} as const;

const SIZE_CLASSES = {
  md: "px-[18px] py-[11px] text-[14.5px] rounded-[10px]",
  sm: "px-3.5 py-2 text-[13.5px] rounded-[9px]",
} as const;

export const CopyButton: React.FC<CopyButtonProps> = ({
  text,
  label,
  copiedLabel = "Copied!",
  variant = "secondary",
  size = "md",
  className = "",
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.setAttribute("readonly", "");
      textarea.style.position = "absolute";
      textarea.style.left = "-9999px";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-live="polite"
      className={`inline-flex items-center justify-center gap-2 font-medium tracking-[-0.01em] border cursor-pointer whitespace-nowrap transition-[transform,background-color,border-color,box-shadow] duration-150 ease-[var(--ease-snap)] active:scale-[0.98] ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
    >
      {copied ? (
        <Check className="w-3.5 h-3.5 shrink-0 text-sage" aria-hidden="true" />
      ) : (
        <Copy className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
      )}
      <span>{copied ? copiedLabel : label}</span>
    </button>
  );
};

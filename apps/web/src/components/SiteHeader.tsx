import { AGENTMARKS_CHROME_STORE_URL } from "@agentmarks/protocol";
import { ExternalLink } from "lucide-react";
import type React from "react";
import { BrandMark } from "./BrandMark";

interface SiteHeaderProps {
  currentPage: "home" | "privacy" | "install";
}

export const SiteHeader: React.FC<SiteHeaderProps> = ({ currentPage }) => {
  return (
    <header className="sticky top-0 z-50 bg-canvas/88 backdrop-blur-md border-b border-ink/9">
      <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7 flex items-center justify-between min-h-[58px] sm:min-h-[64px] gap-3 sm:gap-5">
        <a
          href="/agentmarks/"
          className="inline-flex items-center gap-2.5 font-semibold text-base tracking-[-0.02em] text-ink shrink-0"
          aria-label="AgentMarks Home"
        >
          <BrandMark size={26} />
          <span>AgentMarks</span>
        </a>

        <nav
          className="hidden sm:flex items-center gap-7 text-sm text-ink-secondary"
          aria-label="Primary"
        >
          <a
            href="/agentmarks/#how-it-works"
            className="transition-colors duration-150 hover:text-ink"
          >
            How it works
          </a>
          <a href="/agentmarks/#safety" className="transition-colors duration-150 hover:text-ink">
            Safety
          </a>
          <a
            href="/agentmarks/privacy/"
            aria-current={currentPage === "privacy" ? "page" : undefined}
            className={`transition-colors duration-150 hover:text-ink ${
              currentPage === "privacy" ? "text-ink font-medium" : ""
            }`}
          >
            Privacy
          </a>
          <a
            href="/agentmarks/install/"
            aria-current={currentPage === "install" ? "page" : undefined}
            className={`transition-colors duration-150 hover:text-ink ${
              currentPage === "install" ? "text-ink font-medium" : ""
            }`}
          >
            Install
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <a
            href={AGENTMARKS_CHROME_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-[9px] text-[13px] sm:text-[13.5px] font-medium tracking-[-0.01em] bg-ink text-white shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26] active:scale-[0.98] transition-[transform,background-color] duration-150 whitespace-nowrap"
          >
            <span>Install Extension</span>
            <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
          </a>
        </div>
      </div>

      <nav
        className="flex sm:hidden items-center gap-4 overflow-x-auto px-4 py-2 border-t border-ink/9 text-[13px] text-ink-secondary whitespace-nowrap"
        aria-label="Mobile navigation"
      >
        <a href="/agentmarks/#how-it-works" className="hover:text-ink">
          How it works
        </a>
        <a href="/agentmarks/#safety" className="hover:text-ink">
          Safety
        </a>
        <a
          href="/agentmarks/privacy/"
          aria-current={currentPage === "privacy" ? "page" : undefined}
          className={currentPage === "privacy" ? "text-ink font-medium" : "hover:text-ink"}
        >
          Privacy
        </a>
        <a
          href="/agentmarks/install/"
          aria-current={currentPage === "install" ? "page" : undefined}
          className={currentPage === "install" ? "text-ink font-medium" : "hover:text-ink"}
        >
          Install
        </a>
      </nav>
    </header>
  );
};

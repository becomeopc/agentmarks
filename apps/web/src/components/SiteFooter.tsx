import { AGENTMARKS_CHROME_STORE_URL } from "@agentmarks/protocol";
import { ExternalLink } from "lucide-react";
import type React from "react";
import { BrandMark } from "./BrandMark";

export const SiteFooter: React.FC = () => {
  return (
    <footer className="border-t border-ink/9 py-10 pb-14 bg-canvas">
      <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7 flex items-center justify-between gap-5 flex-wrap text-[13.5px] text-ink-secondary">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark size={22} />
          <span>
            <strong className="text-ink font-semibold">AgentMarks</strong>
            {" · "}
            <a
              href="https://becomeopc.com"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-[3px] hover:text-ink transition-colors"
            >
              A BecomeOPC product
            </a>
          </span>
        </div>

        <nav className="flex items-center gap-x-5 gap-y-2 flex-wrap" aria-label="Footer">
          <a href="/agentmarks/" className="hover:text-ink hover:underline underline-offset-4">
            Overview
          </a>
          <a
            href={AGENTMARKS_CHROME_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-ink hover:underline underline-offset-4"
          >
            <span>Chrome Web Store</span>
            <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
          </a>
          <a
            href="/agentmarks/install/"
            className="hover:text-ink hover:underline underline-offset-4"
          >
            Install Guide
          </a>
          <a
            href="/agentmarks/privacy/"
            className="hover:text-ink hover:underline underline-offset-4"
          >
            Privacy Commitment
          </a>
          <a
            href="https://github.com/becomeopc/agentmarks"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-ink hover:underline underline-offset-4"
          >
            <span>GitHub</span>
            <ExternalLink className="w-3 h-3 opacity-70" aria-hidden="true" />
          </a>
        </nav>
      </div>
    </footer>
  );
};

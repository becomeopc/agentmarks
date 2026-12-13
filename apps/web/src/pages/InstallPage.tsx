import { AGENTMARKS_CHROME_STORE_URL, AGENTMARKS_MCP_URL } from "@agentmarks/protocol";
import { Check, ExternalLink } from "lucide-react";
import type React from "react";
import { BrandMark } from "../components/BrandMark";
import { CopyButton } from "../components/CopyButton";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";

export const InstallPage: React.FC = () => {
  return (
    <>
      <SiteHeader currentPage="install" />

      <main>
        <section className="pt-9 pb-12 sm:pt-[68px] sm:pb-12">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Chrome Web Store · One-Click Install
            </div>
            <h1 className="font-serif font-normal text-[clamp(36px,9vw,48px)] sm:text-[clamp(40px,5.2vw,64px)] leading-[1.02] tracking-[-0.025em] mt-2 mb-0 max-w-[780px] text-ink">
              Install AgentMarks in Chrome in <span className="italic text-ribbon">one click.</span>
            </h1>
            <p className="text-[16.5px] leading-[1.62] text-ink-secondary mt-4 mb-0 max-w-[60ch]">
              AgentMarks is available on the Chrome Web Store. Click{" "}
              <strong className="text-ink">Add to Chrome</strong>, open the Side Panel for your
              6-digit pairing code, and connect Claude — no config files and no account required.
            </p>

            <div className="mt-7 flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-3">
              <a
                href={AGENTMARKS_CHROME_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[10px] text-[15px] font-medium tracking-[-0.01em] bg-ink text-white shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26] active:scale-[0.98] transition-[transform,background-color] duration-150 whitespace-nowrap"
              >
                <span>Add to Chrome — Free</span>
                <ExternalLink className="w-4 h-4 shrink-0 opacity-75" aria-hidden="true" />
              </a>
              <CopyButton
                text={AGENTMARKS_MCP_URL}
                label="Copy MCP URL"
                copiedLabel="Copied MCP URL!"
                className="w-full sm:w-auto"
              />
            </div>
          </div>
        </section>

        <section className="py-12 sm:py-14 border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            {/* Step 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-9 pb-9 items-center">
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  01 · ADD TO CHROME
                </span>
                <h2 className="text-[19px] font-semibold tracking-[-0.02em] mt-2 mb-0 text-ink">
                  Install from the Chrome Web Store
                </h2>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary mt-2.5 mb-0">
                  Open the{" "}
                  <a
                    href={AGENTMARKS_CHROME_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink font-medium underline underline-offset-[3px] hover:text-ribbon transition-colors"
                  >
                    AgentMarks Chrome Web Store listing
                  </a>{" "}
                  and click <strong className="text-ink">Add to Chrome</strong>. Chrome installs the
                  extension automatically in seconds.
                </p>
                <div className="mt-4">
                  <a
                    href={AGENTMARKS_CHROME_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[9px] text-[13.5px] font-medium tracking-[-0.01em] bg-ink text-white shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26] active:scale-[0.98] transition-[transform,background-color] duration-150 whitespace-nowrap"
                  >
                    <span>Add to Chrome</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  </a>
                </div>
              </div>

              <div
                className="min-w-0 bg-surface border border-ink/9 rounded-2xl p-[18px] shadow-[var(--shadow-soft)]"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-ink/9">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <BrandMark size={24} />
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-ink truncate">
                        AgentMarks — AI Bookmark Bridge
                      </div>
                      <div className="font-mono text-[11px] text-ink-subtle">
                        Chrome Web Store · Free
                      </div>
                    </div>
                  </div>
                  <span className="px-3 py-1.5 rounded-lg bg-ink text-white text-[12.5px] font-semibold whitespace-nowrap">
                    Add to Chrome
                  </span>
                </div>
                <div className="pt-3 flex items-center justify-between gap-2 flex-wrap text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5 text-sage font-semibold">
                    <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                    <span>Manifest V3 · Local-first</span>
                  </span>
                  <span className="font-mono text-[11.5px] text-ink-subtle">v0.1.0</span>
                </div>
              </div>
            </div>

            {/* Step 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-9 py-9 border-t border-ink/9 items-center">
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  02 · PIN &amp; OPEN THE SIDE PANEL
                </span>
                <h2 className="text-[19px] font-semibold tracking-[-0.02em] mt-2 mb-0 text-ink">
                  Open the AgentMarks Side Panel
                </h2>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary mt-2.5 mb-0">
                  Pin <strong className="text-ink">AgentMarks</strong> to your Chrome toolbar and
                  click it to open the Side Panel. You will see a green{" "}
                  <strong className="text-ink">Connected</strong> pill and your fresh, single-use
                  6-digit pairing code (valid for 5 minutes).
                </p>
              </div>

              <div
                className="min-w-0 bg-surface border border-ink/9 rounded-2xl p-[18px] shadow-[var(--shadow-soft)]"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-ink/9">
                  <div className="flex items-center gap-2">
                    <BrandMark size={22} />
                    <strong className="text-sm text-ink">AgentMarks</strong>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-sage/10 text-sage">
                    <span className="w-1.5 h-1.5 rounded-full bg-sage" />
                    Connected
                  </span>
                </div>
                <div className="font-mono tabular-nums text-center text-2xl font-semibold tracking-[0.14em] pt-4 pb-1.5 text-ink">
                  482 · 917
                </div>
                <div className="text-center text-xs text-ink-subtle">
                  Fresh single-use code · Expires in 5 minutes
                </div>
              </div>
            </div>

            {/* Step 3 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-9 py-9 border-t border-ink/9 items-center">
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  03 · CONNECT CLAUDE
                </span>
                <h2 className="text-[19px] font-semibold tracking-[-0.02em] mt-2 mb-0 text-ink">
                  Add AgentMarks as a Custom Connector
                </h2>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary mt-2.5 mb-0">
                  In Claude (Web or Desktop), open{" "}
                  <strong className="text-ink">Settings → Connectors → Add custom connector</strong>
                  , paste the MCP URL below, enter your 6-digit code on the authorize screen, and
                  click <strong className="text-ink">Allow</strong>.
                </p>
                <div className="mt-4">
                  <CopyButton
                    text={AGENTMARKS_MCP_URL}
                    label="Copy MCP URL"
                    copiedLabel="Copied MCP URL!"
                    variant="primary"
                    size="sm"
                  />
                </div>
              </div>

              <div
                className="min-w-0 bg-surface border border-ink/9 rounded-2xl p-[18px] shadow-[var(--shadow-soft)]"
                aria-hidden="true"
              >
                <div className="text-[12.5px] font-semibold mb-2 text-ink-secondary">
                  Claude · Add Custom Connector
                </div>
                <div className="font-mono px-3 py-2.5 rounded-[9px] bg-canvas border border-ink/16 text-[12.5px] text-ink break-all">
                  {AGENTMARKS_MCP_URL}
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 flex-wrap text-[12.5px] text-sage font-semibold">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                    <span>OAuth 2.1 + PKCE auto-discovered</span>
                  </span>
                  <span>13 tools ready</span>
                </div>
              </div>
            </div>

            <p className="pt-7 mt-2 border-t border-ink/9 text-[13.5px] leading-[1.6] text-ink-subtle mb-0">
              <strong className="text-ink-secondary font-medium">For developers (optional):</strong>{" "}
              To build from source instead, run{" "}
              <code className="font-mono text-xs text-ink-secondary">
                bun install &amp;&amp; bun run build:extension
              </code>{" "}
              from the{" "}
              <a
                href="https://github.com/becomeopc/agentmarks"
                target="_blank"
                rel="noopener noreferrer"
                className="text-ink-secondary underline underline-offset-[3px] hover:text-ink transition-colors"
              >
                GitHub repository
              </a>{" "}
              and load{" "}
              <code className="font-mono text-xs text-ink-secondary">apps/extension/dist</code> via{" "}
              <code className="font-mono text-xs text-ink-secondary">chrome://extensions</code>{" "}
              (Developer mode → Load unpacked).
            </p>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
};

import { AGENTMARKS_CHROME_STORE_URL, AGENTMARKS_MCP_URL } from "@agentmarks/protocol";
import { Check, ExternalLink, Folder, FolderOpen, Info, Terminal } from "lucide-react";
import type React from "react";
import { BrandMark } from "../components/BrandMark";
import { CopyButton } from "../components/CopyButton";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";

const BUILD_COMMANDS = `git clone https://github.com/becomeopc/agentmarks.git
cd agentmarks
bun install
bun run build:extension`;

export const InstallPage: React.FC = () => {
  return (
    <>
      <SiteHeader currentPage="install" />

      <main>
        <section className="pt-9 pb-12 sm:pt-[68px] sm:pb-12">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Chrome Extension Setup
            </div>
            <h1 className="font-serif font-normal text-[clamp(36px,9vw,48px)] sm:text-[clamp(40px,5.2vw,64px)] leading-[1.02] tracking-[-0.025em] mt-2 mb-0 max-w-[780px] text-ink">
              Install AgentMarks in Chrome in{" "}
              <span className="italic text-ribbon">60 seconds.</span>
            </h1>

            <div className="mt-7 flex flex-col sm:flex-row flex-wrap items-start sm:items-center gap-3">
              <a
                href={AGENTMARKS_CHROME_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[10px] text-[15px] font-medium tracking-[-0.01em] bg-ink text-white shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26] active:scale-[0.98] transition-[transform,background-color] duration-150 whitespace-nowrap"
              >
                <span>Add to Chrome — Chrome Web Store</span>
                <ExternalLink className="w-4 h-4 shrink-0 opacity-75" aria-hidden="true" />
              </a>
              <CopyButton
                text={AGENTMARKS_MCP_URL}
                label="Copy MCP URL"
                copiedLabel="Copied MCP URL!"
                className="w-full sm:w-auto"
              />
            </div>

            <div className="mt-6 max-w-[760px] bg-linen border border-ink/16 rounded-[14px] px-4 sm:px-5 py-4 flex items-start gap-3 text-[14.5px] text-ink-secondary">
              <Info className="w-[18px] h-[18px] text-ribbon shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <strong className="text-ink font-semibold">Prefer building from source?</strong> If
                the Chrome Web Store listing is still propagating or you want to inspect and run
                your own local build, follow the Developer Mode steps below.
              </div>
            </div>
          </div>
        </section>

        <section className="py-12 sm:py-14 border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Step 0 · Build the Extension Bundle
            </div>
            <h2 className="font-serif font-normal text-[clamp(26px,7vw,40px)] leading-[1.08] tracking-[-0.02em] m-0 text-ink">
              Clone and build{" "}
              <code className="font-mono text-[0.72em] break-words">apps/extension/dist</code>
            </h2>
            <p className="text-[16.5px] leading-[1.62] text-ink-secondary mt-3.5 mb-0 max-w-[60ch]">
              Requires{" "}
              <a
                href="https://bun.sh"
                target="_blank"
                rel="noreferrer"
                className="underline underline-offset-[3px] text-ink hover:text-ribbon transition-colors"
              >
                Bun
              </a>{" "}
              1.2+. This compiles the Manifest V3 Chrome extension locally on your machine.
            </p>

            <div className="mt-[22px] bg-[#1c1b19] text-[#f4f1ea] rounded-[14px] px-4 sm:px-5 py-[18px] font-mono text-[13px] leading-[1.65] overflow-x-auto max-w-full">
              <div className="flex items-center justify-between gap-2 flex-wrap mb-2.5 pb-2.5 border-b border-white/10 text-[#a6a095] text-xs">
                <span className="inline-flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Terminal · macOS / Linux / Windows</span>
                </span>
                <CopyButton
                  text={BUILD_COMMANDS}
                  label="Copy commands"
                  copiedLabel="Copied!"
                  variant="secondary"
                  size="sm"
                />
              </div>
              <pre className="m-0 overflow-x-auto">
                <code>{BUILD_COMMANDS}</code>
              </pre>
            </div>

            {/* Step 1 */}
            <div className="mt-11 grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-9 py-9 border-t border-ink/9 items-center">
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  01 · ENABLE DEVELOPER MODE
                </span>
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] mt-2 mb-0 text-ink">
                  Open <code className="font-mono break-all">chrome://extensions</code>
                </h3>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary mt-2.5 mb-0">
                  Paste <code className="font-mono break-all">chrome://extensions</code> into a new
                  Chrome tab and flip the <strong className="text-ink">Developer mode</strong>{" "}
                  toggle in the top-right corner.
                </p>
                <div className="mt-3.5">
                  <CopyButton
                    text="chrome://extensions"
                    label="Copy chrome://extensions"
                    variant="secondary"
                    size="sm"
                  />
                </div>
              </div>

              <div
                className="min-w-0 bg-surface border border-ink/9 rounded-2xl p-[18px] shadow-[var(--shadow-soft)]"
                aria-hidden="true"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap pb-3 border-b border-ink/9">
                  <span className="font-semibold text-sm text-ink">Extensions</span>
                  <div className="flex items-center gap-2.5">
                    <span className="text-[12.5px] text-ink-secondary">Developer mode</span>
                    <span className="w-[38px] h-[22px] rounded-full bg-ribbon inline-flex items-center justify-end p-[3px] shrink-0">
                      <span className="w-4 h-4 rounded-full bg-white" />
                    </span>
                  </div>
                </div>
                <div className="flex gap-2 flex-wrap pt-3.5">
                  <span className="px-3 py-1.5 rounded-lg bg-ink text-white text-[12.5px] font-semibold">
                    Load unpacked
                  </span>
                  <span className="px-3 py-1.5 rounded-lg border border-ink/16 text-[12.5px] text-ink-secondary">
                    Pack extension
                  </span>
                </div>
              </div>
            </div>

            {/* Step 2 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-9 py-9 border-t border-ink/9 items-center">
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  02 · LOAD UNPACKED EXTENSION
                </span>
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] mt-2 mb-0 text-ink">
                  Select <code className="font-mono break-all">apps/extension/dist</code>
                </h3>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary mt-2.5 mb-0">
                  Click <strong className="text-ink">Load unpacked</strong> in the top-left of the
                  Chrome Extensions bar and choose the{" "}
                  <code className="font-mono break-all">apps/extension/dist</code> folder from your
                  cloned repository.
                </p>
              </div>

              <div
                className="min-w-0 bg-surface border border-ink/9 rounded-2xl p-[18px] shadow-[var(--shadow-soft)]"
                aria-hidden="true"
              >
                <div className="font-mono text-xs text-ink-subtle mb-2.5">
                  Select Extension Directory
                </div>
                <div className="flex flex-col gap-1.5 text-[13px]">
                  <div className="text-ink-secondary px-2.5 py-1.5 inline-flex items-center gap-2 min-w-0">
                    <Folder className="w-4 h-4 shrink-0 text-ink-subtle" />
                    <span className="truncate">agentmarks / apps / extension</span>
                  </div>
                  <div className="px-3 py-[9px] rounded-[9px] bg-ribbon/9 border border-ribbon/28 font-semibold flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-2 text-ink">
                      <FolderOpen className="w-4 h-4 shrink-0 text-ribbon" />
                      <span>dist</span>
                    </span>
                    <span className="font-mono text-[11.5px] text-ribbon inline-flex items-center gap-1">
                      <span>manifest.json</span>
                      <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Step 3 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-9 py-9 border-t border-ink/9 items-center">
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  03 · PIN &amp; OPEN THE SIDE PANEL
                </span>
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] mt-2 mb-0 text-ink">
                  Click the Vermilion Ribbon icon
                </h3>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary mt-2.5 mb-0">
                  Pin <strong className="text-ink">AgentMarks</strong> to your Chrome toolbar and
                  click it to open the Side Panel. You will see a green{" "}
                  <strong className="text-ink">Connected</strong> pill and your fresh 6-digit
                  pairing code.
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

            {/* Step 4 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 lg:gap-9 py-9 border-t border-ink/9 items-center">
              <div className="min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  04 · CONNECT CLAUDE
                </span>
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] mt-2 mb-0 text-ink">
                  Add AgentMarks as a Custom Connector
                </h3>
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
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
};

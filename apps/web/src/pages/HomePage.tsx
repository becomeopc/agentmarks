import { AGENTMARKS_CHROME_STORE_URL, AGENTMARKS_MCP_URL } from "@agentmarks/protocol";
import { ArrowRight, ExternalLink } from "lucide-react";
import type React from "react";
import { ArchitectureDiagram } from "../components/ArchitectureDiagram";
import { CopyButton } from "../components/CopyButton";
import { HeroVideoStage } from "../components/HeroVideoStage";
import { InteractiveSafetySim } from "../components/InteractiveSafetySim";
import { McpToolsIndex } from "../components/McpToolsIndex";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";
import {
  StepOneIllustration,
  StepThreeIllustration,
  StepTwoIllustration,
} from "../components/StepIllustrations";

export const HomePage: React.FC = () => {
  return (
    <>
      <SiteHeader currentPage="home" />

      <main>
        {/* Hero */}
        <section className="pt-9 pb-14 sm:pt-[68px] sm:pb-[88px]">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="max-w-[780px] mx-auto text-center flex flex-col items-center">
              <div className="inline-flex items-center justify-center gap-2 px-[13px] py-1.5 rounded-full bg-surface border border-ink/9 text-[12.5px] font-medium text-ink-secondary max-w-full flex-wrap text-center">
                <span
                  className="w-[7px] h-[7px] rounded-full bg-ribbon shrink-0"
                  aria-hidden="true"
                />
                <span>Remote MCP for Chrome Bookmarks · Built for Claude</span>
              </div>

              <h1 className="font-serif font-normal text-[clamp(36px,9.5vw,48px)] sm:text-[clamp(44px,6.2vw,76px)] leading-[1.02] tracking-[-0.025em] mt-[22px] mb-0 text-ink">
                Give Claude a pair of <span className="italic text-ribbon">hands</span> for your
                Chrome bookmarks.
              </h1>

              <p className="text-[clamp(16px,1.8vw,18.5px)] leading-[1.62] text-ink-secondary max-w-[62ch] mt-5 mb-0">
                No config files. No accounts. Add AgentMarks from the Chrome Web Store, type a
                6-digit code in Claude, and let your agent search, organize, and deduplicate your
                bookmarks — with preview confirmation and one-click undo.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 mt-7 w-full sm:w-auto">
                <a
                  href={AGENTMARKS_CHROME_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-[18px] py-[11px] rounded-[10px] text-[14.5px] font-medium tracking-[-0.01em] bg-ink text-white shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26] active:scale-[0.98] transition-[transform,background-color] duration-150 whitespace-nowrap"
                >
                  <span>Add to Chrome — Free</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                </a>
                <CopyButton
                  text={AGENTMARKS_MCP_URL}
                  label="Copy MCP URL"
                  copiedLabel="Copied MCP URL!"
                  className="w-full sm:w-auto"
                />
              </div>

              <div className="mt-3.5 text-[12.5px] text-ink-subtle inline-flex items-center justify-center flex-wrap gap-2 max-w-full">
                <span>MCP endpoint:</span>
                <code className="font-mono tabular-nums text-xs text-ink-secondary bg-linen px-2 py-[3px] rounded-md max-w-full break-all">
                  {AGENTMARKS_MCP_URL}
                </code>
              </div>
            </div>

            <HeroVideoStage />
          </div>
        </section>

        {/* 3-Step Connection Strip */}
        <section id="how-it-works" className="py-14 sm:py-[88px] border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              How it works
            </div>
            <h2 className="font-serif font-normal text-[clamp(28px,7.6vw,38px)] sm:text-[clamp(34px,4.2vw,52px)] leading-[1.06] tracking-[-0.02em] m-0 text-ink">
              Connected in under a minute.
            </h2>
            <p className="text-[16.5px] leading-[1.62] text-ink-secondary mt-3.5 mb-0 max-w-[60ch]">
              No JSON config files, no local Node servers to babysit, and no AgentMarks account to
              create. Pair your browser with a single-use code.
            </p>

            <div className="grid grid-cols-1 lg:grid-cols-3 mt-11 border-y border-ink/9 divide-y lg:divide-y-0 lg:divide-x divide-ink/9">
              <article className="px-4 py-6 sm:px-7 sm:py-8 flex flex-col gap-[18px] min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  01 · ADD TO CHROME
                </span>
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] m-0 text-ink">
                  Install and open the Side Panel
                </h3>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary m-0">
                  Click{" "}
                  <a
                    href={AGENTMARKS_CHROME_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-ink font-medium underline underline-offset-[3px] hover:text-ribbon transition-colors"
                  >
                    Add to Chrome
                  </a>{" "}
                  on the Chrome Web Store, pin AgentMarks, and open the Side Panel. A fresh 6-digit
                  pairing code (
                  <code className="font-mono tabular-nums break-words">482 · 917</code>) appears
                  automatically and expires in five minutes.
                </p>
                <StepOneIllustration />
              </article>

              <article className="px-4 py-6 sm:px-7 sm:py-8 flex flex-col gap-[18px] min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  02 · ADD THE CONNECTOR IN CLAUDE
                </span>
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] m-0 text-ink">
                  Type the code and click Allow
                </h3>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary m-0">
                  Paste{" "}
                  <code className="font-mono text-[13px] break-all">{AGENTMARKS_MCP_URL}</code> as a
                  Custom Connector in Claude, type your 6-digit code on the authorize screen, and
                  approve access with OAuth 2.1 + PKCE.
                </p>
                <StepTwoIllustration />
              </article>

              <article className="px-4 py-6 sm:px-7 sm:py-8 flex flex-col gap-[18px] min-w-0">
                <span className="font-mono text-xs font-semibold text-ribbon tracking-[0.04em]">
                  03 · ASK IN PLAIN ENGLISH
                </span>
                <h3 className="text-[19px] font-semibold tracking-[-0.02em] m-0 text-ink">
                  Let Claude tidy your library
                </h3>
                <p className="text-[14.5px] leading-[1.6] text-ink-secondary m-0">
                  Say <em>“Find duplicate bookmarks”</em> or{" "}
                  <em>“Group my unsorted links into folders.”</em> Claude drafts a clean plan — and
                  pauses for your approval before bulk edits.
                </p>
                <StepThreeIllustration />
              </article>
            </div>
          </div>
        </section>

        {/* Interactive Safety & Preview Showcase */}
        <section id="safety" className="py-14 sm:py-[88px] border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Human-in-the-loop safety
            </div>
            <h2 className="font-serif font-normal text-[clamp(28px,7.6vw,38px)] sm:text-[clamp(34px,4.2vw,52px)] leading-[1.06] tracking-[-0.02em] m-0 text-ink">
              Your agent proposes. <span className="italic text-ribbon">You decide.</span>
            </h2>

            <div className="grid grid-cols-1 lg:grid-cols-[0.92fr_1.08fr] gap-7 lg:gap-12 items-start mt-8">
              <div className="min-w-0">
                <p className="text-[16.5px] leading-[1.62] text-ink-secondary m-0 max-w-[60ch]">
                  An AI agent should never silently delete years of saved links. AgentMarks enforces
                  a three-tier safety boundary right inside your Chrome extension.
                </p>

                <div className="flex flex-col mt-7 border-t border-ink/9 divide-y divide-ink/9">
                  <div className="py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 sm:gap-4 items-baseline">
                    <span className="font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full w-fit bg-linen text-ink-secondary">
                      Tier 1 · Read
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[15.5px] font-semibold m-0 text-ink">
                        Reads execute instantly
                      </h3>
                      <p className="text-sm text-ink-secondary mt-1 mb-0 leading-[1.55]">
                        Searching, listing folders, finding duplicate URLs, and exporting HTML run
                        immediately — while private folders stay completely invisible.
                      </p>
                    </div>
                  </div>

                  <div className="py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 sm:gap-4 items-baseline">
                    <span className="font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full w-fit bg-sage/10 text-sage">
                      Tier 2 · Single
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[15.5px] font-semibold m-0 text-ink">
                        Single writes log cleanly
                      </h3>
                      <p className="text-sm text-ink-secondary mt-1 mb-0 leading-[1.55]">
                        Adding one bookmark, creating one folder, renaming an item, or moving a
                        single link is recorded in your local Chrome audit log.
                      </p>
                    </div>
                  </div>

                  <div className="py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 sm:gap-4 items-baseline">
                    <span className="font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full w-fit bg-amber/11 text-amber">
                      Tier 3 · Batch
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-[15.5px] font-semibold m-0 text-ink">
                        Bulk moves &amp; deletes pause for preview
                      </h3>
                      <p className="text-sm text-ink-secondary mt-1 mb-0 leading-[1.55]">
                        Multi-item moves, folder merges, and deletions always require explicit
                        approval in the Side Panel — with an automatic pre-apply snapshot and
                        1-click Undo.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <InteractiveSafetySim />
            </div>
          </div>
        </section>

        {/* Privacy & Architecture Rail */}
        <section id="privacy-overview" className="py-14 sm:py-[88px] border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Privacy architecture
            </div>
            <h2 className="font-serif font-normal text-[clamp(28px,7.6vw,38px)] sm:text-[clamp(34px,4.2vw,52px)] leading-[1.06] tracking-[-0.02em] m-0 text-ink">
              Pass-through relay. Zero bookmark storage.
            </h2>
            <p className="text-[16.5px] leading-[1.62] text-ink-secondary mt-3.5 mb-0 max-w-[60ch]">
              Your Chrome extension opens an authenticated channel to our Cloudflare Edge relay
              solely to forward tool calls while you work. Bookmark titles and URLs are never
              written to any server database.
            </p>

            <ArchitectureDiagram />

            <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-6 pt-7 border-t border-ink/9">
              <div className="min-w-0">
                <h3 className="text-[15.5px] font-semibold mt-0 mb-1.5 text-ink">
                  Private folders never leave Chrome
                </h3>
                <p className="text-sm text-ink-secondary m-0 leading-[1.58]">
                  Mark any folder private in the Side Panel. Its bookmarks are filtered out locally
                  before any response ever leaves your browser.
                </p>
              </div>
              <div className="min-w-0">
                <h3 className="text-[15.5px] font-semibold mt-0 mb-1.5 text-ink">
                  Single-use 5-minute pairing codes
                </h3>
                <p className="text-sm text-ink-secondary m-0 leading-[1.58]">
                  Codes expire automatically in five minutes, work exactly once, and exchange via
                  standard OAuth 2.1 with PKCE S256.
                </p>
              </div>
              <div className="min-w-0">
                <h3 className="text-[15.5px] font-semibold mt-0 mb-1.5 text-ink">
                  Per-agent instant revocation
                </h3>
                <p className="text-sm text-ink-secondary m-0 leading-[1.58]">
                  Every connected agent receives its own scoped token. Disconnect Claude or any
                  client in one click from the Side Panel.
                </p>
              </div>
            </div>

            <div className="mt-7">
              <a
                href="/agentmarks/privacy/"
                className="inline-flex items-center justify-center gap-2 px-[18px] py-[11px] rounded-[10px] text-[14.5px] font-medium tracking-[-0.01em] bg-surface text-ink border border-ink/16 hover:border-ink/30 hover:bg-[#fcfbf9] active:scale-[0.98] transition-[transform,background-color,border-color] duration-150"
              >
                <span>Read the full Privacy Commitment</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        {/* MCP Toolset Overview */}
        <section id="tools" className="py-14 sm:py-[88px] border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              MCP toolset · 13 tools
            </div>
            <h2 className="font-serif font-normal text-[clamp(28px,7.6vw,38px)] sm:text-[clamp(34px,4.2vw,52px)] leading-[1.06] tracking-[-0.02em] m-0 text-ink">
              Every capability, transparently scoped.
            </h2>
            <p className="text-[16.5px] leading-[1.62] text-ink-secondary mt-3.5 mb-0 max-w-[60ch]">
              AgentMarks exposes thirteen purposeful tools over Remote MCP — cleanly separated into
              instant reads, single audited writes, and human-confirmed batch plans.
            </p>

            <McpToolsIndex />
          </div>
        </section>

        {/* Closing CTA */}
        <section className="py-14 sm:py-[88px] border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7 text-center">
            <h2 className="font-serif font-normal text-[clamp(28px,7.6vw,38px)] sm:text-[clamp(34px,4.2vw,52px)] leading-[1.06] tracking-[-0.02em] mx-auto my-0 max-w-[680px] text-ink">
              Tidy years of bookmarks in a single conversation.
            </h2>
            <p className="text-[16.5px] leading-[1.62] text-ink-secondary mx-auto mt-3.5 mb-0 max-w-[60ch]">
              Add AgentMarks from the Chrome Web Store in one click and pair Claude with a 6-digit
              code. Free, local-first, and open source.
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3 mt-7 w-full sm:w-auto">
              <a
                href={AGENTMARKS_CHROME_STORE_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-[18px] py-[11px] rounded-[10px] text-[14.5px] font-medium tracking-[-0.01em] bg-ink text-white shadow-[0_2px_8px_rgba(23,22,20,0.14)] hover:bg-[#2c2a26] active:scale-[0.98] transition-[transform,background-color] duration-150 whitespace-nowrap"
              >
                <span>Add to Chrome — Free</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
              </a>
              <a
                href="https://github.com/becomeopc/agentmarks"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-[18px] py-[11px] rounded-[10px] text-[14.5px] font-medium tracking-[-0.01em] bg-surface text-ink border border-ink/16 hover:border-ink/30 hover:bg-[#fcfbf9] active:scale-[0.98] transition-[transform,background-color,border-color] duration-150 whitespace-nowrap"
              >
                <span>Inspect source on GitHub</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-70" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
};

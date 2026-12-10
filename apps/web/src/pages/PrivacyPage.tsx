import { AGENTMARKS_AUTHORIZE_URL, AGENTMARKS_MCP_URL } from "@agentmarks/protocol";
import { ExternalLink, ShieldCheck } from "lucide-react";
import type React from "react";
import { ArchitectureDiagram } from "../components/ArchitectureDiagram";
import { SiteFooter } from "../components/SiteFooter";
import { SiteHeader } from "../components/SiteHeader";

const DATA_BOUNDARIES = [
  {
    zone: "Never leaves your computer",
    badge: "Local only",
    badgeClass: "bg-sage/10 text-sage",
    items:
      "Private folders and every bookmark inside them; pre-apply Undo snapshots; detailed local audit history; your Chrome device secret key.",
    storage: "Stored exclusively in your local Chrome extension storage.",
  },
  {
    zone: "Transient pass-through relay",
    badge: "Zero persistence",
    badgeClass: "bg-linen text-ink-secondary",
    items:
      "Non-private bookmark tool requests and responses (titles, URLs, folder names) while forwarding an active call between Chrome and your chosen AI agent.",
    storage: "Never persisted to disk, Cloudflare KV, R2, D1, or Durable Object SQLite.",
  },
  {
    zone: "Relay operational metadata",
    badge: "Minimal logs",
    badgeClass: "bg-amber/11 text-amber",
    items:
      "Tool name (e.g., list_folders), status (ok / error), timestamp, and duration in milliseconds.",
    storage: "Zero bookmark titles, zero URLs, and zero search queries are ever written to logs.",
  },
] as const;

export const PrivacyPage: React.FC = () => {
  return (
    <>
      <SiteHeader currentPage="privacy" />

      <main>
        <section className="pt-9 pb-14 sm:pt-[68px] sm:pb-14">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Privacy Commitment
            </div>
            <h1 className="font-serif font-normal text-[clamp(36px,9vw,48px)] sm:text-[clamp(40px,5.2vw,64px)] leading-[1.02] tracking-[-0.025em] mt-2 mb-0 max-w-[780px] text-ink">
              Your bookmarks stay in Chrome. Our relay is a{" "}
              <span className="italic text-ribbon">pass-through</span> bridge.
            </h1>
            <p className="text-[16.5px] leading-[1.62] text-ink-secondary mt-3.5 mb-0 max-w-[60ch]">
              AgentMarks was built so everyday Chrome users can connect Claude without uploading
              their personal library to a third-party cloud database. Here is the exact data
              boundary — in plain English.
            </p>
          </div>
        </section>

        <section className="py-14 border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Data Boundary
            </div>
            <h2 className="font-serif font-normal text-[clamp(28px,7.6vw,38px)] sm:text-[clamp(34px,4.2vw,52px)] leading-[1.06] tracking-[-0.02em] m-0 text-ink">
              What goes where — and what stays home.
            </h2>

            <div className="mt-8 border border-ink/9 rounded-2xl bg-surface overflow-x-auto max-w-full">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">
                  AgentMarks data residency and relay boundary table
                </caption>
                <thead>
                  <tr className="border-b border-ink/9 bg-canvas">
                    <th
                      scope="col"
                      className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
                    >
                      Boundary
                    </th>
                    <th
                      scope="col"
                      className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
                    >
                      Guarantee
                    </th>
                    <th
                      scope="col"
                      className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
                    >
                      Data included
                    </th>
                    <th
                      scope="col"
                      className="font-mono text-[11.5px] font-semibold tracking-[0.06em] uppercase text-ink-subtle px-4 sm:px-[18px] py-[13px] whitespace-nowrap"
                    >
                      Persistence
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/9">
                  {DATA_BOUNDARIES.map((row) => (
                    <tr key={row.zone}>
                      <td className="px-4 sm:px-[18px] py-3.5 align-top font-semibold text-ink whitespace-nowrap">
                        {row.zone}
                      </td>
                      <td className="px-4 sm:px-[18px] py-3.5 align-top">
                        <span
                          className={`inline-block font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full whitespace-nowrap ${row.badgeClass}`}
                        >
                          {row.badge}
                        </span>
                      </td>
                      <td className="px-4 sm:px-[18px] py-3.5 align-top text-ink-secondary min-w-[240px]">
                        {row.items}
                      </td>
                      <td className="px-4 sm:px-[18px] py-3.5 align-top text-ink-secondary min-w-[220px]">
                        {row.storage}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ArchitectureDiagram />
          </div>
        </section>

        <section className="py-14 sm:py-[88px] border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="font-mono text-[11.5px] font-semibold tracking-[0.08em] uppercase text-ribbon mb-3">
              Security Controls
            </div>
            <h2 className="font-serif font-normal text-[clamp(28px,7.6vw,38px)] sm:text-[clamp(34px,4.2vw,52px)] leading-[1.06] tracking-[-0.02em] m-0 text-ink">
              Built on explicit user consent.
            </h2>

            <div className="flex flex-col mt-8 border-t border-ink/9 divide-y divide-ink/9">
              <div className="py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 sm:gap-4 items-baseline">
                <span className="font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full w-fit bg-linen text-ink-secondary">
                  Pairing
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-semibold m-0 text-ink">
                    5-minute single-use 6-digit codes
                  </h3>
                  <p className="text-sm text-ink-secondary mt-1 mb-0 leading-[1.55]">
                    Pairing codes generated in your Chrome Side Panel expire automatically after
                    five minutes and are invalidated immediately after first use or excessive failed
                    attempts.
                  </p>
                </div>
              </div>

              <div className="py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 sm:gap-4 items-baseline">
                <span className="font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full w-fit bg-sage/10 text-sage">
                  Auth
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-semibold m-0 text-ink">
                    OAuth 2.1 + PKCE S256
                  </h3>
                  <p className="text-sm text-ink-secondary mt-1 mb-0 leading-[1.55]">
                    Remote MCP clients authenticate against{" "}
                    <code className="font-mono text-[12.5px] break-all">
                      {AGENTMARKS_AUTHORIZE_URL}
                    </code>{" "}
                    using OAuth 2.1 with mandatory S256 Proof Key for Code Exchange before calling{" "}
                    <code className="font-mono text-[12.5px] break-all">{AGENTMARKS_MCP_URL}</code>.
                  </p>
                </div>
              </div>

              <div className="py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 sm:gap-4 items-baseline">
                <span className="font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full w-fit bg-sage/10 text-sage">
                  Device Link
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-semibold m-0 text-ink">
                    Authenticated WebSocket device link
                  </h3>
                  <p className="text-sm text-ink-secondary mt-1 mb-0 leading-[1.55]">
                    Your Chrome extension authenticates its relay WebSocket with a locally generated
                    device secret — so only your browser can respond to tool calls scoped to your
                    paired agents.
                  </p>
                </div>
              </div>

              <div className="py-5 grid grid-cols-1 sm:grid-cols-[120px_1fr] gap-2 sm:gap-4 items-baseline">
                <span className="font-mono text-[11.5px] font-semibold px-[9px] py-1 rounded-full w-fit bg-amber/11 text-amber">
                  Control
                </span>
                <div className="min-w-0">
                  <h3 className="text-[15.5px] font-semibold m-0 text-ink">
                    Per-agent instant revocation &amp; Side Panel approval
                  </h3>
                  <p className="text-sm text-ink-secondary mt-1 mb-0 leading-[1.55]">
                    Each agent gets an independent revocable token. Revoking a client immediately
                    cuts off access, and destructive or bulk bookmark operations cannot run unless
                    you click <strong className="text-ink">Approve &amp; Apply</strong> inside
                    Chrome.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="py-14 sm:py-[88px] border-t border-ink/9">
          <div className="w-full max-w-[1120px] mx-auto px-4 sm:px-7">
            <div className="bg-linen border border-ink/16 rounded-[14px] px-4 sm:px-5 py-4 flex items-start gap-3 text-[14.5px] text-ink-secondary">
              <ShieldCheck className="w-5 h-5 text-sage shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <strong className="text-ink font-semibold">Verify every line yourself.</strong> Both
                the Chrome extension and the Cloudflare Worker relay are open source. Inspect the
                exact protocol, private-folder filter, and Durable Object relay code on{" "}
                <a
                  href="https://github.com/becomeopc/agentmarks"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-ink font-semibold underline underline-offset-[3px] break-all hover:text-ribbon transition-colors"
                >
                  <span>github.com/becomeopc/agentmarks</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
                .
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </>
  );
};

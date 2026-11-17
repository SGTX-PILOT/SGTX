"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO FOOTER (dark sovereign band · polished)
// ═══════════════════════════════════════════════════════════════════════════════
// Institutional footer on the deepest navy:
//   • Official PNG brand logo + a live system-status pill
//   • Platform routes, Standards (clickable → glossary), Principles (clickable → glossary)
//   • Refined fine print + back-to-top action
// Sticky to the bottom via `mt-auto` on the page's flex column.

import { useState } from "react";
import { ArrowUp } from "lucide-react";
import { ProInfoDialog } from "./pro-info-dialog";
import { STANDARDS_GLOSSARY, PRINCIPLES_GLOSSARY } from "./pro-glossary";

interface ProFooterProps {
  onNavigate: (route: string) => void;
}

const PLATFORM_LINKS = [
  { label: "Sign In", route: "/login" },
  { label: "Request Access", route: "/join" },
  { label: "Admin", route: "/login?next=/admin" },
  { label: "Trades", route: "/login?next=/trades" },
  { label: "Money", route: "/login?next=/money" },
] as const;

const STANDARDS = [
  "ISO 20022",
  "SWIFT gpi",
  "QES · eIDAS",
  "OPA",
  "WasmEdge",
  "ISO 17025 / 17020",
] as const;

const PRINCIPLES = [
  "Non-custodial by structure",
  "Governor-gated G1–G7",
  "38 constitutional points",
  "Air-gap capable",
] as const;

export function ProFooter({ onNavigate }: ProFooterProps) {
  const [standardsOpen, setStandardsOpen] = useState(false);
  const [principlesOpen, setPrinciplesOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);

  return (
    <footer className="mt-auto border-t border-white/[0.06] bg-[#050B1A] text-white">
      <div className="mx-auto max-w-6xl px-6 py-14 lg:px-8">
        <div className="grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          {/* Brand + status */}
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/sgtx-logos/sgtx-logo-light.png"
                alt="SGTX — Sovereign Governed Trade Execution"
                className="h-12 w-auto"
              />
            </div>
            {/* Live system-status pill */}
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#5FCBFF]/15 bg-[#5FCBFF]/[0.05] px-3 py-1.5">
              <span
                aria-hidden
                className="pro-status h-1.5 w-1.5 rounded-full bg-[#5FCBFF]"
              />
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#5FCBFF]">
                All systems operational
              </span>
            </div>
            <p className="mt-5 max-w-xs text-[13px] leading-relaxed text-white/50">
              Sovereign Governed Trade Execution infrastructure. Non-custodial.
              Non-marketplace. Constitution-bound.
            </p>
          </div>

          {/* Platform routes */}
          <nav aria-label="Platform">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/60">
              Platform
            </h3>
            <ul className="mt-4 space-y-2.5">
              {PLATFORM_LINKS.map((l) => (
                <li key={l.label}>
                  <button
                    onClick={() => onNavigate(l.route)}
                    className="pro-link pro-focus rounded-sm text-[13px] text-white/70 transition-colors hover:text-white"
                  >
                    {l.label}
                  </button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Standards — clickable: opens the standards glossary dialog */}
          <div>
            <button
              type="button"
              onClick={() => setStandardsOpen(true)}
              className="pro-focus group flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/60 transition-colors hover:text-white"
              aria-label="Open standards glossary"
            >
              Standards
              <span aria-hidden className="text-white/30 transition-colors group-hover:text-[#5FCBFF]">→</span>
            </button>
            <ul className="mt-4 space-y-2.5">
              {STANDARDS.map((s) => (
                <li key={s}>
                  <button
                    onClick={() => setStandardsOpen(true)}
                    className="pro-link pro-focus rounded-sm text-left text-[13px] text-white/70 transition-colors hover:text-white"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Principles — clickable: opens the principles glossary dialog */}
          <div>
            <button
              type="button"
              onClick={() => setPrinciplesOpen(true)}
              className="pro-focus group flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-white/60 transition-colors hover:text-white"
              aria-label="Open principles glossary"
            >
              Principles
              <span aria-hidden className="text-white/30 transition-colors group-hover:text-[#5FCBFF]">→</span>
            </button>
            <ul className="mt-4 space-y-2.5">
              {PRINCIPLES.map((p) => (
                <li key={p}>
                  <button
                    onClick={() => setPrinciplesOpen(true)}
                    className="pro-link pro-focus rounded-sm text-left text-[13px] text-white/70 transition-colors hover:text-white"
                  >
                    {p}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Fine print + back to top */}
      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-6 py-5 text-[11.5px] text-white/40 sm:flex-row sm:items-center lg:px-8">
          <span>© {new Date().getFullYear()} SGTX · Sovereign Governed Trade Execution</span>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setLegalOpen(true)}
                className="pro-link pro-focus rounded-sm font-mono text-[10px] uppercase tracking-[0.18em] text-white/40 transition-colors hover:text-[#5FCBFF]"
              >
                Privacy
              </button>
              <button
                type="button"
                onClick={() => setLegalOpen(true)}
                className="pro-link pro-focus rounded-sm font-mono text-[10px] uppercase tracking-[0.18em] text-white/40 transition-colors hover:text-[#5FCBFF]"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => setLegalOpen(true)}
                className="pro-link pro-focus rounded-sm font-mono text-[10px] uppercase tracking-[0.18em] text-white/40 transition-colors hover:text-[#5FCBFF]"
              >
                Compliance
              </button>
            </div>
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
              className="pro-focus group inline-flex items-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/60 transition-colors hover:border-white/25 hover:text-white"
              aria-label="Back to top"
            >
              Top
              <ArrowUp className="h-3 w-3 transition-transform group-hover:-translate-y-0.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Standards glossary dialog */}
      <ProInfoDialog
        open={standardsOpen}
        onOpenChange={setStandardsOpen}
        eyebrow="Standards & protocols"
        title="The standards SGTX is built on"
        items={STANDARDS_GLOSSARY}
      />
      {/* Principles glossary dialog */}
      <ProInfoDialog
        open={principlesOpen}
        onOpenChange={setPrinciplesOpen}
        eyebrow="Constitutional principles"
        title="The four structural guarantees"
        items={PRINCIPLES_GLOSSARY}
      />
      {/* Legal & compliance glossary dialog */}
      <ProInfoDialog
        open={legalOpen}
        onOpenChange={setLegalOpen}
        eyebrow="Legal"
        title="Legal & compliance posture"
        items={[
          { name: "Privacy", detail: "Zero-knowledge", description: "SGTX stores trade instructions and proofs, never funds. Counterparty data is shared gate-by-gate on strict need-to-know; nothing is sold or brokered." },
          { name: "Terms", detail: "Governed execution", description: "Execution is bound by the 38-point platform constitution and Governor gates G1–G7. Disputes resolve through the embedded arbitration workflow, not ad-hoc negotiation." },
          { name: "Compliance", detail: "AML · KYC · sanctions", description: "Every actor is KYC-verified before onboarding; every shipment passes sanctions and dual-use screening at customs gate G5." },
        ]}
      />
    </footer>
  );
}

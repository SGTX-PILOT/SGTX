"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO FOOTER (dark sovereign band · polished)
// ═══════════════════════════════════════════════════════════════════════════════
// Institutional footer on the deepest green-black:
//   • Official PNG brand logo + a live system-status pill
//   • Platform routes, Standards, Principles columns
//   • Refined fine print + back-to-top action
// Sticky to the bottom via `mt-auto` on the page's flex column.

import { ArrowUp } from "lucide-react";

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
  return (
    <footer className="mt-auto border-t border-white/[0.06] bg-[#071310] text-white">
      <div className="mx-auto max-w-6xl px-6 py-14 lg:px-8">
        <div className="grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          {/* Brand + status */}
          <div>
            <div className="flex items-center gap-3">
              <img
                src="/sgtx-the-logo.png"
                alt="SGTX — Sovereign Governed Trade Execution"
                className="h-10 w-auto"
              />
            </div>
            {/* Live system-status pill */}
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-emerald-400/15 bg-emerald-400/[0.05] px-3 py-1.5">
              <span
                aria-hidden
                className="pro-status h-1.5 w-1.5 rounded-full bg-emerald-400"
              />
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-300">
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

          {/* Standards — informational, not clickable */}
          <div>
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/60">
              Standards
            </h3>
            <ul className="mt-4 space-y-2.5">
              {STANDARDS.map((s) => (
                <li key={s} className="text-[13px] text-white/70">
                  {s}
                </li>
              ))}
            </ul>
          </div>

          {/* Principles */}
          <div>
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-white/60">
              Principles
            </h3>
            <ul className="mt-4 space-y-2.5">
              {PRINCIPLES.map((p) => (
                <li key={p} className="text-[13px] text-white/70">
                  {p}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {/* Fine print + back to top */}
      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-6 py-5 text-[11.5px] text-white/40 sm:flex-row sm:items-center lg:px-8">
          <span>© 2025 SGTX · Sovereign Governed Trade Execution</span>
          <div className="flex items-center gap-4">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
              Zero custody · Zero marketplace · Governor-governed
            </span>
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
    </footer>
  );
}

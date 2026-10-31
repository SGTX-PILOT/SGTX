"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO FOOTER (dark sovereign band)
// ═══════════════════════════════════════════════════════════════════════════════
// Institutional footer on the deepest green-black. Carries the official PNG
// brand logo (dark-optimized), the platform routes, and the compliance facts.
// Sticky to the bottom via `mt-auto` on the page's flex column.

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
          {/* Brand */}
          <div>
            <img
              src="/sgtx-the-logo.png"
              alt="SGTX — Sovereign Governed Trade Execution"
              className="h-10 w-auto"
            />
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
                    className="rounded text-[13px] text-white/70 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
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

      {/* Fine print */}
      <div className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 px-6 py-5 text-[11.5px] text-white/40 sm:flex-row lg:px-8">
          <span>© 2025 SGTX · Sovereign Governed Trade Execution</span>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em]">
            Zero custody · Zero marketplace · Governor-governed
          </span>
        </div>
      </div>
    </footer>
  );
}

"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO CAPABILITIES (5 freight-mode + architecture surfaces)
// ═══════════════════════════════════════════════════════════════════════════════
// Previously these five deep surfaces were reachable only through the
// Command Palette (Cmd+K). This section gives them visible, clickable tiles
// on the landing page — so the platform's full capability surface area is
// discoverable without hidden keyboard shortcuts.
//
// Each tile dispatches a `sgtx:open-surface` custom event (the same event the
// Command Palette emits), which the root page.tsx listens for and routes to
// the corresponding lazy-loaded surface modal.

import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { CAPABILITIES, type CapabilityTile } from "./pro-glossary";

function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={{ opacity: 0, y: reduce ? 0 : 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ProCapabilities({
  onOpenSurface,
}: {
  onOpenSurface: (key: CapabilityTile["key"]) => void;
}) {
  return (
    <section
      id="capabilities"
      className="relative bg-white py-20 lg:py-28"
      aria-label="Platform capabilities"
    >
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <div className="max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-emerald-700">
                04
              </span>
              <span className="h-px w-8 bg-stone-300" aria-hidden />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-stone-500">
                Freight modes &amp; architecture
              </span>
            </div>
            <h2 className="mt-5 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] text-stone-900 sm:text-4xl lg:text-[44px]">
              Five surfaces.{" "}
              <br />
              One canonical reference.
            </h2>
            <p className="mt-4 text-[15.5px] leading-relaxed text-stone-600">
              Every freight mode — and the architectural blueprint behind all
              twelve portals — is inspectable in depth. Open any surface to walk
              the full orchestration: documents, gates, telemetry, and the
              canonical data flow.
            </p>
          </div>
        </Reveal>

        <div className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
          {CAPABILITIES.map((cap, i) => (
            <Reveal key={cap.key} delay={Math.min(i * 0.06, 0.3)} className="h-full">
              <button
                onClick={() => onOpenSurface(cap.key)}
                className="pro-card-lift pro-focus group flex h-full w-full flex-col rounded-xl border border-stone-200 bg-white p-5 text-left transition-colors hover:border-stone-400 hover:shadow-[0_12px_28px_-12px_rgba(28,25,23,0.16)] lg:p-6"
                aria-label={`Open ${cap.title} surface`}
              >
                <div className="flex items-baseline justify-between">
                  <span className={`font-mono text-[10px] font-medium uppercase tracking-[0.14em] ${cap.accent}`}>
                    {cap.tagline}
                  </span>
                  <span className="font-mono text-[10px] text-stone-300">
                    {cap.index}
                  </span>
                </div>
                <h3 className="mt-3 text-[16px] font-semibold text-stone-900">
                  {cap.title}
                </h3>
                <p className="mt-2 flex-1 text-[13px] leading-relaxed text-stone-600">
                  {cap.description}
                </p>
                <div className="mt-5 flex items-center gap-1.5 border-t border-stone-100 pt-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-stone-500 transition-colors group-hover:text-stone-900">
                  <ArrowUpRight className="h-3 w-3 text-stone-300 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-emerald-600" aria-hidden />
                  Open surface
                </div>
              </button>
            </Reveal>
          ))}

          {/* 6th tile — Command Palette entry (the discoverability backstop) */}
          <Reveal delay={0.3} className="h-full">
            <button
              onClick={() => {
                if (typeof window !== "undefined") {
                  window.dispatchEvent(new CustomEvent("sgtx:open-command-palette"));
                }
              }}
              className="pro-card-lift pro-focus group flex h-full w-full flex-col rounded-xl border border-dashed border-stone-300 bg-stone-50/60 p-5 text-left transition-colors hover:border-stone-500 hover:bg-stone-50 lg:p-6"
              aria-label="Open the command palette"
            >
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-stone-500">
                  ⌘K · Everything
                </span>
                <span className="font-mono text-[10px] text-stone-300">06</span>
              </div>
              <h3 className="mt-3 text-[16px] font-semibold text-stone-900">
                Command Palette
              </h3>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-stone-600">
                The master switchboard — every portal, every surface, every
                quick action. Press ⌘K (or Ctrl+K) anywhere to summon it.
              </p>
              <div className="mt-5 flex items-center gap-1.5 border-t border-stone-200/80 pt-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-stone-500 transition-colors group-hover:text-stone-900">
                <ArrowUpRight className="h-3 w-3 text-stone-400 transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-stone-900" aria-hidden />
                Open ⌘K
              </div>
            </button>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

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

// ─── Color-only normalization for the light brand theme ──────────────────────
// CAPABILITIES (pro-glossary.ts — outside this file's edit scope) carries the
// legacy dark-theme accent classes for the tile taglines. The two cyan accents
// are unreadable on white cards, so they are normalized here to the token azure.
// Violet/magenta accents pass contrast on light and are kept as-is.
const ACCENT_CLASS_MAP: Record<string, string> = {
  "text-[#5FCBFF]": "text-primary",
  "text-[#3FA9FF]": "text-primary",
};
const toBrandAccent = (accent: string): string => ACCENT_CLASS_MAP[accent] ?? accent;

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
      className="relative py-20 lg:py-28"
      aria-label="Platform capabilities"
    >
      <div className="mx-auto max-w-6xl px-6 lg:px-8">
        <Reveal>
          <div className="max-w-2xl">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.2em] text-primary">
                04
              </span>
              <span className="h-px w-8 bg-foreground/25" aria-hidden />
              <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                Freight modes &amp; architecture
              </span>
            </div>
            <h2 className="mt-5 text-[30px] font-semibold leading-[1.08] tracking-[-0.03em] text-foreground sm:text-4xl lg:text-[44px]">
              Five surfaces.{" "}
              <br />
              One canonical reference.
            </h2>
            <p className="mt-4 text-[15.5px] leading-relaxed text-muted-foreground">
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
                className="pro-card-lift pro-focus group flex h-full w-full flex-col rounded-xl border border-border bg-card/60 p-5 text-left backdrop-blur-sm transition-colors hover:border-primary/40 hover:shadow-lg lg:p-6"
                aria-label={`Open ${cap.title} surface`}
              >
                <div className="flex items-baseline justify-between">
                  <span className={`font-mono text-[10px] font-medium uppercase tracking-[0.14em] ${toBrandAccent(cap.accent)}`}>
                    {cap.tagline}
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {cap.index}
                  </span>
                </div>
                <h3 className="mt-3 text-[16px] font-semibold text-foreground">
                  {cap.title}
                </h3>
                <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">
                  {cap.description}
                </p>
                <div className="mt-5 flex items-center gap-1.5 border-t border-border/60 pt-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground transition-colors group-hover:text-foreground">
                  <ArrowUpRight className="h-3 w-3 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" aria-hidden />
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
              className="pro-card-lift pro-focus group flex h-full w-full flex-col rounded-xl border border-dashed border-border bg-muted/30 p-5 text-left transition-colors hover:border-primary/40 hover:bg-muted/60 lg:p-6"
              aria-label="Open the command palette"
            >
              <div className="flex items-baseline justify-between">
                <span className="font-mono text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  ⌘K · Everything
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">06</span>
              </div>
              <h3 className="mt-3 text-[16px] font-semibold text-foreground">
                Command Palette
              </h3>
              <p className="mt-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">
                The master switchboard — every portal, every surface, every
                quick action. Press ⌘K (or Ctrl+K) anywhere to summon it.
              </p>
              <div className="mt-5 flex items-center gap-1.5 border-t border-border/60 pt-3 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground transition-colors group-hover:text-foreground">
                <ArrowUpRight className="h-3 w-3 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-foreground" aria-hidden />
                Open ⌘K
              </div>
            </button>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

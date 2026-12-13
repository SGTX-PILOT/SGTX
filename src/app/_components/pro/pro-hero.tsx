"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO HERO (SGTX brand 2026 light theme · polished)
// ═══════════════════════════════════════════════════════════════════════════════
// Pure-typography hero with a "settlement terminal" card:
//   • Slogan + dual CTA
//   • Settlement terminal card with a live progress bar, staggered gate
//     check draw-ins, and a verified footer (non-custodial · fee · T+0)
//   • Refined stats strip with hairline dividers
//   • Subtle scroll cue at the bottom
// No WebGL, no aurora, no imagery: content IS the design.

import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { ArrowRight, Check, ChevronDown } from "lucide-react";
import { ProInfoDialog } from "./pro-info-dialog";
import { HERO_STATS_GLOSSARY } from "./pro-glossary";

interface ProHeroProps {
  onNavigate: (route: string) => void;
  onExplorePortals: () => void;
}

// One governed settlement, rendered as data rows in the terminal card.
const SETTLEMENT_ROWS = [
  { gate: "G1", label: "Contract locked", detail: "QES · eIDAS", delay: 0.5 },
  { gate: "G2", label: "USTN minted", detail: "USTN-8F3A2C", delay: 0.9 },
  { gate: "G3", label: "Cargo verified", detail: "QC · AQL 1.0", delay: 1.3 },
  { gate: "G5", label: "Customs cleared", detail: "Nafeza · EG", delay: 1.7 },
  { gate: "G7", label: "Settlement executed", detail: "pain.001 · camt.054", delay: 2.1 },
] as const;

const HERO_STATS = [
  { value: "$24B", label: "Trade value routed", accent: false },
  { value: "212", label: "Countries covered", accent: false },
  { value: "12", label: "Purpose-built portals", accent: false },
  { value: "0", label: "Funds in custody", accent: true },
] as const;

export function ProHero({ onNavigate, onExplorePortals }: ProHeroProps) {
  const reduceMotion = useReducedMotion();
  const [progress, setProgress] = useState(reduceMotion ? 100 : 0);
  const [revealedGates, setRevealedGates] = useState<number[]>(reduceMotion ? SETTLEMENT_ROWS.map((_, i) => i) : []);
  const [statsOpen, setStatsOpen] = useState(false);

  // Animate the settlement progress bar + staggered gate reveals once mounted
  useEffect(() => {
    if (reduceMotion) return;
    const t = setTimeout(() => setProgress(100), 200);
    SETTLEMENT_ROWS.forEach((row, i) => {
      setTimeout(() => {
        setRevealedGates((prev) => (prev.includes(i) ? prev : [...prev, i]));
      }, row.delay * 1000);
    });
    return () => clearTimeout(t);
  }, [reduceMotion]);

  return (
    <section className="relative" aria-label="Introduction">
      {/* Dot-grid texture — barely-there structural cue, fades out downward */}
      <div aria-hidden className="pro-dot-grid pointer-events-none absolute inset-0 h-[520px]" />

      <div className="relative mx-auto max-w-6xl px-6 pb-16 pt-24 sm:pt-28 lg:px-8 lg:pb-20 lg:pt-36">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          {/* ── Left — slogan + CTAs ─────────────────────────────────────── */}
          <div>
            <motion.div
              initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-2.5 rounded-full border border-border bg-card/60 px-3.5 py-1.5"
            >
              <span
                aria-hidden
                className="pro-status h-1.5 w-1.5 rounded-full bg-primary"
              />
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
                Sovereign settlement infrastructure
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: reduceMotion ? 0 : 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="mt-7 text-[38px] font-semibold leading-[1.05] tracking-[-0.035em] text-foreground sm:text-5xl lg:text-[62px]"
            >
              Trade without counterparties.{" "}
              <br />
              Settle without custody.{" "}
              <br />
              <span className="bg-gradient-to-r from-[#254441] to-[#C05A2E] dark:from-[#8FB8AA] dark:to-[#E08050] bg-clip-text text-transparent">Govern without doubt.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 max-w-xl text-[16.5px] leading-relaxed text-muted-foreground"
            >
              SGTX is the constitutional operating system for global trade. One
              GTID, one USTN, twelve purpose-built portals — every step executed
              under Governor gates and settled bank-to-bank. Zero custody, end
              to end.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="mt-9 flex flex-wrap items-center gap-3"
            >
              <button
                onClick={() => onNavigate("/join")}
                className="pro-focus group inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-[14.5px] font-semibold text-primary-foreground shadow-sm transition-all hover:bg-primary/90"
              >
                Request Access
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
              <button
                onClick={onExplorePortals}
                className="pro-focus group inline-flex items-center gap-2 rounded-lg border border-border bg-card/60 px-6 py-3 text-[14.5px] font-semibold text-foreground transition-all hover:border-primary/40 hover:bg-muted/60"
              >
                Explore the 12 Portals
                <ArrowRight className="h-4 w-4 text-muted-foreground transition-all group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
              </button>
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.36 }}
              className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-[0.16em] text-muted-foreground"
            >
              <span>ISO 20022</span>
              <span aria-hidden className="text-muted-foreground/60">·</span>
              <span>SWIFT gpi</span>
              <span aria-hidden className="text-muted-foreground/60">·</span>
              <span>QES · eIDAS</span>
              <span aria-hidden className="text-muted-foreground/60">·</span>
              <span>OPA</span>
              <span aria-hidden className="text-muted-foreground/60">·</span>
              <span>WasmEdge</span>
            </motion.p>
          </div>

          {/* ── Right — settlement terminal card ─────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative"
          >
            {/* Subtle azure glow behind the card — the only decorative light */}
            <div
              aria-hidden
              className="pointer-events-none absolute -inset-4 -z-10 rounded-2xl opacity-60 blur-2xl"
              style={{
                background:
                  "radial-gradient(60% 50% at 60% 30%, rgba(46,139,232,0.10), transparent 70%)",
              }}
            />
            <div className="overflow-hidden rounded-xl border border-border bg-card/90 shadow-[0_12px_32px_-12px_rgba(15,42,82,0.15),0_24px_48px_-24px_rgba(15,42,82,0.10)] backdrop-blur">
              {/* Card header */}
              <div className="flex items-center justify-between border-b border-border/60 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1.5" aria-hidden>
                    <span className="h-2.5 w-2.5 rounded-full bg-muted" />
                    <span className="h-2.5 w-2.5 rounded-full bg-muted" />
                    <span className="h-2.5 w-2.5 rounded-full bg-muted" />
                  </div>
                  <span className="font-mono text-[11.5px] text-muted-foreground">
                    settlement · USTN-8F3A2C
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-primary">
                  <span className="pro-status h-1 w-1 rounded-full bg-primary" aria-hidden />
                  Settled
                </span>
              </div>

              {/* Gate rows */}
              <div role="table" aria-label="Governed settlement flow">
                {SETTLEMENT_ROWS.map((row, i) => {
                  const revealed = revealedGates.includes(i);
                  return (
                    <div
                      key={row.gate}
                      role="row"
                      className={`flex items-center justify-between gap-4 border-b border-border/60 px-5 py-3.5 transition-colors duration-300 last:border-b-0 ${
                        revealed ? "bg-muted/60" : "bg-muted/20"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-5 w-6 items-center justify-center rounded font-mono text-[9.5px] font-semibold transition-colors duration-300 ${
                            revealed
                              ? "bg-primary/10 text-primary"
                              : "bg-muted text-muted-foreground"
                          }`}
                          aria-hidden
                        >
                          {revealed ? row.gate : "·"}
                        </span>
                        <span
                          className={`truncate text-[13.5px] font-medium transition-colors duration-300 ${
                            revealed ? "text-foreground" : "text-muted-foreground"
                          }`}
                        >
                          {row.label}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span
                          className={`font-mono text-[11.5px] transition-colors duration-300 ${
                            revealed ? "text-muted-foreground" : "text-muted-foreground/70"
                          }`}
                        >
                          {row.detail}
                        </span>
                        {revealed ? (
                          <Check
                            className="pro-check h-3.5 w-3.5 text-primary"
                            aria-label={`${row.label} verified`}
                          />
                        ) : (
                          <span
                            className="h-3.5 w-3.5 rounded-full border border-border"
                            aria-hidden
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Live progress bar */}
              <div className="px-5 pb-3 pt-2">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted-foreground">
                    Settlement progress
                  </span>
                  <span className="pro-tnum font-mono text-[9.5px] font-semibold tabular-nums text-primary">
                    {progress}%
                  </span>
                </div>
                <div className="pro-progress-track h-1 w-full overflow-hidden rounded-full bg-muted!">
                  <div
                    className="pro-progress-fill h-full rounded-full bg-primary"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              {/* Card footer */}
              <div className="flex items-center justify-between border-t border-border/60 bg-muted/40 px-5 py-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  Non-custodial
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
                  Fee 0.144%
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-primary">
                  T+0
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* ── Stats strip — refined with hairline dividers ──────────────────── */}
      <div className="border-t border-border/60">
        <div className="mx-auto max-w-6xl px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4">
            {HERO_STATS.map((s, i) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setStatsOpen(true)}
                className={`pro-focus group relative bg-transparent px-6 py-8 text-left transition-colors hover:bg-muted/40 md:text-left ${
                  i < HERO_STATS.length - 1 ? "md:border-r md:border-border/60" : ""
                } ${i < 2 ? "border-b border-border/60 md:border-b-0" : ""}`}
                aria-label={`View metric: ${s.label}`}
              >
                <div
                  className={`pro-stat-num text-[28px] font-semibold md:text-[32px] ${
                    s.accent ? "text-primary" : "text-foreground"
                  }`}
                >
                  {s.value}
                </div>
                <div className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-muted-foreground">
                  {s.label}
                </div>
                {/* Hover affordance — reveals this stat is clickable */}
                <span
                  aria-hidden
                  className="absolute bottom-3 right-4 font-mono text-[8.5px] uppercase tracking-[0.18em] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                >
                  details →
                </span>
                {s.accent && (
                  <span
                    aria-hidden
                    className="absolute right-4 top-4 hidden h-1.5 w-1.5 rounded-full bg-primary md:block"
                  />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── Scroll cue ────────────────────────────────────────────────────── */}
      <div className="hidden justify-center pb-6 pt-2 sm:flex">
        <button
          onClick={() => document.getElementById("why")?.scrollIntoView({ behavior: "smooth" })}
          className="pro-focus group flex flex-col items-center gap-1 text-muted-foreground transition-colors hover:text-foreground"
          aria-label="Scroll to next section"
        >
          <span className="font-mono text-[9px] uppercase tracking-[0.22em]">Scroll</span>
          <ChevronDown className="pro-scroll-cue h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      {/* ── Stats glossary dialog — opened by clicking any stat tile ─────── */}
      <ProInfoDialog
        open={statsOpen}
        onOpenChange={setStatsOpen}
        eyebrow="Platform metrics"
        title="What the numbers mean"
        items={HERO_STATS_GLOSSARY}
      />
    </section>
  );
}

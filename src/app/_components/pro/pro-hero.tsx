"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO HERO (institutional light theme)
// ═══════════════════════════════════════════════════════════════════════════════
// Pure-typography hero: the platform slogan, dual CTA, and a "settlement
// terminal" card that shows a governed G1→G7 flow in monospace — data as the
// only visual. No WebGL, no aurora, no imagery: content IS the design.

import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";

interface ProHeroProps {
  onNavigate: (route: string) => void;
  onExplorePortals: () => void;
}

// One governed settlement, rendered as data rows in the terminal card.
const SETTLEMENT_ROWS = [
  { gate: "G1", label: "Contract locked", detail: "QES · eIDAS" },
  { gate: "G2", label: "USTN minted", detail: "USTN-8F3A2C" },
  { gate: "G3", label: "Cargo verified", detail: "QC · AQL 1.0" },
  { gate: "G5", label: "Customs cleared", detail: "Nafeza · EG" },
  { gate: "G7", label: "Settlement executed", detail: "pain.001 · camt.054" },
] as const;

const HERO_STATS = [
  { value: "$24B", label: "Trade value routed" },
  { value: "212", label: "Countries covered" },
  { value: "12", label: "Purpose-built portals" },
  { value: "0", label: "Funds in custody", accent: true },
] as const;

export function ProHero({ onNavigate, onExplorePortals }: ProHeroProps) {
  const reduceMotion = useReducedMotion();

  return (
    <section className="relative bg-white" aria-label="Introduction">
      <div className="mx-auto max-w-6xl px-6 pb-16 pt-28 sm:pt-32 lg:px-8 lg:pb-20 lg:pt-40">
        <div className="grid items-center gap-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          {/* ── Left — slogan + CTAs ─────────────────────────────────────── */}
          <div>
            <motion.div
              initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-2.5 rounded-full border border-stone-200 bg-stone-50 px-3.5 py-1.5"
            >
              <span
                aria-hidden
                className="h-1.5 w-1.5 rounded-full bg-emerald-600"
              />
              <span className="font-mono text-[11px] font-medium uppercase tracking-[0.18em] text-stone-500">
                Sovereign settlement infrastructure
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: reduceMotion ? 0 : 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
              className="mt-7 text-[38px] font-semibold leading-[1.05] tracking-[-0.035em] text-stone-900 sm:text-5xl lg:text-[62px]"
            >
              Trade without counterparties.
              <br />
              Settle without custody.
              <br />
              <span className="text-emerald-700">Govern without doubt.</span>
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: reduceMotion ? 0 : 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 max-w-xl text-[16.5px] leading-relaxed text-stone-600"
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
                className="group inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-6 py-3 text-[14.5px] font-semibold text-white shadow-[0_1px_2px_rgba(6,95,70,0.25)] transition-all hover:bg-emerald-800 hover:shadow-[0_4px_12px_-2px_rgba(6,95,70,0.35)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                Request Access
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </button>
              <button
                onClick={onExplorePortals}
                className="inline-flex items-center gap-2 rounded-lg border border-stone-400 bg-white px-6 py-3 text-[14.5px] font-semibold text-stone-900 transition-all hover:border-stone-500 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"
              >
                Explore the 12 Portals
              </button>
            </motion.div>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.6, delay: 0.36 }}
              className="mt-7 font-mono text-[11px] uppercase tracking-[0.16em] text-stone-500"
            >
              ISO 20022 · SWIFT gpi · QES · OPA · WasmEdge
            </motion.p>
          </div>

          {/* ── Right — settlement terminal card ─────────────────────────── */}
          <motion.div
            initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative"
          >
            <div className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-[0_1px_2px_rgba(28,25,23,0.04),0_12px_32px_-12px_rgba(28,25,23,0.12)]">
              {/* Card header */}
              <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <div className="flex gap-1.5" aria-hidden>
                    <span className="h-2.5 w-2.5 rounded-full bg-stone-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-stone-200" />
                    <span className="h-2.5 w-2.5 rounded-full bg-stone-200" />
                  </div>
                  <span className="font-mono text-[11.5px] text-stone-500">
                    settlement · USTN-8F3A2C
                  </span>
                </div>
                <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-emerald-700">
                  Settled
                </span>
              </div>

              {/* Gate rows */}
              <div role="table" aria-label="Governed settlement flow">
                {SETTLEMENT_ROWS.map((row) => (
                  <div
                    key={row.gate}
                    role="row"
                    className="flex items-center justify-between gap-4 border-b border-stone-50 px-5 py-3.5 last:border-b-0"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="font-mono text-[11px] font-medium text-stone-500">
                        {row.gate}
                      </span>
                      <span className="truncate text-[13.5px] font-medium text-stone-800">
                        {row.label}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2.5">
                      <span className="font-mono text-[11.5px] text-stone-600">
                        {row.detail}
                      </span>
                      <Check
                        className="h-3.5 w-3.5 text-emerald-600"
                        aria-label={`${row.label} verified`}
                      />
                    </div>
                  </div>
                ))}
              </div>

              {/* Card footer */}
              <div className="flex items-center justify-between border-t border-stone-100 bg-stone-50/70 px-5 py-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-400">
                  Non-custodial
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-400">
                  Fee 0.144%
                </span>
                <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-400">
                  T+0
                </span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>

      {/* ── Stats strip ─────────────────────────────────────────────────────── */}
      <div className="border-t border-stone-200">
        <div className="mx-auto max-w-6xl px-6 lg:px-8">
          <div className="grid grid-cols-2 gap-px bg-stone-200 md:grid-cols-4">
            {HERO_STATS.map((s) => (
              <div key={s.label} className="bg-white px-2 py-8 text-center sm:px-6 md:text-left">
                <div
                  className={`text-[28px] font-semibold tabular-nums tracking-[-0.02em] md:text-[32px] ${
                    s.accent ? "text-emerald-700" : "text-stone-900"
                  }`}
                >
                  {s.value}
                </div>
                <div className="mt-1.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-stone-500">
                  {s.label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

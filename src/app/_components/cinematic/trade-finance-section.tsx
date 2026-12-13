"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, Clock, Activity, FileText, Package, ShieldCheck, AlertTriangle, CheckCircle2, ArrowRight } from "lucide-react";
import {
  TRADE_FINANCE_INSTRUMENTS, TRADE_FINANCE_CATEGORIES, TRADE_FINANCE_SUMMARY,
  type TradeFinanceInstrument,
} from "@/lib/sgtx/landing/trade-finance-instruments";
import { TRANSACTION_CLOCKS } from "@/lib/sgtx/landing/landing-catalog";

// ═══════════════════════════════════════════════════════════════════════════════
// §10 + §19 — CINEMATIC TRADE FINANCE + TRANSACTION STATE SECTION
// ═══════════════════════════════════════════════════════════════════════════════
// Part 1: Trade Finance Instruments (LC, SBLC, BG, Collection, Deferred, B2B LC,
//          Cargo Insurance, Customs Bond, Force Majeure, Shipper's Declaration)
// Part 2: Transaction State Vector — 8 canonical clocks that track every trade
// ═══════════════════════════════════════════════════════════════════════════════

const CLOCK_ICONS = [Activity, FileText, Clock, FileText, Package, AlertTriangle, CheckCircle2, ShieldCheck];
const CLOCK_COLORS = ["#60a5fa", "#22d3ee", "#34d399", "#a78bfa", "#fbbf24", "#f87171", "#e879f9", "#34d399"];

export function TradeFinanceSection() {
  const [tab, setTab] = useState<"instruments" | "clocks">("instruments");
  const [selected, setSelected] = useState<TradeFinanceInstrument | null>(null);
  const [activeCat, setActiveCat] = useState<string>("All");

  const filtered = activeCat === "All"
    ? TRADE_FINANCE_INSTRUMENTS
    : TRADE_FINANCE_INSTRUMENTS.filter(i => i.category === activeCat);

  return (
    <section id="finance" className="relative py-28 lg:py-36 px-5 lg:px-8">
      <div className="absolute inset-0 pointer-events-none" aria-hidden
        style={{ background: "radial-gradient(ellipse 60% 40% at 50% 40%, rgba(96,165,250,0.05) 0%, transparent 70%)" }} />

      <div className="max-w-[1400px] mx-auto relative">
        {/* Label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }} transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-[0.3em]">§ 15 · Trade Finance & Transaction State</span>
          <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6 }}
          className="text-[clamp(1.75rem,4.5vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white max-w-3xl mb-4"
        >
          10 trade finance instruments.
          <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(120deg,#34d399,#60a5fa)" }}> 8 canonical clocks.</span>
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, delay: 0.15 }}
          className="max-w-2xl text-[14px] lg:text-[15px] text-slate-400 leading-relaxed mb-8"
        >
          Letters of credit, standby LCs, bank guarantees, documentary collections,
          deferred payments, back-to-back LCs, cargo insurance, customs bonds, force
          majeure, and shipper's declarations — all non-custodial, all governor-gated.
          Plus the 8-clock transaction state-vector that tracks every trade.
        </motion.p>

        {/* Tab toggle */}
        <div className="flex items-center gap-1 mb-6 p-1 rounded-lg bg-white/[0.04] border border-white/[0.06] w-fit">
          <TabBtn label="Trade Finance Instruments" count={TRADE_FINANCE_SUMMARY.total} active={tab === "instruments"} onClick={() => setTab("instruments")} />
          <TabBtn label="Transaction State (8 Clocks)" count={8} active={tab === "clocks"} onClick={() => setTab("clocks")} />
        </div>

        {/* Content */}
        <AnimatePresence mode="wait">
          {tab === "instruments" ? (
            <motion.div key="instruments"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              {/* Category filter */}
              <div className="flex flex-wrap gap-2 mb-4">
                <CatBtn label="All" active={activeCat === "All"} onClick={() => setActiveCat("All")} count={TRADE_FINANCE_INSTRUMENTS.length} color="#94a3b8" />
                {TRADE_FINANCE_CATEGORIES.map(c => (
                  <CatBtn key={c.name} label={c.name} active={activeCat === c.name} onClick={() => setActiveCat(c.name)} count={TRADE_FINANCE_INSTRUMENTS.filter(i => i.category === c.name).length} color={c.color} />
                ))}
              </div>

              {/* Instruments grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {filtered.map((inst, i) => {
                  const Icon = inst.icon;
                  return (
                    <motion.button key={inst.name}
                      initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: i * 0.03 }}
                      onClick={() => setSelected(inst)}
                      className="group relative p-4 rounded-xl border border-white/[0.06] bg-white/[0.02] hover:border-white/[0.14] transition-all text-left overflow-hidden"
                    >
                      <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                        style={{ background: `radial-gradient(circle at 50% 0%, ${inst.accent}12 0%, transparent 65%)` }} />
                      <div className="relative">
                        <div className="flex items-start justify-between mb-2.5">
                          <div className="w-9 h-9 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
                            style={{ background: `${inst.accent}15`, border: `1px solid ${inst.accent}30` }}>
                            <Icon className="w-4 h-4" style={{ color: inst.accent }} />
                          </div>
                          <span className="text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">● live</span>
                        </div>
                        <h3 className="text-[13px] font-semibold text-white mb-1">{inst.name}</h3>
                        <p className="text-[10px] text-slate-400 leading-snug line-clamp-2">{inst.description.slice(0, 90)}…</p>
                        <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/[0.04]">
                          <span className="text-[8px] font-mono text-slate-600">{inst.specRef}</span>
                          <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-white transition-colors" />
                        </div>
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <motion.div key="clocks"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {TRANSACTION_CLOCKS.map((clock, i) => {
                  const Icon = CLOCK_ICONS[i % CLOCK_ICONS.length];
                  const color = CLOCK_COLORS[i % CLOCK_COLORS.length];
                  return (
                    <motion.div key={i}
                      initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: i * 0.05 }}
                      className="p-4 rounded-xl border border-white/[0.06] bg-white/[0.02]"
                    >
                      <div className="flex items-center gap-2 mb-2">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${color}15`, border: `1px solid ${color}30` }}>
                          <Icon className="w-4 h-4" style={{ color }} />
                        </div>
                        <span className="text-[11px] font-mono font-bold" style={{ color }}>#{i + 1}</span>
                      </div>
                      <h3 className="text-[13px] font-semibold text-white mb-1">{clock.clock}</h3>
                      <p className="text-[10px] text-slate-400 leading-snug">{clock.desc}</p>
                    </motion.div>
                  );
                })}
              </div>
              <div className="mt-4 p-3 rounded-lg border border-white/[0.06] bg-white/[0.02] text-[10px] text-slate-500 font-mono">
                <span className="text-cyan-300">§19 Canonical Transaction State:</span> all 8 clocks are derived from events + external facts + policy. No subsystem may silently redefine canonical transaction truth. Service-local statuses are operational projections only.
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Detail modal */}
        <AnimatePresence>
          {selected && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 z-[80] bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl flex items-center justify-center p-4 lg:p-8"
              onClick={() => setSelected(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.97, opacity: 0 }}
                transition={{ duration: 0.3 }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-lg w-full p-6 rounded-2xl border bg-[#050816]/95 shadow-2xl"
                style={{ borderColor: `${selected.accent}30` }}
              >
                {(() => {
                  const Icon = selected.icon;
                  return (
                    <>
                      <div className="flex items-start gap-3 mb-4">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                          style={{ background: `${selected.accent}15`, border: `1px solid ${selected.accent}40` }}>
                          <Icon className="w-6 h-6" style={{ color: selected.accent }} />
                        </div>
                        <div>
                          <h3 className="text-[17px] font-bold text-white">{selected.name}</h3>
                          <p className="text-[10px] font-mono text-slate-500 mt-0.5">{selected.specRef} · {selected.category}</p>
                        </div>
                      </div>
                      <p className="text-[12.5px] text-slate-400 leading-relaxed mb-4">{selected.description}</p>
                      <div className="mb-4">
                        <h4 className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-2">Lifecycle ({selected.lifecycle.length} steps)</h4>
                        <div className="space-y-1">
                          {selected.lifecycle.map((step, i) => (
                            <div key={i} className="flex items-center gap-2 text-[11px] p-1.5 rounded bg-white/[0.02]">
                              <span className="w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold font-mono flex-shrink-0"
                                style={{ background: `${selected.accent}15`, color: selected.accent }}>{i + 1}</span>
                              <span className="text-slate-300">{step}</span>
                              {i < selected.lifecycle.length - 1 && <ArrowRight className="w-3 h-3 text-slate-700 ml-auto hidden lg:block" />}
                            </div>
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-mono px-2 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">● {selected.status}</span>
                        <button onClick={() => setSelected(null)} className="text-[11px] text-slate-400 hover:text-white transition-colors">Close</button>
                      </div>
                    </>
                  );
                })()}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

function TabBtn({ label, count, active, onClick }: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-md transition-all ${active ? "bg-white/[0.08] text-white" : "text-slate-400 hover:text-white"}`}>
      {label}
      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300">{count}</span>
    </button>
  );
}

function CatBtn({ label, active, onClick, count, color }: { label: string; active: boolean; onClick: () => void; count: number; color: string }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-lg transition-all ${active ? "text-white border" : "text-slate-400 hover:text-white border border-transparent hover:bg-white/[0.04]"}`}
      style={active ? { background: `${color}15`, borderColor: `${color}40` } : undefined}>
      {label}
      <span className="text-[9px] font-mono px-1 py-0.5 rounded-full bg-white/10 text-slate-400">{count}</span>
    </button>
  );
}

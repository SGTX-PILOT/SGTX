"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight } from "lucide-react";
import {
  CAPABILITIES, CAPABILITY_CATEGORIES, CAPABILITY_SUMMARY,
  type CapabilityCategory, type Capability,
} from "@/lib/sgtx/landing/platform-capabilities";

// ═══════════════════════════════════════════════════════════════════════════════
// §2.4 — CINEMATIC PLATFORM CAPABILITIES SECTION
// ═══════════════════════════════════════════════════════════════════════════════
// Surfaces ALL 21 key platform capabilities from the v18 blueprint across
// 6 categories. Users can filter by category + click any capability for
// full description + spec reference.
// ═══════════════════════════════════════════════════════════════════════════════

export function PlatformCapabilitiesSection() {
  const [activeCategory, setActiveCategory] = useState<CapabilityCategory | "All">("All");
  const [selected, setSelected] = useState<Capability | null>(null);

  const filtered = activeCategory === "All"
    ? CAPABILITIES
    : CAPABILITIES.filter(c => c.category === activeCategory);

  return (
    <section id="capabilities" className="relative py-28 lg:py-36 px-5 lg:px-8">
      <div className="absolute inset-0 pointer-events-none" aria-hidden
        style={{ background: "radial-gradient(ellipse 60% 40% at 50% 40%, rgba(96,165,250,0.05) 0%, transparent 70%)" }} />

      <div className="max-w-[1400px] mx-auto relative">
        {/* Label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }} transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="text-[11px] font-mono text-blue-400 uppercase tracking-[0.3em]">§ 14 · Platform Capabilities</span>
          <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6 }}
          className="text-[clamp(1.75rem,4.5vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white max-w-3xl mb-4"
        >
          21 capabilities across
          <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(120deg,#60a5fa,#a78bfa)" }}> 6 categories.</span>
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, delay: 0.15 }}
          className="max-w-2xl text-[14px] lg:text-[15px] text-slate-400 leading-relaxed mb-8"
        >
          Every capability from the v18 blueprint — from Smart Inbox to Trust
          Passport to Passkey Recovery. Click any card for the full spec
          reference. All live, all governor-gated, all Loom-audited.
        </motion.p>

        {/* Summary stats */}
        <motion.div
          initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.2 }}
          className="grid grid-cols-3 gap-3 mb-8 max-w-md"
        >
          <div className="p-3 rounded-xl border border-white/[0.06] bg-white/[0.02] text-center">
            <div className="text-[22px] font-bold text-emerald-300">{CAPABILITY_SUMMARY.live}</div>
            <div className="text-[9px] text-slate-500 uppercase tracking-wider">Live</div>
          </div>
          <div className="p-3 rounded-xl border border-white/[0.06] bg-white/[0.02] text-center">
            <div className="text-[22px] font-bold text-white">{CAPABILITY_SUMMARY.total}</div>
            <div className="text-[9px] text-slate-500 uppercase tracking-wider">Total</div>
          </div>
          <div className="p-3 rounded-xl border border-white/[0.06] bg-white/[0.02] text-center">
            <div className="text-[22px] font-bold text-blue-300">{CAPABILITY_SUMMARY.categories}</div>
            <div className="text-[9px] text-slate-500 uppercase tracking-wider">Categories</div>
          </div>
        </motion.div>

        {/* Category filter */}
        <div className="flex flex-wrap gap-2 mb-6">
          <CatBtn label="All" active={activeCategory === "All"} onClick={() => setActiveCategory("All")} color="#94a3b8" count={CAPABILITIES.length} />
          {CAPABILITY_CATEGORIES.map(cat => (
            <CatBtn key={cat.name} label={cat.name} active={activeCategory === cat.name} onClick={() => setActiveCategory(cat.name)} color={cat.color} count={CAPABILITIES.filter(c => c.category === cat.name).length} />
          ))}
        </div>

        {/* Capabilities grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <AnimatePresence mode="popLayout">
            {filtered.map((cap, i) => {
              const Icon = cap.icon;
              const catMeta = CAPABILITY_CATEGORIES.find(c => c.name === cap.category)!;
              return (
                <motion.button key={cap.name}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.3, delay: i * 0.03 }}
                  onClick={() => setSelected(cap)}
                  className="group relative p-4 rounded-xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm hover:border-white/[0.14] transition-all text-left overflow-hidden"
                >
                  <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                    style={{ background: `radial-gradient(circle at 50% 0%, ${catMeta.color}10 0%, transparent 65%)` }} />
                  <div className="relative">
                    <div className="flex items-start justify-between mb-2.5">
                      <div className="w-9 h-9 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110"
                        style={{ background: `${catMeta.color}15`, border: `1px solid ${catMeta.color}30` }}>
                        <Icon className="w-4 h-4" style={{ color: catMeta.color }} />
                      </div>
                      <span className="text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">● live</span>
                    </div>
                    <h3 className="text-[13px] font-semibold text-white mb-1 leading-tight">{cap.name}</h3>
                    <p className="text-[10px] text-slate-400 leading-snug line-clamp-2">{cap.description.slice(0, 90)}…</p>
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-white/[0.04]">
                      <span className="text-[8px] font-mono text-slate-600">{cap.specRef}</span>
                      <ChevronRight className="w-3 h-3 text-slate-600 group-hover:text-white transition-colors" />
                    </div>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>

        {/* Detail modal */}
        <AnimatePresence>
          {selected && (
            <motion.div
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="fixed inset-0 z-[80] bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl flex items-center justify-center p-4 lg:p-8"
              onClick={() => setSelected(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.97, opacity: 0 }}
                transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-lg w-full p-6 rounded-2xl border bg-[#050816]/95 shadow-2xl"
                style={{ borderColor: `${CAPABILITY_CATEGORIES.find(c => c.name === selected.category)!.color}30` }}
              >
                {(() => {
                  const Icon = selected.icon;
                  const catMeta = CAPABILITY_CATEGORIES.find(c => c.name === selected.category)!;
                  return (
                    <>
                      <div className="flex items-start gap-3 mb-4">
                        <div className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                          style={{ background: `${catMeta.color}15`, border: `1px solid ${catMeta.color}40` }}>
                          <Icon className="w-6 h-6" style={{ color: catMeta.color }} />
                        </div>
                        <div>
                          <h3 className="text-[17px] font-bold text-white">{selected.name}</h3>
                          <p className="text-[10px] font-mono text-slate-500 mt-0.5">{selected.specRef} · {selected.category}</p>
                        </div>
                      </div>
                      <p className="text-[12.5px] text-slate-400 leading-relaxed mb-4">{selected.description}</p>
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

function CatBtn({ label, active, onClick, color, count }: { label: string; active: boolean; onClick: () => void; color: string; count: number }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-lg transition-all ${
        active ? "text-white border" : "text-slate-400 hover:text-white border border-transparent hover:bg-white/[0.04]"
      }`}
      style={active ? { background: `${color}15`, borderColor: `${color}40` } : undefined}
    >
      {label}
      <span className="text-[9px] font-mono px-1 py-0.5 rounded-full bg-white/10 text-slate-400">{count}</span>
    </button>
  );
}

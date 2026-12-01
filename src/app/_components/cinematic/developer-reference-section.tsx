"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Database, Server, Lock, Globe2, Check, ChevronRight } from "lucide-react";
import {
  MODEL_DOMAINS, API_CATEGORIES, DEV_REF_SUMMARY,
} from "@/lib/sgtx/landing/developer-reference";

// ═══════════════════════════════════════════════════════════════════════════════
// §17 + §18 — CINEMATIC DEVELOPER REFERENCE SECTION
// ═══════════════════════════════════════════════════════════════════════════════
// Surfaces the complete data model (403 Prisma models) + API endpoint index
// (1,796 routes). Developers, auditors, and partners can verify completeness.
// ═══════════════════════════════════════════════════════════════════════════════

export function DeveloperReferenceSection() {
  const [tab, setTab] = useState<"models" | "apis">("models");

  return (
    <section id="dev" className="relative py-28 lg:py-36 px-5 lg:px-8">
      <div className="absolute inset-0 pointer-events-none" aria-hidden
        style={{ background: "radial-gradient(ellipse 60% 40% at 50% 40%, rgba(34,211,238,0.05) 0%, transparent 70%)" }} />

      <div className="max-w-[1400px] mx-auto relative">
        {/* Label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }} transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="text-[11px] font-mono text-cyan-400 uppercase tracking-[0.3em]">§ 16 · Developer Reference</span>
          <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6 }}
          className="text-[clamp(1.75rem,4.5vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white max-w-3xl mb-4"
        >
          403 data models. 1,796 API routes.
          <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(120deg,#22d3ee,#60a5fa)" }}> Complete.</span>
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, delay: 0.15 }}
          className="max-w-2xl text-[14px] lg:text-[15px] text-slate-400 leading-relaxed mb-8"
        >
          The complete data model (§17) and API endpoint index (§18) from the v18
          blueprint. Every domain, every route, every model — auditable, verifiable,
          and externally accessible via public read endpoints.
        </motion.p>

        {/* Summary stats */}
        <motion.div
          initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.5, delay: 0.2 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6"
        >
          <Stat icon={Database} label="Prisma models" value={DEV_REF_SUMMARY.totalModels} color="#60a5fa" />
          <Stat icon={Server} label="API routes" value={DEV_REF_SUMMARY.totalApiRoutes} color="#22d3ee" />
          <Stat icon={Database} label="Model domains" value={DEV_REF_SUMMARY.modelDomains} color="#a78bfa" />
          <Stat icon={Globe2} label="Public APIs" value={DEV_REF_SUMMARY.publicRoutes} color="#34d399" sub={`of ${DEV_REF_SUMMARY.apiCategories}`} />
        </motion.div>

        {/* Tab toggle */}
        <div className="flex items-center gap-1 mb-6 p-1 rounded-lg bg-white/[0.04] border border-white/[0.06] w-fit">
          <TabBtn label="Data Model (§17)" count={DEV_REF_SUMMARY.totalModels} active={tab === "models"} onClick={() => setTab("models")} icon={Database} />
          <TabBtn label="API Index (§18)" count={DEV_REF_SUMMARY.totalApiRoutes} active={tab === "apis"} onClick={() => setTab("apis")} icon={Server} />
        </div>

        {/* Content */}
        <AnimatePresence mode="wait">
          {tab === "models" ? (
            <motion.div key="models"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {MODEL_DOMAINS.map((d, i) => {
                  const Icon = d.icon;
                  return (
                    <motion.div key={d.name}
                      initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: i * 0.04 }}
                      className="p-4 rounded-xl border border-white/[0.06] bg-white/[0.02]"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${d.color}15`, border: `1px solid ${d.color}30` }}>
                            <Icon className="w-4 h-4" style={{ color: d.color }} />
                          </div>
                          <span className="text-[13px] font-semibold text-white">{d.name}</span>
                        </div>
                        <span className="text-[18px] font-bold" style={{ color: d.color }}>{d.modelCount}</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {d.keyModels.map(m => (
                          <span key={m} className="text-[8.5px] font-mono px-1.5 py-0.5 rounded bg-white/[0.04] text-slate-400 border border-white/[0.06]">{m}</span>
                        ))}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
              <div className="mt-3 p-3 rounded-lg border border-white/[0.06] bg-white/[0.02] text-[10px] text-slate-500 font-mono">
                <span className="text-cyan-300">§17 Complete Data Model:</span> PostgreSQL schema (403 models). Per-tenant RLS. Per-tenant encryption keys. Air-gap capable. All models versioned with migration history.
              </div>
            </motion.div>
          ) : (
            <motion.div key="apis"
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.25 }}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {API_CATEGORIES.map((c, i) => {
                  const Icon = c.icon;
                  return (
                    <motion.div key={c.name}
                      initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3, delay: i * 0.04 }}
                      className="p-4 rounded-xl border border-white/[0.06] bg-white/[0.02]"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${c.color}15`, border: `1px solid ${c.color}30` }}>
                            <Icon className="w-4 h-4" style={{ color: c.color }} />
                          </div>
                          <span className="text-[13px] font-semibold text-white">{c.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-bold" style={{ color: c.color }}>{c.routeCount}</span>
                          {c.publicAccess ? (
                            <span className="flex items-center gap-0.5 text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"><Check className="w-2.5 h-2.5" /> public</span>
                          ) : (
                            <span className="flex items-center gap-0.5 text-[8px] font-mono px-1.5 py-0.5 rounded-full bg-slate-500/10 text-slate-400 border border-slate-500/20"><Lock className="w-2.5 h-2.5" /> auth</span>
                          )}
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        {c.keyRoutes.map(r => (
                          <div key={r} className="text-[9px] font-mono text-slate-500 truncate">{r}</div>
                        ))}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
              <div className="mt-3 p-3 rounded-lg border border-white/[0.06] bg-white/[0.02] text-[10px] text-slate-500 font-mono">
                <span className="text-cyan-300">§18 API Endpoint Index:</span> 1,796 routes across 10 categories. Public read endpoints are rate-limited (50 req/min). Authenticated endpoints use JWT + Governor gating. All mutations pass through G1-G7.
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

function Stat({ icon: Icon, label, value, color, sub }: { icon: any; label: string; value: number; color: string; sub?: string }) {
  return (
    <div className="p-3 rounded-xl border border-white/[0.06] bg-white/[0.02] text-center">
      <Icon className="w-4 h-4 mx-auto mb-1.5" style={{ color }} />
      <div className="text-[22px] font-bold text-white">{value.toLocaleString()}</div>
      <div className="text-[9px] text-slate-500 uppercase tracking-wider mt-0.5">{label}{sub ? ` (${sub})` : ""}</div>
    </div>
  );
}

function TabBtn({ label, count, active, onClick, icon: Icon }: { label: string; count: number; active: boolean; onClick: () => void; icon: any }) {
  return (
    <button onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-medium rounded-md transition-all ${active ? "bg-white/[0.08] text-white" : "text-slate-400 hover:text-white"}`}>
      <Icon className="w-3 h-3" /> {label}
      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-white/10 text-slate-300">{count.toLocaleString()}</span>
    </button>
  );
}

"use client";

import { useState, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronRight, Clock, DollarSign, Package, FileText, CheckCircle2, AlertTriangle, XCircle, ArrowRight, ExternalLink, RotateCcw } from "lucide-react";
import { TRANSPORT_MODES, STATUS_META, type TransportModeProfile } from "@/lib/sgtx/payments/transport-modes";
import { AirFreightSurface } from "./air-freight-surface";
import { RoRoSurface } from "./roro-surface";
import { MultiModalSurface } from "./multimodal-surface";
import { ReverseTradeSurface } from "./reverse-trade-surface";

// ═══════════════════════════════════════════════════════════════════════════════
// §12 — CINEMATIC TRANSPORT MODES SECTION
// ═══════════════════════════════════════════════════════════════════════════════
// Showcases the 5 freight modes: Sea, Air, Trucking, RoRo, Multi-Modal.
// Each mode: status badge, speed, cost, equipment, documents, milestones, workflow.
// Users can click any mode to see its full workflow.
// ═══════════════════════════════════════════════════════════════════════════════

type SurfaceKind = "air" | "roro" | "multimodal" | "reverse-trade";

export function TransportModesSection() {
  const [selectedMode, setSelectedMode] = useState<TransportModeProfile>(TRANSPORT_MODES[0]);
  // Surface modal state — which (if any) surface is currently open.
  // Each surface is a cinematic modal exposing the full lifecycle of one transport engine.
  const [openSurface, setOpenSurface] = useState<SurfaceKind | null>(null);

  const closeSurface = useCallback(() => setOpenSurface(null), []);

  // Open a surface modal AND dispatch the `sgtx:open-surface` custom event
  // so the global toast-feedback listener can fire an "Opening surface" toast.
  // The Command Palette dispatches the SAME event when a user picks a surface
  // via Cmd+K — the listener below catches it and opens the right surface here.
  const handleOpenSurface = useCallback(
    (kind: SurfaceKind) => {
      setOpenSurface(kind);
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("sgtx:open-surface", { detail: kind })
        );
      }
    },
    []
  );

  // ── Command Palette integration ────────────────────────────────────────
  // Listen for `sgtx:open-surface` events with detail = 'air' | 'roro' |
  // 'multimodal' | 'reverse-trade' (the 4 surfaces this section owns).
  // Events with detail = 'canonical' are handled by CanonicalEvidenceSection.
  // The event may be dispatched by:
  //   • This section's own handleOpenSurface (above) — harmless duplicate,
  //     already-open surface just re-opens same one.
  //   • The Command Palette when the user selects "Air Freight Surface" etc.
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (
        detail === "air" ||
        detail === "roro" ||
        detail === "multimodal" ||
        detail === "reverse-trade"
      ) {
        // Only open if not already open (avoid double-set when triggered from
        // our own button which already called setOpenSurface).
        setOpenSurface((prev) => (prev === detail ? prev : detail));
      }
    };
    window.addEventListener("sgtx:open-surface", handler);
    return () => window.removeEventListener("sgtx:open-surface", handler);
  }, []);

  return (
    <section id="freight" className="relative py-28 lg:py-36 px-5 lg:px-8">
      <div className="absolute inset-0 pointer-events-none" aria-hidden
        style={{ background: "radial-gradient(ellipse 60% 40% at 50% 40%, rgba(56,189,248,0.06) 0%, transparent 70%)" }} />

      <div className="max-w-[1400px] mx-auto relative">
        {/* Label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }} transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="text-[11px] font-mono text-sky-400 uppercase tracking-[0.3em]">§ 13 · Five Freight Modes</span>
          <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6 }}
          className="text-[clamp(1.75rem,4.5vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white max-w-3xl mb-4"
        >
          Sea, air, road, RoRo,
          <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(120deg,#38bdf8,#818cf8)" }}> and multi-modal.</span>
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, delay: 0.15 }}
          className="max-w-2xl text-[14px] lg:text-[15px] text-slate-400 leading-relaxed mb-10"
        >
          Five first-class freight engines cover every physical execution path.
          Each mode has its own milestones, documents, equipment, and workflow —
          all milestone-gated against the USTN state-vector. Click any mode to
          see its full workflow, then open the surface to explore the live lifecycle.
        </motion.p>

        {/* Mode selector tabs */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-8">
          {TRANSPORT_MODES.map((m, i) => {
            const Icon = m.icon;
            const statusMeta = STATUS_META[m.status];
            const active = selectedMode.mode === m.mode;
            return (
              <motion.button key={m.mode}
                initial={{ opacity: 0, y: 12 }} whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }} transition={{ duration: 0.4, delay: i * 0.05 }}
                onClick={() => setSelectedMode(m)}
                className={`relative p-3 rounded-xl border text-left transition-all ${
                  active ? "border-white/[0.15] bg-white/[0.06]" : "border-white/[0.06] bg-white/[0.02] hover:border-white/[0.1]"
                }`}
              >
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: m.accentSoft, border: `1px solid ${m.accent}30` }}>
                    <Icon className="w-4 h-4" style={{ color: m.accent }} />
                  </div>
                  <span className="text-[13px] font-semibold text-white">{m.shortLabel}</span>
                </div>
                <div className="flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full" style={{ background: statusMeta.color }} />
                  <span className="text-[9px] font-mono uppercase tracking-wider" style={{ color: statusMeta.color }}>{statusMeta.label}</span>
                </div>
              </motion.button>
            );
          })}
        </div>

        {/* Selected mode detail */}
        <AnimatePresence mode="wait">
          <motion.div key={selectedMode.mode}
            initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.3 }}
          >
            <ModeDetail mode={selectedMode} onOpenSurface={handleOpenSurface} />
          </motion.div>
        </AnimatePresence>

        {/* Reverse-Trade Lineage surface launcher (cross-cutting — not tied to one mode) */}
        <motion.div
          initial={{ opacity: 0, y: 16 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }} transition={{ duration: 0.6, delay: 0.2 }}
          className="mt-6 rounded-2xl border border-rose-500/15 bg-gradient-to-r from-rose-950/20 via-transparent to-transparent p-5 flex flex-col lg:flex-row lg:items-center gap-4"
        >
          <div className="flex items-start gap-3 flex-1">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: "rgba(225,29,72,0.14)", border: "1px solid rgba(225,29,72,0.30)" }}>
              <RotateCcw className="w-5 h-5" style={{ color: "#fb7185" }} />
            </div>
            <div>
              <h3 className="text-[15px] font-bold text-white mb-1">Reverse-Trade Lineage</h3>
              <p className="text-[12px] text-slate-400 leading-relaxed">
                Parent / child USTN lineage for returns, recovery, distressed cargo, and replacements —
                per G-06. Authorisation workflow, financial adjustments, and the canonical 7-condition
                closure check. Each child carries an independent lifecycle history traceably linked to the parent.
              </p>
            </div>
          </div>
          <button
            onClick={() => handleOpenSurface("reverse-trade")}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-[12px] font-semibold text-white bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 transition-colors flex-shrink-0"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Lineage Surface
          </button>
        </motion.div>
      </div>

      {/* ── Surface modals ──────────────────────────────────────────────────── */}
      <AirFreightSurface open={openSurface === "air"} onClose={closeSurface} />
      <RoRoSurface open={openSurface === "roro"} onClose={closeSurface} />
      <MultiModalSurface open={openSurface === "multimodal"} onClose={closeSurface} />
      <ReverseTradeSurface open={openSurface === "reverse-trade"} onClose={closeSurface} />
    </section>
  );
}

// ── MODE DETAIL ──────────────────────────────────────────────────────────────
function ModeDetail({
  mode: m,
  onOpenSurface,
}: {
  mode: TransportModeProfile;
  onOpenSurface: (kind: "air" | "roro" | "multimodal") => void;
}) {
  const Icon = m.icon;
  const statusMeta = STATUS_META[m.status];
  const StatusIcon = m.status === "COMPLETE" ? CheckCircle2 : m.status === "PARTIAL" ? AlertTriangle : XCircle;

  // Determine whether this mode has a cinematic surface to open.
  // Sea and Trucking are surfaced via the SHIP/LSP portals respectively —
  // Air, RoRo, and Multi-Modal each have a dedicated surface modal here.
  const surfaceKind: "air" | "roro" | "multimodal" | null =
    m.mode === "AIR" ? "air" :
    m.mode === "RORO" ? "roro" :
    m.mode === "MULTI_MODAL" ? "multimodal" :
    null;

  return (
    <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] backdrop-blur-sm overflow-hidden">
      {/* Header */}
      <header className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between gap-3 flex-wrap"
        style={{ background: `linear-gradient(to right, ${m.accentSoft}, transparent)` }}>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: m.accentSoft, border: `1px solid ${m.accent}40` }}>
            <Icon className="w-5 h-5" style={{ color: m.accent }} />
          </div>
          <div>
            <h3 className="text-[16px] font-bold text-white">{m.label}</h3>
            <p className="text-[10px] font-mono text-slate-400">{m.portal} · {m.specRef}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <StatusIcon className="w-3.5 h-3.5" style={{ color: statusMeta.color }} />
          <span className="text-[10px] font-mono px-2 py-1 rounded-full" style={{ background: `${statusMeta.color}15`, color: statusMeta.color, border: `1px solid ${statusMeta.color}30` }}>
            {statusMeta.label}
          </span>
          {surfaceKind && (
            <button
              onClick={() => onOpenSurface(surfaceKind)}
              className="flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-lg text-white transition-colors"
              style={{
                background: `${m.accent}20`,
                border: `1px solid ${m.accent}50`,
                color: m.accent,
              }}
              aria-label={`Open ${m.label} surface`}
            >
              <ExternalLink className="w-3 h-3" /> Open Surface
            </button>
          )}
        </div>
      </header>

      {/* Body */}
      <div className="p-5">
        {/* Description */}
        <p className="text-[12px] text-slate-400 leading-relaxed mb-4">{m.description}</p>

        {/* Quick stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <Stat icon={Clock} label="Speed" value={m.speed} color={m.accent} />
          <Stat icon={DollarSign} label="Cost range" value={m.costRange} color="#34d399" />
          <Stat icon={Package} label="Best for" value={m.bestFor} color="#60a5fa" />
          <Stat icon={Clock} label="Transit time" value={m.typicalTransitTime} color="#fbbf24" />
        </div>

        {/* Two-column: workflow + documents/milestones */}
        <div className="grid grid-cols-1 lg:grid-cols-[1.3fr,1fr] gap-5">
          {/* Workflow */}
          <div>
            <h4 className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <ArrowRight className="w-3 h-3" /> Workflow ({m.workflow.length} steps)
            </h4>
            <div className="space-y-1">
              {m.workflow.map((step, i) => (
                <div key={i} className="flex items-start gap-2.5 p-2 rounded-lg bg-white/[0.02] border border-white/[0.03]">
                  <div className="flex-shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[9px] font-bold font-mono mt-0.5"
                    style={{ background: `${m.accent}15`, color: m.accent, border: `1px solid ${m.accent}30` }}>
                    {i + 1}
                  </div>
                  <span className="text-[11px] text-slate-300 leading-snug pt-0.5">{step}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Right column: milestones + documents + equipment */}
          <div className="space-y-4">
            {/* Milestones */}
            <div>
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">Milestones ({m.milestones.length})</h4>
              <div className="flex flex-wrap gap-1.5">
                {m.milestones.map((ms, i) => (
                  <span key={i} className="text-[9px] px-2 py-1 rounded-md font-mono" style={{ background: `${m.accent}10`, color: m.accent, border: `1px solid ${m.accent}20` }} title={ms.description}>
                    {ms.code} — {ms.name}
                  </span>
                ))}
              </div>
            </div>

            {/* Documents */}
            <div>
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
                <FileText className="w-3 h-3" /> Documents ({m.documents.length})
              </h4>
              <div className="space-y-1">
                {m.documents.map((d, i) => (
                  <div key={i} className="flex items-center gap-2 text-[10px] p-1.5 rounded bg-white/[0.02]">
                    <span className="font-mono font-semibold text-slate-300 w-16 flex-shrink-0">{d.type}</span>
                    <span className="text-slate-400 flex-1 truncate">{d.name}</span>
                    {d.digital && <CheckCircle2 className="w-3 h-3 text-emerald-400 flex-shrink-0" />}
                  </div>
                ))}
              </div>
            </div>

            {/* Equipment */}
            <div>
              <h4 className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mb-2">Equipment ({m.equipment.length})</h4>
              <div className="flex flex-wrap gap-1">
                {m.equipment.map((eq, i) => (
                  <span key={i} className="text-[9px] px-1.5 py-0.5 rounded bg-white/[0.04] text-slate-400 border border-white/[0.06]">{eq}</span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Backend module (for tech audience) */}
        <div className="mt-4 p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.04]">
          <p className="text-[9px] font-mono text-slate-500">
            <span className="text-slate-600">Backend:</span> <span className="text-slate-400">{m.backendModule}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon: Icon, label, value, color }: { icon: any; label: string; value: string; color: string }) {
  return (
    <div className="p-2.5 rounded-lg border border-white/[0.05] bg-white/[0.01]">
      <div className="flex items-center gap-1.5 mb-1">
        <Icon className="w-3 h-3" style={{ color }} />
        <span className="text-[8px] uppercase tracking-wider text-slate-500">{label}</span>
      </div>
      <div className="text-[10px] text-slate-300 leading-snug">{value}</div>
    </div>
  );
}

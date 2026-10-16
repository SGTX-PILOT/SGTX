"use client";

import { motion, useScroll, useTransform } from "framer-motion";
import { useRef } from "react";
import { ArrowRight, Play, Shield, Lock, Scale, Activity, Fingerprint, Barcode } from "lucide-react";
import { CountUp } from "../ui-ext/count-up";

interface HeroProps {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

const LIVE_TICKER = [
  { gtid: "SGTX-EG-26-F3A-0042", action: "Contract Lock", status: "ALLOW", color: "#34d399" },
  { gtid: "SGTX-IT-26-LSP-0117", action: "Milestone Release", status: "ALLOW", color: "#34d399" },
  { gtid: "SGTX-VN-26-FIN-0091", action: "Financing Request", status: "CONDITIONAL", color: "#fbbf24" },
  { gtid: "SGTX-KE-26-TRD-0233", action: "Sanctions Screen", status: "ALLOW", color: "#34d399" },
  { gtid: "SGTX-SA-26-ADM-0007", action: "Constitutional Edit", status: "MULTISIG", color: "#a78bfa" },
  { gtid: "SGTX-EG-26-CBR-0441", action: "Customs Release", status: "ALLOW", color: "#34d399" },
  { gtid: "SGTX-IT-26-LAB-0088", action: "MRL Validation", status: "PASS", color: "#34d399" },
];

const headlineLines = [
  { words: ["Trade", "without", "counterparties."], accent: false },
  { words: ["Settle", "without", "custody."], accent: true },
  { words: ["Govern", "without", "doubt."], accent: false },
];

export function CinematicHero({ onExplorePortals, onNavigate }: HeroProps) {
  const ref = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  const y = useTransform(scrollYProgress, [0, 1], [0, 200]);
  const opacity = useTransform(scrollYProgress, [0, 0.7], [1, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [1, 0.92]);

  return (
    <section ref={ref} className="relative min-h-[100svh] flex flex-col justify-center px-5 lg:px-8 pt-16 lg:pt-0">
      <motion.div style={{ y, opacity, scale }} className="max-w-[1400px] mx-auto w-full">
        {/* Eyebrow */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] backdrop-blur-md text-[12px] text-slate-300 w-fit mb-7"
        >
          <span className="relative flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60 animate-ping" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
          </span>
          ISO 20022 Native · UNCITRAL Model Law · Direct Bank Settlement
        </motion.div>

        {/* 3D Sigil + Headline grid — equal columns for dramatic split */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr,1fr] gap-8 lg:gap-6 items-center">
          {/* Left: Headline — 3-line slogan */}
          <div>
            <motion.h1
              className="text-[clamp(2.25rem,6vw,4.75rem)] font-bold leading-[1.02] tracking-[-0.03em] text-white"
            >
              {headlineLines.map((line, lineIdx) => (
                <span key={lineIdx} className="block">
                  {line.words.map((word, i) => (
                    <motion.span
                      key={i}
                      initial={{ opacity: 0, y: 40, filter: "blur(8px)" }}
                      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                      transition={{ duration: 0.7, delay: 0.3 + (lineIdx * 3 + i) * 0.07, ease: [0.16, 1, 0.3, 1] }}
                      className={`inline-block mr-[0.2em] ${line.accent && i === 1 ? "bg-clip-text text-transparent" : ""}`}
                      style={line.accent && i === 1 ? { backgroundImage: "linear-gradient(120deg, #10b981 0%, #06b6d4 50%, #a78bfa 100%)" } : undefined}
                    >
                      {word}
                    </motion.span>
                  ))}
                </span>
              ))}
            </motion.h1>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.95 }}
              className="mt-7 max-w-[40rem] text-[15px] lg:text-[17px] text-slate-300 leading-[1.6]"
            >
              The constitutional operating system for sovereign global trade —
              direct bank-to-bank, zero custody, every action governed and audited on the Loom.
            </motion.p>

            {/* CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 1.15 }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <button onClick={() => onNavigate("/join")}
                className="group inline-flex items-center gap-2 px-6 py-3.5 text-[14px] font-semibold text-white rounded-full transition-all hover:shadow-2xl hover:-translate-y-0.5"
                style={{ background: "linear-gradient(135deg, #10b981 0%, #06b6d4 50%, #8b5cf6 100%)" }}>
                Request Access
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </button>
              <button onClick={onExplorePortals}
                className="group inline-flex items-center gap-2 px-6 py-3.5 text-[14px] font-medium text-slate-200 rounded-full border border-white/[0.1] bg-white/[0.03] backdrop-blur-md hover:bg-white/[0.07] hover:border-white/[0.2] transition-all">
                <Play className="w-3.5 h-3.5 fill-current" />
                Explore the 12 Portals
              </button>
            </motion.div>

            {/* Trust pills */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, delay: 1.35 }}
              className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-400"
            >
              <span className="inline-flex items-center gap-1.5"><Lock className="w-3 h-3 text-emerald-400" /> Non-custodial by structure</span>
              <span className="inline-flex items-center gap-1.5"><Shield className="w-3 h-3 text-cyan-400" /> Governor-governed (G1–G7)</span>
              <span className="inline-flex items-center gap-1.5"><Scale className="w-3 h-3 text-violet-400" /> Strictest-rule jurisdiction</span>
              <span className="inline-flex items-center gap-1.5"><Activity className="w-3 h-3 text-blue-400" /> 12 portals live</span>
            </motion.div>
          </div>

          {/* Right: Identity Panel — GTID + USTN canonical identifiers (replaces heavy SovereignSigil SVG) */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.5, ease: [0.16, 1, 0.3, 1] }}
            className="hidden lg:flex relative w-full h-[480px] items-center justify-center flex-shrink-0"
          >
            <IdentityPanel />
          </motion.div>
        </div>
      </motion.div>

      {/* Live ticker bar at bottom — with fade edges */}
      <div className="absolute bottom-0 left-0 right-0 border-t border-white/[0.06] bg-[rgba(3,6,15,0.6)] backdrop-blur-md overflow-hidden">
        <div className="flex items-center h-9">
          <div className="flex-shrink-0 px-3 h-full flex items-center gap-1.5 text-[10px] font-semibold text-emerald-400 uppercase tracking-widest border-r border-white/[0.06] relative z-10 bg-[rgba(3,6,15,0.8)]">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" /> Live
          </div>
          <div className="relative flex-1 overflow-hidden h-full" style={{ maskImage: "linear-gradient(to right, transparent, black 4%, black 96%, transparent)" }}>
            <motion.div className="flex items-center h-full whitespace-nowrap"
              animate={{ x: ["0%", "-50%"] }}
              transition={{ duration: 38, repeat: Infinity, ease: "linear" }}
            >
              {[...LIVE_TICKER, ...LIVE_TICKER].map((t, i) => (
                <span key={i} className="inline-flex items-center gap-2 px-5 text-[11px] font-mono text-slate-300">
                  <span className="text-slate-500">{t.gtid}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-400">{t.action}</span>
                  <span className="font-semibold" style={{ color: t.color }}>{t.status}</span>
                  <span className="text-slate-700 ml-2">◆</span>
                </span>
              ))}
            </motion.div>
          </div>
        </div>
      </div>

      {/* Scroll indicator */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.8, duration: 1 }}
        className="absolute bottom-14 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 pointer-events-none z-20"
      >
        <span className="text-[10px] uppercase tracking-[0.3em] text-slate-300 font-medium">Scroll</span>
        <div className="w-px h-10 bg-gradient-to-b from-slate-400/40 to-transparent relative overflow-hidden">
          <motion.div className="absolute top-0 left-0 w-full h-3 bg-white/80"
            animate={{ y: [-12, 40] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </motion.div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// IDENTITY PANEL — Static, performant, surfaces GTID + USTN canonical identifiers
// ═══════════════════════════════════════════════════════════════════════════════
// Replaces the heavy SovereignSigil SVG (7 animated layers, ~10KB SVG markup,
// infinite framer-motion rotation/pulsing loops causing slowness on lower-end
// devices). This panel is pure static markup — no infinite animations — so it
// renders instantly and uses zero main-thread compute.
//
// Surfaces the 2 canonical identifiers per v18 blueprint §4.1 (GTID) + §5 (USTN):
//   • GTID:  SGTX-{COUNTRY}-{ENTITY_TYPE}-{SEQUENCE}-{CHECKSUM}
//            e.g. SGTX-EG-TRD-002139-7F3A  (23 chars, CRC32-ISO-HDLC checksum)
//   • USTN:  SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}
//            e.g. SGTX-EG-26-F3A-1  (15-22 chars, minted at FeeLock ACTIVE)
// ═══════════════════════════════════════════════════════════════════════════════

// GTID breakdown — visual component legend
const GTID_PARTS = [
  { value: "SGTX", label: "Platform", color: "#34d399" },
  { value: "EG", label: "Country", color: "#06b6d4" },
  { value: "TRD", label: "Entity Type", color: "#a78bfa" },
  { value: "002139", label: "Sequence", color: "#fbbf24" },
  { value: "7F3A", label: "Checksum (CRC32)", color: "#fb7185" },
] as const;

// USTN breakdown — visual component legend
const USTN_PARTS = [
  { value: "SGTX", label: "Platform", color: "#34d399" },
  { value: "EG", label: "Country", color: "#06b6d4" },
  { value: "26", label: "Year", color: "#a78bfa" },
  { value: "F3A", label: "Trader (from GTID checksum)", color: "#fbbf24" },
  { value: "1", label: "Sequence", color: "#fb7185" },
] as const;

function IdentityPanel() {
  return (
    <div className="relative w-full max-w-[440px]">
      {/* Ambient halo — pure CSS, no JS animation */}
      <div
        className="absolute inset-[-10%] rounded-full blur-3xl opacity-50 pointer-events-none"
        style={{
          background:
            "radial-gradient(circle, rgba(16,185,129,0.20) 0%, rgba(6,182,212,0.15) 40%, rgba(139,92,246,0.10) 60%, transparent 75%)",
        }}
        aria-hidden
      />

      {/* Panel card */}
      <div className="relative rounded-2xl border border-white/[0.08] bg-gradient-to-br from-white/[0.04] to-white/[0.01] backdrop-blur-xl overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Fingerprint className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="text-[12px] font-bold text-white leading-none">Canonical SGTX Identifiers</h3>
              <p className="text-[9px] text-slate-500 mt-0.5 leading-none">Per v18 §4.1 (GTID) + §5 (USTN)</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full" />
            <span className="text-[9px] font-mono text-emerald-300 uppercase tracking-wider">Live</span>
          </div>
        </div>

        {/* GTID card */}
        <div className="p-5 border-b border-white/[0.04]">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-wider">GTID</span>
            <span className="text-[9px] text-slate-500">Global Trade Entity ID · 23 chars</span>
          </div>

          {/* GTID value with color-coded parts */}
          <div className="font-mono text-[18px] font-bold leading-tight mb-3 flex flex-wrap items-baseline gap-[1px]">
            {GTID_PARTS.map((p, i) => (
              <span key={i} className="inline-flex items-baseline">
                {i > 0 && <span className="text-slate-600 mx-[1px]">-</span>}
                <span style={{ color: p.color }}>{p.value}</span>
              </span>
            ))}
          </div>

          {/* GTID part legend */}
          <div className="grid grid-cols-5 gap-1">
            {GTID_PARTS.map((p, i) => (
              <div key={i} className="text-center">
                <div
                  className="w-1.5 h-1.5 rounded-full mx-auto mb-1"
                  style={{ background: p.color }}
                />
                <div className="text-[8px] text-slate-500 leading-tight">{p.label}</div>
              </div>
            ))}
          </div>

          {/* GTID footer note */}
          <p className="text-[9px] text-slate-500 mt-3 leading-snug">
            Cryptographically verifiable. Issued at onboarding. Permanent identifier for all actions, documents, and relationships.
          </p>
        </div>

        {/* USTN card */}
        <div className="p-5">
          <div className="flex items-baseline justify-between mb-3">
            <span className="text-[10px] font-mono text-violet-400 uppercase tracking-wider">USTN</span>
            <span className="text-[9px] text-slate-500">Universal Shipment Tracking Number · 15-22 chars</span>
          </div>

          {/* USTN value with color-coded parts */}
          <div className="font-mono text-[18px] font-bold leading-tight mb-3 flex flex-wrap items-baseline gap-[1px]">
            {USTN_PARTS.map((p, i) => (
              <span key={i} className="inline-flex items-baseline">
                {i > 0 && <span className="text-slate-600 mx-[1px]">-</span>}
                <span style={{ color: p.color }}>{p.value}</span>
              </span>
            ))}
          </div>

          {/* USTN part legend */}
          <div className="grid grid-cols-5 gap-1">
            {USTN_PARTS.map((p, i) => (
              <div key={i} className="text-center">
                <div
                  className="w-1.5 h-1.5 rounded-full mx-auto mb-1"
                  style={{ background: p.color }}
                />
                <div className="text-[8px] text-slate-500 leading-tight">{p.label}</div>
              </div>
            ))}
          </div>

          {/* USTN footer note */}
          <p className="text-[9px] text-slate-500 mt-3 leading-snug">
            Minted at FeeLock ACTIVE. Printed on B/L, e-Invoice, ACID, phytosanitary. Used as payment narrative.
          </p>
        </div>

        {/* Live metric strip at bottom */}
        <div className="px-5 py-3 border-t border-white/[0.06] bg-black/20 grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-[16px] font-bold text-emerald-300 tabular-nums">
              <CountUp end={0.144} decimals={3} suffix="%" trigger="mount" duration={1500} />
            </div>
            <div className="text-[8px] text-slate-500 uppercase tracking-wider mt-0.5">Fee rate</div>
          </div>
          <div>
            <div className="text-[16px] font-bold text-cyan-300 tabular-nums">
              G1·G7
            </div>
            <div className="text-[8px] text-slate-500 uppercase tracking-wider mt-0.5">Gates</div>
          </div>
          <div>
            <div className="text-[16px] font-bold text-violet-300 tabular-nums">
              <CountUp end={38} trigger="mount" duration={1500} />
            </div>
            <div className="text-[8px] text-slate-500 uppercase tracking-wider mt-0.5">Const. pts</div>
          </div>
        </div>
      </div>

      {/* Subtle bottom shadow */}
      <div
        className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-[80%] h-6 blur-xl opacity-40 pointer-events-none"
        style={{ background: "radial-gradient(ellipse, rgba(16,185,129,0.4) 0%, transparent 70%)" }}
        aria-hidden
      />
    </div>
  );
}

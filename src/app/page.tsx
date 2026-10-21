"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — CONCISE CINEMATIC LANDING PAGE (v3 — slogan-driven rebuild)
// ═══════════════════════════════════════════════════════════════════════════════
// Rebuilt from 8 sections → 4 concise sections:
//   1. HERO — slogan + SovereignSigil + dual CTA + live ticker
//   2. PROBLEM → SOLUTION — 4 pain points → 4 SGTX advantages
//   3. HOW IT WORKS — 3-step canonical flow + compact stat strip
//   4. FINAL CTA — slogan + Request Access + metrics
//
// Slogan: "Trade without counterparties. Settle without custody. Govern without doubt."
//
// All deeper features (12 portals, 5 freight modes, 4 cinematic surfaces,
// canonical architecture, country flags, shipping lines, HS codes, etc.)
// are accessible via:
//   • PortalLauncher modal — opens via "Explore the 12 Portals" button
//   • Command Palette — opens via Cmd+K (or ⌘K badge in nav)
//   • Public APIs — /api/sgtx/ports/export, /api/sgtx/shipping/export,
//     /api/sgtx/hs-codes/export (all return CSV/JSON)
//   • Static downloads — /downloads/sgtx-*.csv + .json (22 files)
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Play,
  Lock,
  ShieldCheck,
  Globe2,
  Activity,
  Eye,
  Scale,
  Database,
  Banknote,
  ArrowDown,
} from "lucide-react";
import { AuroraBackground } from "./_components/cinematic/aurora-background";
import { CinematicNav } from "./_components/cinematic/cinematic-nav";
import { CinematicHero } from "./_components/cinematic/cinematic-hero";
import { AnimatedHeroPresentation } from "./_components/cinematic/animated-hero-presentation";
import { SGTXLogo } from "./_components/cinematic/sgtx-logo";
import { CinematicFooter } from "./_components/cinematic/cinematic-footer";
import { CountUp } from "./_components/ui-ext/count-up";

// ── PERFORMANCE: Lazy-load PortalLauncher ─────────────────────────────────
// PortalLauncher statically imports ALL 24 portal components (12 dashboards +
// 12 workflows = ~10K LOC). Loading this in the main page bundle makes the
// initial page load extremely slow. By lazy-loading it with `next/dynamic`,
// the portal bundle is split into a separate chunk that only loads when the
// user actually opens the launcher (clicks "Explore the 12 Portals" or uses
// Cmd+K → "Open Portals"). This reduces the initial JS payload dramatically.
const PortalLauncher = dynamic(
  () => import("./_components/cinematic/portal-launcher").then((m) => m.PortalLauncher),
  {
    ssr: false,
    loading: () => null,
  }
);

// ── PERFORMANCE: Lazy-load the 5 cinematic surface modals ──────────────────
// Each surface modal is a large component (600-1600 LOC). Lazy-loading them
// keeps the main page bundle small. They load on-demand when the user opens
// a surface via Cmd+K → "Open Surfaces" or via custom events.
const AirFreightSurface = dynamic(() => import("./_components/cinematic/air-freight-surface").then((m) => m.AirFreightSurface), { ssr: false, loading: () => null });
const RoRoSurface = dynamic(() => import("./_components/cinematic/roro-surface").then((m) => m.RoRoSurface), { ssr: false, loading: () => null });
const MultiModalSurface = dynamic(() => import("./_components/cinematic/multimodal-surface").then((m) => m.MultiModalSurface), { ssr: false, loading: () => null });
const ReverseTradeSurface = dynamic(() => import("./_components/cinematic/reverse-trade-surface").then((m) => m.ReverseTradeSurface), { ssr: false, loading: () => null });
const CanonicalArchitectureSurface = dynamic(() => import("./_components/cinematic/canonical-architecture-surface").then((m) => m.CanonicalArchitectureSurface), { ssr: false, loading: () => null });

// ── SECTION 2 DATA: Pain Points + SGTX Advantages ─────────────────────────────
const PAIN_POINTS = [
  {
    icon: Lock,
    title: "Custodial risk",
    desc: "Funds held by third-party escrow. Counterparty failure = your capital trapped.",
    color: "#f87171",
  },
  {
    icon: Eye,
    title: "Opaque matching",
    desc: "Public marketplaces rank and recommend. Your trade intent leaks to the world.",
    color: "#fbbf24",
  },
  {
    icon: Globe2,
    title: "Jurisdictional chaos",
    desc: "Every country has different rules. Manual reconciliation across 200+ regimes.",
    color: "#60a5fa",
  },
  {
    icon: Activity,
    title: "Reconciliation gaps",
    desc: "Carrier says shipped, bank says paid, customs says cleared — but never reconciled.",
    color: "#a78bfa",
  },
] as const;

const ADVANTAGES = [
  {
    icon: Lock,
    title: "Non-custodial by structure",
    desc: "Zero funds held. Direct bank-to-bank ISO 20022 settlement. We never touch your money.",
    color: "#34d399",
    stat: "0",
    statLabel: "funds in custody",
  },
  {
    icon: ShieldCheck,
    title: "Governor-governed",
    desc: "G1–G7 constitutional gates + 38 immutable points. OPA + WasmEdge enforce at compile time.",
    color: "#10b981",
    stat: "38",
    statLabel: "constitutional points",
  },
  {
    icon: Globe2,
    title: "Jurisdiction-aware",
    desc: "35 jurisdictions with country-specific rails. The strictest rule always wins.",
    color: "#06b6d4",
    stat: "35",
    statLabel: "jurisdictions",
  },
  {
    icon: Database,
    title: "USTN canonical tracking",
    desc: "One Universal Shipment Tracking Number ties every event, document, payment, obligation together.",
    color: "#a78bfa",
    stat: "1",
    statLabel: "canonical namespace",
  },
] as const;

// ── SECTION 3 DATA: How It Works — 3-step canonical flow ───────────────────────
const STEPS = [
  {
    num: "01",
    title: "Trade Intent",
    icon: ArrowRight,
    desc: "Buyer and seller meet (already-known counterparties, never matched). Negotiate. Sign contract with QES.",
    detail: "Request UUID → Contract ID",
    color: "#10b981",
  },
  {
    num: "02",
    title: "Governed Execution",
    icon: Activity,
    desc: "12 portals orchestrate physical + financial flow. 5 freight modes. 7 Governor gates. Every action audited on the Loom.",
    detail: "USTN minted at contract lock",
    color: "#06b6d4",
  },
  {
    num: "03",
    title: "Bank Settlement",
    icon: Banknote,
    desc: "ISO 20022 pain.001 instructions direct to bank. SWIFT gpi tracking. camt.054 reconciliation proofs. Zero custody.",
    detail: "Reconciliation ≥ 95% auto",
    color: "#a78bfa",
  },
] as const;

const FINAL_STATS = [
  { end: 24, prefix: "$", suffix: "B", label: "Trade value routed", color: "#34d399" },
  { end: 212, label: "Countries covered", color: "#60a5fa" },
  { end: 12, label: "Purpose-built portals", color: "#a78bfa" },
  { end: 0, label: "Funds in custody", color: "#22d3ee" },
] as const;

export default function LandingPage() {
  const router = useRouter();
  const navigate = useCallback((route: string) => router.push(route), [router]);

  const [launcherOpen, setLauncherOpen] = useState(false);
  const [activePortal, setActivePortal] = useState<number>(1);
  const [openSurface, setOpenSurface] = useState<
    "air" | "roro" | "multimodal" | "reverse-trade" | "canonical" | null
  >(null);

  const openPortal = useCallback((n: number) => {
    setActivePortal(n);
    setLauncherOpen(true);
  }, []);
  const openLauncher = useCallback(() => {
    setLauncherOpen(true);
  }, []);

  // Listen for sgtx:open-portal custom events from the Command Palette (Cmd+K)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      if (typeof detail === "number" && detail >= 1 && detail <= 12) {
        openPortal(detail);
      }
    };
    window.addEventListener("sgtx:open-portal", handler);
    return () => window.removeEventListener("sgtx:open-portal", handler);
  }, [openPortal]);

  // Listen for sgtx:open-surface custom events from the Command Palette (Cmd+K)
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (detail === "air" || detail === "roro" || detail === "multimodal" || detail === "reverse-trade" || detail === "canonical") {
        setOpenSurface(detail);
      }
    };
    window.addEventListener("sgtx:open-surface", handler);
    return () => window.removeEventListener("sgtx:open-surface", handler);
  }, []);

  return (
    <div
      className="relative min-h-screen flex flex-col overflow-x-hidden text-white"
      style={{
        fontFamily:
          'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        background: "#02040c",
      }}
    >
      {/* Fixed cinematic backdrop */}
      <AuroraBackground />

      {/* Floating nav */}
      <CinematicNav onExplorePortals={openLauncher} onNavigate={navigate} />

      {/* Main scroll content — 4 concise sections */}
      <main className="relative z-10 flex-1 flex flex-col">
        {/* ═══ 1. HERO — Animated Presentation + New 3D Cube Logo ═════════════════ */}
        <section className="relative min-h-screen flex flex-col items-center justify-center px-4 lg:px-8 py-20">
          {/* New SGTX 3D Cube Logo (large, centered, animated) */}
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="mb-6"
          >
            <SGTXLogo size={64} showText={true} animate={true} className="scale-150 origin-center" />
          </motion.div>

          {/* Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.2 }}
            className="text-4xl lg:text-6xl font-bold text-center text-[#e8f1f8] tracking-tight mb-3"
          >
            Sovereign. <span className="text-[#1fc9b0]">Governed.</span> <span className="text-[#e6b84f]">Executed.</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="text-base lg:text-lg text-[#8fa8bd] text-center mb-8 max-w-2xl"
          >
            Non-custodial trade execution infrastructure. Banks settle. Customs clear. SGTX orchestrates.
          </motion.p>

          {/* CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.6 }}
            className="flex gap-3 mb-12"
          >
            <button
              onClick={openLauncher}
              className="px-6 py-3 rounded-lg bg-[#1fc9b0] text-[#050d1a] font-semibold text-sm hover:bg-[#1fc9b0]/90 transition-colors flex items-center gap-2"
            >
              <Globe2 className="w-4 h-4" /> Explore the 12 Portals
            </button>
            <button
              onClick={() => navigate("access")}
              className="px-6 py-3 rounded-lg border border-[#1b3a55] text-[#e8f1f8] font-semibold text-sm hover:border-[#1fc9b0] transition-colors"
            >
              Request Access
            </button>
          </motion.div>

          {/* Animated 20-slide Presentation (from uploaded HTML) */}
          <AnimatedHeroPresentation className="max-w-5xl w-full" />
        </section>

        {/* Old hero (kept for reference but hidden) */}
        <div className="hidden">
          <CinematicHero onExplorePortals={openLauncher} onNavigate={navigate} />
        </div>

        {/* ═══ 2. PROBLEM → SOLUTION ════════════════════════════════════════════ */}
        <ProblemSolution />

        {/* ═══ 3. HOW IT WORKS — 3-step canonical flow ═════════════════════════ */}
        <HowItWorks onOpenLauncher={openLauncher} />

        {/* ═══ 4. FINAL CTA + METRICS ══════════════════════════════════════════ */}
        <FinalCTAConcise onNavigate={navigate} onOpenLauncher={openLauncher} />
      </main>

      {/* Sticky footer */}
      <CinematicFooter onNavigate={navigate} />

      {/* Portal launcher overlay (accessible via "Explore the 12 Portals" or Cmd+K) */}
      <PortalLauncher
        open={launcherOpen}
        activePortal={activePortal}
        onSelectPortal={setActivePortal}
        onClose={() => setLauncherOpen(false)}
      />

      {/* 5 Cinematic surface modals (lazy-loaded, accessible via Cmd+K → "Open Surfaces") */}
      <AirFreightSurface open={openSurface === "air"} onClose={() => setOpenSurface(null)} />
      <RoRoSurface open={openSurface === "roro"} onClose={() => setOpenSurface(null)} />
      <MultiModalSurface open={openSurface === "multimodal"} onClose={() => setOpenSurface(null)} />
      <ReverseTradeSurface open={openSurface === "reverse-trade"} onClose={() => setOpenSurface(null)} />
      <CanonicalArchitectureSurface open={openSurface === "canonical"} onClose={() => setOpenSurface(null)} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 2: PROBLEM → SOLUTION — 4 pain points → 4 SGTX advantages
// ═══════════════════════════════════════════════════════════════════════════════

function ProblemSolution() {
  return (
    <section id="why" className="relative py-24 lg:py-32 px-5 lg:px-8">
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 50% 40% at 50% 50%, rgba(16,185,129,0.04) 0%, transparent 70%)",
        }}
      />
      <div className="max-w-[1400px] mx-auto relative">
        {/* Section label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="text-[11px] font-mono text-emerald-400 uppercase tracking-[0.3em]">
            § 02 · Why SGTX exists
          </span>
          <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          className="text-[clamp(1.75rem,4.5vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white max-w-3xl mb-16"
        >
          Global trade is fragmented.
          <br />
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "linear-gradient(120deg,#10b981,#06b6d4)" }}
          >
            SGTX makes it converge.
          </span>
        </motion.h2>

        {/* 2-column grid: pain → advantage */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr,2rem,1fr] gap-8 lg:gap-6 items-start">
          {/* LEFT — pain points */}
          <div>
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="text-[10px] font-mono text-rose-400 uppercase tracking-[0.3em] mb-5"
            >
              The pain
            </motion.div>
            <div className="space-y-3">
              {PAIN_POINTS.map((p, i) => {
                const Icon = p.icon;
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-60px" }}
                    transition={{ duration: 0.4, delay: i * 0.08 }}
                    className="flex items-start gap-3 p-4 rounded-xl border border-rose-500/10 bg-rose-950/[0.04] backdrop-blur-sm"
                  >
                    <div
                      className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                      style={{
                        background: `${p.color}15`,
                        border: `1px solid ${p.color}30`,
                      }}
                    >
                      <Icon className="w-4 h-4" style={{ color: p.color }} />
                    </div>
                    <div>
                      <h3 className="text-[13px] font-semibold text-white mb-1">{p.title}</h3>
                      <p className="text-[11.5px] text-slate-400 leading-relaxed">{p.desc}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* MIDDLE — arrow */}
          <div className="hidden lg:flex items-center justify-center pt-8">
            <motion.div
              initial={{ opacity: 0, scale: 0.6 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, delay: 0.3 }}
              className="flex flex-col items-center gap-2"
            >
              <div
                className="w-10 h-10 rounded-full flex items-center justify-center"
                style={{
                  background: "linear-gradient(135deg, rgba(16,185,129,0.15), rgba(6,182,212,0.15))",
                  border: "1px solid rgba(52,211,153,0.3)",
                }}
              >
                <ArrowRight className="w-4 h-4 text-emerald-400" style={{ transform: "rotate(0deg)" }} />
              </div>
              <span className="text-[9px] font-mono text-emerald-400 uppercase tracking-widest">solved</span>
            </motion.div>
          </div>

          {/* RIGHT — SGTX advantages */}
          <div>
            <motion.div
              initial={{ opacity: 0, x: 16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5 }}
              className="text-[10px] font-mono text-emerald-400 uppercase tracking-[0.3em] mb-5"
            >
              The SGTX advantage
            </motion.div>
            <div className="space-y-3">
              {ADVANTAGES.map((a, i) => {
                const Icon = a.icon;
                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-60px" }}
                    transition={{ duration: 0.4, delay: i * 0.08 }}
                    className="group relative p-4 rounded-xl border border-emerald-500/15 bg-emerald-950/[0.06] backdrop-blur-sm hover:border-emerald-500/30 transition-colors overflow-hidden"
                  >
                    {/* Hover glow */}
                    <div
                      className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                      style={{
                        background: `radial-gradient(circle at 30% 50%, ${a.color}15 0%, transparent 65%)`,
                      }}
                    />
                    <div className="relative flex items-start gap-3">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                        style={{
                          background: `${a.color}15`,
                          border: `1px solid ${a.color}30`,
                        }}
                      >
                        <Icon className="w-4 h-4" style={{ color: a.color }} />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2 mb-1">
                          <h3 className="text-[13px] font-semibold text-white">{a.title}</h3>
                          <div className="text-right flex items-baseline gap-1">
                            <CountUp
                              end={a.stat === "1" ? 1 : parseInt(a.stat)}
                              className="text-[18px] font-bold"
                              style={{ color: a.color }}
                            />
                            <span className="text-[8px] text-slate-500 uppercase tracking-wider hidden sm:inline">
                              {a.statLabel}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11.5px] text-slate-400 leading-relaxed">{a.desc}</p>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: HOW IT WORKS — 3-step canonical flow + compact stat strip
// ═══════════════════════════════════════════════════════════════════════════════

function HowItWorks({ onOpenLauncher }: { onOpenLauncher: () => void }) {
  return (
    <section id="how" className="relative py-24 lg:py-32 px-5 lg:px-8">
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden
        style={{
          background:
            "radial-gradient(ellipse 50% 40% at 50% 50%, rgba(6,182,212,0.05) 0%, transparent 70%)",
        }}
      />
      <div className="max-w-[1400px] mx-auto relative">
        {/* Section label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
          className="flex items-center gap-3 mb-8"
        >
          <span className="text-[11px] font-mono text-cyan-400 uppercase tracking-[0.3em]">
            § 03 · How it works
          </span>
          <div className="flex-1 h-px bg-gradient-to-r from-white/10 to-transparent" />
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          className="text-[clamp(1.75rem,4.5vw,3.25rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white max-w-3xl mb-16"
        >
          From intent to settlement.
          <br />
          <span
            className="bg-clip-text text-transparent"
            style={{ backgroundImage: "linear-gradient(120deg,#06b6d4,#a78bfa)" }}
          >
            Three governed transitions.
          </span>
        </motion.h2>

        {/* 3-step horizontal flow */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 mb-12">
          {STEPS.map((step, i) => {
            const Icon = step.icon;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.6, delay: i * 0.15 }}
                className="relative"
              >
                {/* Connector line (between steps, horizontal only on md+) */}
                {i < STEPS.length - 1 && (
                  <div
                    className="hidden md:block absolute top-[3rem] left-[60%] w-[80%] h-px"
                    style={{
                      background: `linear-gradient(to right, ${step.color}40, transparent)`,
                    }}
                    aria-hidden
                  />
                )}

                <div className="relative p-6 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm hover:border-white/[0.12] transition-colors h-full">
                  {/* Step number */}
                  <div className="flex items-center gap-3 mb-4">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center flex-shrink-0"
                      style={{
                        background: `${step.color}15`,
                        border: `1px solid ${step.color}30`,
                      }}
                    >
                      <Icon className="w-5 h-5" style={{ color: step.color }} />
                    </div>
                    <span
                      className="text-[36px] font-bold leading-none"
                      style={{ color: `${step.color}40` }}
                    >
                      {step.num}
                    </span>
                  </div>

                  {/* Title + desc */}
                  <h3 className="text-[16px] font-bold text-white mb-2">{step.title}</h3>
                  <p className="text-[12.5px] text-slate-400 leading-relaxed mb-4">{step.desc}</p>

                  {/* Detail badge */}
                  <div
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-mono"
                    style={{
                      background: `${step.color}10`,
                      color: step.color,
                      border: `1px solid ${step.color}25`,
                    }}
                  >
                    <ArrowDown
                      className="w-2.5 h-2.5"
                      style={{ transform: "rotate(-45deg)" }}
                    />
                    {step.detail}
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* Compact stat strip */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 p-5 rounded-2xl border border-white/[0.06] bg-gradient-to-r from-emerald-950/15 via-transparent to-cyan-950/15"
        >
          {[
            { label: "Portals", value: "12", color: "#a78bfa" },
            { label: "Freight modes", value: "5", color: "#22d3ee" },
            { label: "Jurisdictions", value: "35", color: "#06b6d4" },
            { label: "Funds held", value: "0", color: "#34d399" },
            { label: "HS codes", value: "4,479", color: "#fbbf24" },
            { label: "Country flags", value: "249", color: "#fb7185" },
          ].map((s, i) => (
            <div key={i} className="text-center">
              <div
                className="text-[clamp(1.25rem,3vw,1.75rem)] font-bold tabular-nums"
                style={{ color: s.color }}
              >
                {s.value}
              </div>
              <div className="text-[9px] lg:text-[10px] text-slate-500 uppercase tracking-wider mt-1">
                {s.label}
              </div>
            </div>
          ))}
        </motion.div>

        {/* Inline launcher prompt */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.6, delay: 0.4 }}
          className="mt-8 flex items-center justify-center"
        >
          <button
            onClick={onOpenLauncher}
            className="group inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[13px] font-medium text-slate-200 border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.07] hover:border-white/[0.2] transition-all"
          >
            <Play className="w-3 h-3 fill-current" />
            Explore all 12 portals
            <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-1" />
          </button>
        </motion.div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 4: FINAL CTA + METRICS — slogan + Request Access + metrics
// ═══════════════════════════════════════════════════════════════════════════════

function FinalCTAConcise({
  onNavigate,
  onOpenLauncher,
}: {
  onNavigate: (route: string) => void;
  onOpenLauncher: () => void;
}) {
  return (
    <section id="access" className="relative py-24 lg:py-32 px-5 lg:px-8 overflow-hidden">
      {/* Dramatic gradient backdrop */}
      <motion.div
        initial={{ opacity: 0 }}
        whileInView={{ opacity: 1 }}
        viewport={{ once: true }}
        transition={{ duration: 1 }}
        className="absolute inset-0 pointer-events-none"
        aria-hidden
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 60% 50% at 50% 100%, rgba(16,185,129,0.18) 0%, transparent 70%)",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 50% 40% at 50% 0%, rgba(139,92,246,0.12) 0%, transparent 70%)",
          }}
        />
      </motion.div>

      <div className="max-w-[900px] mx-auto relative text-center">
        {/* Status badge */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.6 }}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-emerald-500/20 bg-emerald-950/15 text-[11px] text-emerald-200 mb-8"
        >
          <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
          Production · Non-custodial · Constitutionally Bound
        </motion.div>

        {/* Slogan — final restatement */}
        <motion.h2
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7 }}
          className="text-[clamp(1.5rem,3.5vw,2.75rem)] font-bold leading-[1.15] tracking-[-0.02em] text-white mb-3"
        >
          Trade without counterparties.
          <br />
          Settle without custody.
          <br />
          <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage: "linear-gradient(120deg, #10b981 0%, #06b6d4 50%, #a78bfa 100%)",
            }}
          >
            Govern without doubt.
          </span>
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7, delay: 0.15 }}
          className="text-[14px] lg:text-[15px] text-slate-400 max-w-xl mx-auto mb-10"
        >
          Request access to the constitutional operating system for global trade.
          One GTID, one USTN, zero custody, twelve purpose-built portals.
        </motion.p>

        {/* CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.7, delay: 0.3 }}
          className="flex flex-wrap items-center justify-center gap-3 mb-14"
        >
          <button
            onClick={() => onNavigate("/join")}
            className="group inline-flex items-center gap-2 px-7 py-3.5 text-[14px] font-semibold text-white rounded-full transition-all hover:shadow-2xl hover:-translate-y-0.5"
            style={{
              background: "linear-gradient(135deg, #10b981 0%, #06b6d4 50%, #8b5cf6 100%)",
            }}
          >
            Request Access
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </button>
          <button
            onClick={onOpenLauncher}
            className="group inline-flex items-center gap-2 px-7 py-3.5 text-[14px] font-medium text-slate-200 rounded-full border border-white/[0.1] bg-white/[0.03] backdrop-blur-md hover:bg-white/[0.07] hover:border-white/[0.2] transition-all"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Explore the 12 Portals
          </button>
        </motion.div>

        {/* Final metrics strip with CountUp */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          transition={{ duration: 0.7, delay: 0.45 }}
          className="grid grid-cols-2 md:grid-cols-4 gap-3 p-5 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm"
        >
          {FINAL_STATS.map((m, i) => (
            <div key={i} className="text-center">
              <CountUp
                end={m.end}
                prefix={m.prefix}
                suffix={m.suffix}
                duration={1600}
                className="text-[clamp(1.5rem,3.5vw,2.25rem)] font-bold tabular-nums"
                style={{ color: m.color }}
              />
              <div className="text-[9px] lg:text-[10px] text-slate-500 uppercase tracking-wider mt-1">
                {m.label}
              </div>
            </div>
          ))}
        </motion.div>

        {/* Subtle trust line */}
        <motion.div
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: 0.6, delay: 0.6 }}
          className="mt-10 text-[10px] text-slate-500 uppercase tracking-[0.3em]"
        >
          Air-gap capable · Open-source · Self-hostable · 3-of-5 multisig governed
        </motion.div>
      </div>
    </section>
  );
}

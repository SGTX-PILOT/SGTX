"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — CONCISE CINEMATIC LANDING PAGE (v2)
// ═══════════════════════════════════════════════════════════════════════════════
// Rebuilt from 22 sections → 8 concise sections:
//   1. Cinematic Hero (brand-forward, concise headline, dual CTA)
//   2. Trust Bar (standards marquee, compact 1-line)
//   3. Three Pillars (Non-Custodial + Governor-Governed + Jurisdiction-Aware)
//   4. Twelve Portals (the main product showcase — interactive grid)
//   5. Five Freight Modes (Air + RoRo + Multi-Modal + Reverse-Trade surfaces)
//   6. Canonical Architecture & Engineering Evidence (§1.1, §19.134, §19.135, §24.7)
//   7. Key Metrics (compact strip: $24B, 212 countries, 12 portals, 0 custody)
//   8. Final CTA + Footer
//
// All other sections (Governor, TradeFlow, AI, Payments, Security, Network,
// Admin, Roadmap, Developer Ref, Trade Finance, Capabilities,
// Settlement Router, Reflection Pool) are accessible via the PortalLauncher
// dashboard add-ons — each portal has 3 state-of-the-art interactive add-ons.
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useCallback, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Lock, ShieldCheck, Globe2, ArrowRight, Zap, Play } from "lucide-react";
import { AuroraBackground } from "./_components/cinematic/aurora-background";
import { CinematicNav } from "./_components/cinematic/cinematic-nav";
import { CinematicHero } from "./_components/cinematic/cinematic-hero";
import { TrustMarquee } from "./_components/cinematic/trust-marquee";
import { PortalsShowcase } from "./_components/cinematic/portals-showcase";
import { TransportModesSection } from "./_components/cinematic/transport-modes-section";
import { CanonicalEvidenceSection } from "./_components/cinematic/canonical-evidence-section";
import { FinalCTA } from "./_components/cinematic/final-cta";
import { CinematicFooter } from "./_components/cinematic/cinematic-footer";
import { PortalLauncher } from "./_components/cinematic/portal-launcher";
import { CountUp } from "./_components/ui-ext/count-up";

export default function LandingPage() {
  const router = useRouter();
  const navigate = useCallback((route: string) => router.push(route), [router]);

  const [launcherOpen, setLauncherOpen] = useState(false);
  const [activePortal, setActivePortal] = useState<number>(1);

  const openPortal = useCallback((n: number) => {
    setActivePortal(n);
    setLauncherOpen(true);
  }, []);
  const openLauncher = useCallback(() => {
    setLauncherOpen(true);
  }, []);

  // ── Global Command Palette integration ────────────────────────────────
  // Listen for `sgtx:open-portal` custom events dispatched by the Command
  // Palette (Cmd+K). When fired with a portal number 1-12, open the
  // PortalLauncher with that portal selected. The toast listener + surface
  // listeners live in their respective section components.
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

  return (
    <div className="relative min-h-screen flex flex-col overflow-x-hidden text-white"
      style={{
        fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
        background: "#02040c",
      }}
    >
      {/* Fixed cinematic backdrop */}
      <AuroraBackground />

      {/* Floating nav */}
      <CinematicNav onExplorePortals={openLauncher} onNavigate={navigate} />

      {/* Main scroll content — 6 concise sections */}
      <main className="relative z-10 flex-1 flex flex-col">
        {/* 1. HERO */}
        <CinematicHero onExplorePortals={openLauncher} onNavigate={navigate} />

        {/* 2. TRUST BAR */}
        <TrustMarquee />

        {/* 3. THREE PILLARS */}
        <ThreePillars />

        {/* 4. TWELVE PORTALS */}
        <PortalsShowcase onOpenPortal={openPortal} onOpenLauncher={openLauncher} />

        {/* 5. FIVE FREIGHT MODES — Air, RoRo, Multi-Modal surfaces + Reverse-Trade Lineage */}
        <TransportModesSection />

        {/* 6. CANONICAL ARCHITECTURE & ENGINEERING EVIDENCE — §1.1, §19.134, §19.135, §24.7 */}
        <CanonicalEvidenceSection />

        {/* 7. KEY METRICS */}
        <KeyMetricsStrip />

        {/* 8. FINAL CTA */}
        <FinalCTA onNavigate={navigate} onExplorePortals={openLauncher} />
      </main>

      {/* Sticky footer */}
      <CinematicFooter onNavigate={navigate} />

      {/* Portal launcher overlay */}
      <PortalLauncher
        open={launcherOpen}
        activePortal={activePortal}
        onSelectPortal={setActivePortal}
        onClose={() => setLauncherOpen(false)}
      />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 3: THREE PILLARS — concise, the core SGTX value proposition
// ═══════════════════════════════════════════════════════════════════════════════

const PILLARS = [
  {
    icon: Lock,
    title: "Non-Custodial by Structure",
    desc: "No funds table exists. Settlement is direct bank-to-bank (ISO 20022 native). We never hold funds, take title to goods, or intermediate.",
    accent: "#34d399",
    stat: "0",
    statLabel: "funds held",
  },
  {
    icon: ShieldCheck,
    title: "Governor-Governed",
    desc: "Every irreversible action passes through 7 constitutional gates (G1–G7). OPA + WasmEdge enforce at compile time. AI may advise — never act alone.",
    accent: "#a78bfa",
    stat: "38",
    statLabel: "constitutional points",
  },
  {
    icon: Globe2,
    title: "Jurisdiction-Aware",
    desc: "35 jurisdictions with country-specific payment rails, open banking, crypto legal status, and finance-approval checklists. Strictest rule always wins.",
    accent: "#22d3ee",
    stat: "212",
    statLabel: "countries covered",
  },
];

function ThreePillars() {
  return (
    <section id="pillars" className="relative py-24 lg:py-32 px-5 lg:px-8">
      <div className="max-w-[1200px] mx-auto">
        {/* Section label */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className="text-center mb-12"
        >
          <span className="text-[11px] font-mono text-cyan-400 uppercase tracking-[0.3em]">The Three Pillars</span>
        </motion.div>

        {/* Heading */}
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-[clamp(1.75rem,4.5vw,3.5rem)] font-bold leading-[1.1] tracking-[-0.02em] text-white text-center max-w-3xl mx-auto mb-12"
        >
          Not a marketplace.
          <span className="bg-clip-text text-transparent" style={{ backgroundImage: "linear-gradient(120deg,#60a5fa,#a78bfa,#22d3ee)" }}> Infrastructure.</span>
        </motion.h2>

        {/* Pillar cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 lg:gap-6">
          {PILLARS.map((p, i) => {
            const Icon = p.icon;
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-60px" }}
                transition={{ duration: 0.5, delay: i * 0.12 }}
                className="group relative p-6 lg:p-8 rounded-2xl border border-white/[0.06] bg-white/[0.02] backdrop-blur-sm overflow-hidden hover:border-white/[0.12] transition-all"
              >
                {/* Hover glow */}
                <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                  style={{ background: `radial-gradient(circle at 50% 0%, ${p.accent}15 0%, transparent 65%)` }} />

                <div className="relative">
                  {/* Icon + stat */}
                  <div className="flex items-center justify-between mb-5">
                    <div className="w-12 h-12 rounded-xl flex items-center justify-center transition-transform group-hover:scale-110"
                      style={{ background: `${p.accent}15`, border: `1px solid ${p.accent}30` }}>
                      <Icon className="w-6 h-6" style={{ color: p.accent }} />
                    </div>
                    <div className="text-right">
                      <div className="text-[28px] font-bold" style={{ color: p.accent }}>{p.stat}</div>
                      <div className="text-[9px] text-slate-500 uppercase tracking-wider">{p.statLabel}</div>
                    </div>
                  </div>

                  {/* Title + description */}
                  <h3 className="text-[16px] font-semibold text-white mb-2">{p.title}</h3>
                  <p className="text-[13px] text-slate-400 leading-relaxed">{p.desc}</p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SECTION 5: KEY METRICS — compact strip, not a full section
// ═══════════════════════════════════════════════════════════════════════════════

// Each metric is rendered through <CountUp> — number animates 0 → end
// when scrolled into view (IntersectionObserver + rAF ease-out cubic).
// `prefix`/`suffix`/`separator` are passed through so "$24B", "1,796",
// "0.144%" etc. all format correctly. `end: 0` is a no-op guard.
const METRICS = [
  { end: 24, prefix: "$", suffix: "B", label: "Trade value routed", color: "#34d399" },
  { end: 212, label: "Countries covered", color: "#60a5fa" },
  { end: 12, label: "Purpose-built portals", color: "#a78bfa" },
  { end: 0, label: "Funds in custody", color: "#22d3ee" },
  { end: 1796, separator: ",", label: "API endpoints", color: "#fbbf24" },
  { end: 403, label: "Data models", color: "#f87171" },
];

function KeyMetricsStrip() {
  return (
    <section id="scale" className="relative py-16 lg:py-20 px-5 lg:px-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-60px" }}
        transition={{ duration: 0.5 }}
        className="max-w-[1200px] mx-auto"
      >
        <div className="grid grid-cols-3 md:grid-cols-6 gap-2 lg:gap-3 p-5 lg:p-6 rounded-2xl border border-white/[0.06] bg-gradient-to-r from-white/[0.03] to-transparent">
          {METRICS.map((m, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.4, delay: i * 0.06 }}
              className="text-center"
            >
              <CountUp
                end={m.end}
                prefix={m.prefix}
                suffix={m.suffix}
                separator={m.separator}
                duration={1600}
                className="text-[clamp(1.5rem,3.5vw,2.25rem)] font-bold tabular-nums"
                style={{ color: m.color }}
              />
              <div className="text-[9px] lg:text-[10px] text-slate-500 uppercase tracking-wider mt-1">{m.label}</div>
            </motion.div>
          ))}
        </div>
      </motion.div>
    </section>
  );
}

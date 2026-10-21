"use client";

import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX CINEMATIC HERO — Pixel-perfect using the uploaded 3D CGI design
// ═══════════════════════════════════════════════════════════════════════════════
// The hero background IS the uploaded PNG (a high-end 3D CGI render of a
// chrome SGTX logo + orbital ring + container ship over a photorealistic
// city skyline at dusk with warm orange horizon glow).
//
// Layout: SPLIT — text content overlays on the LEFT side over the image,
// with a dark gradient scrim (left→transparent) for text readability.
// The RIGHT side shows the full 3D CGI visual unobscured.
//
// Text content (LEFT):
//   • Pill: "Sovereign Governed Trade Execution Infrastructure"
//   • H1: "Global Trade." / "Governed. Settled." / "On Your Terms." (cyan)
//   • Subtext: non-custodial, ISO 20022, AI-governed
//   • 3 feature icons: Direct Bank Settlement, Dynamic Fee Engine, Non-Custodial
//   • 2 CTAs: Explore the Platform (blue gradient), Watch Video (glassmorphic)
// ═══════════════════════════════════════════════════════════════════════════════

interface CinematicHeroV2Props {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

export function CinematicHeroV2({ onExplorePortals, onNavigate }: CinematicHeroV2Props) {
  return (
    <section className="relative min-h-screen w-full overflow-hidden flex items-center">
      {/* ── BACKGROUND: The uploaded 3D CGI design (pixel-perfect) ─────────────── */}
      {/* Layer 1: The actual design image */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage: "url(/sgtx-hero-bg.png)",
          backgroundPosition: "center right",
        }}
      />

      {/* Layer 2: Dark gradient scrim on the LEFT for text readability
          (transparent on right so the 3D visual shows through) */}
      <div
        className="absolute inset-0"
        style={{
          background: "linear-gradient(90deg, rgba(2,5,13,0.92) 0%, rgba(2,5,13,0.75) 30%, rgba(2,5,13,0.3) 55%, rgba(2,5,13,0.05) 75%, transparent 100%)",
        }}
      />

      {/* Layer 3: Subtle bottom fade for scroll transition */}
      <div
        className="absolute bottom-0 left-0 right-0 h-32 pointer-events-none"
        style={{ background: "linear-gradient(180deg, transparent 0%, #050d1a 100%)" }}
      />

      {/* ── CONTENT: Left-side text overlay ────────────────────────────────────── */}
      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-5 lg:px-8 lg:pl-12 py-20 lg:py-0">
        <div className="flex flex-col gap-5 max-w-xl lg:max-w-lg">

          {/* Pill tagline */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-block px-4 py-1.5 rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-[11px] lg:text-[12px] font-medium tracking-wide text-slate-200">
              Sovereign Governed Trade Execution Infrastructure
            </span>
          </motion.div>

          {/* H1 Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.15 }}
            className="text-4xl lg:text-5xl xl:text-6xl font-bold leading-[1.05] tracking-tight"
          >
            <span className="block text-white">Global Trade.</span>
            <span className="block text-white">Governed. Settled.</span>
            <span className="block" style={{ color: "#00d4ff", textShadow: "0 0 30px rgba(0, 212, 255, 0.5)" }}>
              On Your Terms.
            </span>
          </motion.h1>

          {/* Subtext */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="text-sm lg:text-base text-slate-300/90 leading-relaxed max-w-md"
          >
            Non-custodial infrastructure for sovereign trade execution. Direct bank
            settlement via ISO 20022. AI-governed by constitutional policy. We never
            hold funds, never take title to goods, never broker introductions.
          </motion.p>

          {/* Feature icons (3) */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="flex flex-wrap gap-4 lg:gap-6"
          >
            {[
              { icon: Banknote, title: "Direct Bank Settlement", sub: "ISO 20022 Native", color: "#00d4ff" },
              { icon: Sliders, title: "Dynamic Fee Engine", sub: "Transparent & Adaptive", color: "#e6b84f" },
              { icon: ShieldCheck, title: "Non-Custodial", sub: "You Maintain Control", color: "#10b981" },
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-2.5">
                <div
                  className="flex items-center justify-center w-9 h-9 rounded-full border backdrop-blur-md"
                  style={{ borderColor: `${f.color}50`, background: `${f.color}15` }}
                >
                  <f.icon className="w-4 h-4" style={{ color: f.color }} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[12px] font-semibold text-white leading-tight">{f.title}</span>
                  <span className="text-[10px] text-slate-400 leading-tight">{f.sub}</span>
                </div>
              </div>
            ))}
          </motion.div>

          {/* CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.65 }}
            className="flex gap-3 pt-2"
          >
            <button
              onClick={onExplorePortals}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm text-white transition-all hover:scale-[1.03]"
              style={{
                background: "linear-gradient(135deg, #00d4ff 0%, #0080cc 100%)",
                boxShadow: "0 4px 20px rgba(0, 212, 255, 0.35)",
              }}
            >
              Explore the Platform <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate("access")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm text-white border border-white/20 bg-black/40 backdrop-blur-md hover:border-white/40 transition-all"
            >
              <Play className="w-4 h-4" /> Watch Video
            </button>
          </motion.div>
        </div>
      </div>

      {/* ── Scroll hint ────────────────────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.5 }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[10px] text-slate-500 tracking-widest uppercase z-10"
      >
        Scroll to explore
      </motion.div>
    </section>
  );
}

export default CinematicHeroV2;

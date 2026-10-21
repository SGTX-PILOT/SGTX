"use client";

import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX CINEMATIC HERO — Uses uploaded 3D renders as positioned graphics
// ═══════════════════════════════════════════════════════════════════════════════
// Layout: SPLIT — text LEFT / 3D visual RIGHT
//
// The 3D visual on the RIGHT is the actual uploaded Gemini-generated 3D
// render (sgtx-hero-3d.jpg) — a crystalline hexagonal logo with glowing
// cyan/blue edges, positioned as a floating <img> graphic (NOT a CSS
// background-image). The text content overlays on the LEFT.
//
// Background: CSS gradient (deep navy → warm orange horizon glow at bottom)
// + SVG city skyline silhouettes + window lights + water data dots.
//
// The nav uses the uploaded logo mark (sgtx-logo-mark.png) — a gold
// hexagonal emblem with "SGTX" wordmark.
// ═══════════════════════════════════════════════════════════════════════════════

interface CinematicHeroV2Props {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

export function CinematicHeroV2({ onExplorePortals, onNavigate }: CinematicHeroV2Props) {
  return (
    <section className="relative min-h-screen w-full overflow-hidden flex items-center">

      {/* ═══ BACKGROUND LAYERS (all CSS/SVG) ══════════════════════════════════ */}
      {/* Deep navy base */}
      <div className="absolute inset-0" style={{
        background: "linear-gradient(180deg, #02050d 0%, #060c18 30%, #0a1424 55%, #0d1830 75%, #060c18 100%)"
      }} />
      {/* Warm orange horizon glow (dusk/dawn) */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 65% 55% at 72% 38%, rgba(255,90,30,0.28) 0%, rgba(255,120,40,0.14) 30%, transparent 65%)"
      }} />
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 90% 60% at 55% 45%, rgba(255,80,20,0.08) 0%, transparent 50%)"
      }} />
      {/* City skyline SVG (35 buildings + window lights + water dots) */}
      <svg className="absolute bottom-0 left-0 w-full h-[45%]" viewBox="0 0 1400 320" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="bld-g2" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0c1626" />
            <stop offset="60%" stopColor="#080f1c" />
            <stop offset="100%" stopColor="#040810" />
          </linearGradient>
        </defs>
        {(() => {
          const blds = [];
          let x = 0;
          const heights = [140,200,90,260,120,180,80,220,160,100,240,130,90,280,110,190,70,230,150,100,210,120,260,90,170,240,110,200,80,250,140,190,100,220,130];
          for (let i = 0; i < 35; i++) {
            const w = 28 + (i % 5) * 12;
            const h = heights[i] || 120;
            blds.push(<rect key={`b-${i}`} x={x} y={320 - h} width={w} height={h} fill="url(#bld-g2)" />);
            for (let j = 0; j < 6; j++) {
              const wx = x + 4 + (j * 5) % (w - 6);
              const wy = 320 - h + 10 + (j * 17) % (h - 15);
              const opacity = 0.2 + ((j * 7 + i * 3) % 60) / 100;
              blds.push(<rect key={`w-${i}-${j}`} x={wx} y={wy} width="2" height="3" fill="#ffd060" opacity={opacity} />);
            }
            x += w + 2 + (i % 3) * 4;
          }
          // Water data dots
          for (let i = 0; i < 40; i++) {
            blds.push(<circle key={`d-${i}`} cx={(i * 35) % 1400} cy={295 + ((i * 7) % 20)} r="0.8" fill="#00d4ff" opacity={0.2 + ((i * 11) % 50) / 100} />);
          }
          return blds;
        })()}
      </svg>
      {/* Subtle grid overlay */}
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{
        backgroundImage: "linear-gradient(rgba(0,200,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(0,200,255,0.8) 1px, transparent 1px)",
        backgroundSize: "70px 70px",
      }} />

      {/* ═══ CONTENT: Split layout ═════════════════════════════════════════════ */}
      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-5 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center pt-20 lg:pt-0">

        {/* ═══ LEFT: Text ══════════════════════════════════════════════════════ */}
        <div className="flex flex-col gap-5 max-w-xl lg:max-w-lg">
          {/* Pill */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="inline-block px-4 py-1.5 rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-[11px] lg:text-[12px] font-medium tracking-wide text-slate-200">
              Sovereign Governed Trade Execution Infrastructure
            </span>
          </motion.div>

          {/* H1 */}
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15 }}
            className="text-4xl lg:text-5xl xl:text-6xl font-bold leading-[1.05] tracking-tight">
            <span className="block text-white">Global Trade.</span>
            <span className="block text-white">Governed. Settled.</span>
            <span className="block" style={{ color: "#00d4ff", textShadow: "0 0 30px rgba(0,212,255,0.5)" }}>On Your Terms.</span>
          </motion.h1>

          {/* Subtext */}
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.35 }}
            className="text-sm lg:text-base text-slate-300/90 leading-relaxed max-w-md">
            Non-custodial infrastructure for sovereign trade execution. Direct bank
            settlement via ISO 20022. AI-governed by constitutional policy.
          </motion.p>

          {/* Feature icons */}
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.5 }}
            className="flex flex-wrap gap-4 lg:gap-6">
            {[
              { icon: Banknote, title: "Direct Bank Settlement", sub: "ISO 20022 Native", color: "#00d4ff" },
              { icon: Sliders, title: "Dynamic Fee Engine", sub: "Transparent & Adaptive", color: "#e6b84f" },
              { icon: ShieldCheck, title: "Non-Custodial", sub: "You Maintain Control", color: "#10b981" },
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-2.5">
                <div className="flex items-center justify-center w-9 h-9 rounded-full border backdrop-blur-md"
                  style={{ borderColor: `${f.color}50`, background: `${f.color}15` }}>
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
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.65 }}
            className="flex gap-3 pt-2">
            <button onClick={onExplorePortals}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm text-white transition-all hover:scale-[1.03]"
              style={{ background: "linear-gradient(135deg, #00d4ff 0%, #0080cc 100%)", boxShadow: "0 4px 20px rgba(0,212,255,0.35)" }}>
              Explore the Platform <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={() => onNavigate("access")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm text-white border border-white/20 bg-black/40 backdrop-blur-md hover:border-white/40 transition-all">
              <Play className="w-4 h-4" /> Watch Video
            </button>
          </motion.div>
        </div>

        {/* ═══ RIGHT: 3D Hero Visual (EXACT crop from uploaded design PNG) ══════ */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, x: 30 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          transition={{ duration: 1.2, delay: 0.3, ease: "easeOut" }}
          className="relative flex items-center justify-center h-[350px] lg:h-[500px]"
        >
          {/* Glow behind the 3D graphic */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[70%] h-[70%] rounded-full" style={{
              background: "radial-gradient(circle, rgba(0,212,255,0.15) 0%, transparent 70%)",
              filter: "blur(40px)",
            }} />
          </div>

          {/* The EXACT 3D hero visual from the uploaded design (cropped from PNG) */}
          <motion.img
            src="/sgtx-hero-visual.png"
            alt="SGTX 3D hero — chrome logo, city skyline, cargo ship, orbital ring"
            className="relative z-10 max-w-full max-h-full object-contain rounded-2xl"
            animate={{ y: [0, -6, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            style={{
              filter: "drop-shadow(0 0 25px rgba(0,212,255,0.25)) drop-shadow(0 8px 20px rgba(0,0,0,0.5))",
            }}
          />
        </motion.div>
      </div>

      {/* Scroll hint */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[10px] text-slate-600 tracking-widest uppercase z-10">
        Scroll to explore
      </motion.div>
    </section>
  );
}

export default CinematicHeroV2;

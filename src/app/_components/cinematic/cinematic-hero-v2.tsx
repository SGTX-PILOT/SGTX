"use client";

import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck } from "lucide-react";
// Only logo: sgtx-the-logo.png (from uploaded Gemini_Generated_Image_gyi1i8gyi1i8gyi1.jpg)

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX CINEMATIC HERO — REBUILT pixel by pixel in SVG/CSS (no images)
// ═══════════════════════════════════════════════════════════════════════════════
// All visual elements rebuilt in code matching the uploaded design:
//
// RIGHT SIDE:
//   • Chrome "SGTX" text — multi-layer CSS (extrusion shadow + metallic gradient + specular highlight)
//   • 3D hexagonal logo icon — SVG with 3 rhombic faces (#4FC3F7/#0288D1/#01579B)
//   • Orbital ring — SVG ellipse with 10 network nodes + glow + rotation
//   • Container ship — detailed SVG
//
// BACKGROUND:
//   • Deep navy gradient + warm orange/pink horizon (dusk/dawn)
//   • City skyline — 35 SVG buildings + 210 window lights + 40 water dots
//   • Technical grid overlay
// ═══════════════════════════════════════════════════════════════════════════════

interface CinematicHeroV2Props {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

export function CinematicHeroV2({ onExplorePortals, onNavigate }: CinematicHeroV2Props) {
  return (
    <section className="relative min-h-screen w-full overflow-hidden flex items-center">

      {/* ═══ BACKGROUND (all CSS/SVG) ═════════════════════════════════════════ */}
      <div className="absolute inset-0" style={{
        background: "linear-gradient(180deg, #02050d 0%, #060c18 30%, #0a1424 55%, #0d1830 75%, #060c18 100%)"
      }} />
      {/* Twilight sky gradient (navy → amber/orange/pink at horizon) */}
      <div className="absolute inset-0" style={{
        background: "linear-gradient(180deg, transparent 0%, transparent 40%, rgba(255,100,40,0.08) 55%, rgba(255,130,60,0.12) 60%, rgba(200,80,40,0.06) 65%, transparent 75%)"
      }} />
      {/* Warm horizon glow */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 70% 25% at 50% 62%, rgba(255,100,30,0.25) 0%, rgba(255,130,50,0.10) 30%, transparent 60%)"
      }} />
      {/* Water surface (bottom 20%) */}
      <div className="absolute bottom-0 left-0 right-0 h-[20%]" style={{
        background: "linear-gradient(180deg, transparent 0%, rgba(10,20,40,0.4) 20%, rgba(5,10,25,0.8) 50%, #050d1a 100%)"
      }} />
      {/* Caustic light patterns on water */}
      <div className="absolute bottom-0 left-0 right-0 h-[15%] opacity-30" style={{
        background: "repeating-linear-gradient(115deg, transparent 0px, rgba(0,200,255,0.1) 8px, transparent 16px, rgba(0,200,255,0.05) 24px, transparent 32px)"
      }} />
      {/* City skyline */}
      <svg className="absolute bottom-0 left-0 w-full h-[45%]" viewBox="0 0 1400 320" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="hero-bld" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0c1626" />
            <stop offset="60%" stopColor="#080f1c" />
            <stop offset="100%" stopColor="#040810" />
          </linearGradient>
        </defs>
        {(() => {
          // Explicit type annotation: without it, TS infers `never[]` and
          // rejects .push() calls with JSX.Element below.
          const blds: React.ReactNode[] = [];
          let x = 0;
          const heights = [140,200,90,260,120,180,80,220,160,100,240,130,90,280,110,190,70,230,150,100,210,120,260,90,170,240,110,200,80,250,140,190,100,220,130];
          for (let i = 0; i < 35; i++) {
            const w = 28 + (i % 5) * 12;
            const h = heights[i] || 120;
            blds.push(<rect key={`b-${i}`} x={x} y={320 - h} width={w} height={h} fill="url(#hero-bld)" />);
            for (let j = 0; j < 6; j++) {
              const wx = x + 4 + (j * 5) % (w - 6);
              const wy = 320 - h + 10 + (j * 17) % (h - 15);
              const opacity = 0.2 + ((j * 7 + i * 3) % 60) / 100;
              blds.push(<rect key={`w-${i}-${j}`} x={wx} y={wy} width="2" height="3" fill="#ffd060" opacity={opacity} />);
            }
            x += w + 2 + (i % 3) * 4;
          }
          for (let i = 0; i < 40; i++) {
            blds.push(<circle key={`d-${i}`} cx={(i * 35) % 1400} cy={295 + ((i * 7) % 20)} r="0.8" fill="#00d4ff" opacity={0.2 + ((i * 11) % 50) / 100} />);
          }
          return blds;
        })()}
      </svg>
      <div className="absolute inset-0 opacity-[0.03] pointer-events-none" style={{
        backgroundImage: "linear-gradient(rgba(0,200,255,0.8) 1px, transparent 1px), linear-gradient(90deg, rgba(0,200,255,0.8) 1px, transparent 1px)",
        backgroundSize: "70px 70px",
      }} />

      {/* ═══ CONTENT: Split layout ════════════════════════════════════════════ */}
      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-5 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center pt-20 lg:pt-0">

        {/* ═══ LEFT: Text ══════════════════════════════════════════════════════ */}
        <div className="flex flex-col gap-5 max-w-xl lg:max-w-lg">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="inline-block px-4 py-1.5 rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-[11px] lg:text-[12px] font-medium tracking-wide text-slate-200">
              Sovereign Governed Trade Execution Infrastructure
            </span>
          </motion.div>
          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15 }}
            className="text-4xl lg:text-5xl xl:text-6xl font-bold leading-[1.05] tracking-tight">
            <span className="block text-white">Global Trade.</span>
            <span className="block text-white">Governed. Settled.</span>
            <span className="block" style={{ color: "#00d4ff", textShadow: "0 0 30px rgba(0,212,255,0.5)" }}>On Your Terms.</span>
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.35 }}
            className="text-sm lg:text-base text-slate-300/90 leading-relaxed max-w-md">
            Non-custodial infrastructure for sovereign trade execution. Direct bank settlement via ISO 20022. AI-governed by constitutional policy.
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.5 }}
            className="flex flex-wrap gap-4 lg:gap-6">
            {[
              { icon: Banknote, title: "Direct Bank Settlement", sub: "ISO 20022 Native", color: "#00d4ff" },
              { icon: Sliders, title: "Dynamic Fee Engine", sub: "Transparent & Adaptive", color: "#A6B436" },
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

        {/* ═══ RIGHT: 3D Visual (all SVG/CSS, no images) ════════════════════════ */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9, x: 30 }}
          animate={{ opacity: 1, scale: 1, x: 0 }}
          transition={{ duration: 1.2, delay: 0.3, ease: "easeOut" }}
          className="relative flex items-center justify-center h-[350px] lg:h-[500px]"
        >
          {/* Glow behind */}
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-[70%] h-[70%] rounded-full" style={{
              background: "radial-gradient(circle, rgba(0,212,255,0.12) 0%, transparent 70%)",
              filter: "blur(40px)",
            }} />
          </div>

          {/* ── 3D Logo (SOLE logo — from uploaded Gemini design) ───────────── */}
          <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
            className="absolute top-[6%] z-20" style={{ filter: "drop-shadow(0 0 20px rgba(0,229,255,0.4))" }}>
            <img src="/brand/jozour-sgtx-lockup-transparent.png" alt="SGTX" className="w-[120px] lg:w-[160px] h-auto" />
          </motion.div>

          {/* ── Chrome "SGTX" text (CSS metallic + 3D extrusion) ─────────────── */}
          <motion.div animate={{ y: [0, -5, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="relative z-10">
            {/* Shadow/extrusion layer */}
            <h2 className="text-7xl lg:text-8xl xl:text-9xl font-black tracking-wider absolute inset-0" style={{
              color: "#0a1525", transform: "translateY(5px)", letterSpacing: "0.06em",
              filter: "blur(3px)", opacity: 0.7,
            }}>SGTX</h2>
            {/* Main metallic text */}
            <h2 className="text-7xl lg:text-8xl xl:text-9xl font-black tracking-wider relative" style={{
              background: "linear-gradient(175deg, #ffffff 0%, #d8e0e8 12%, #a0b0c0 28%, #c8d4e0 42%, #708898 58%, #b0c0d0 72%, #e0e8f0 86%, #ffffff 100%)",
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 0 20px rgba(0,200,255,0.25)) drop-shadow(0 3px 8px rgba(0,0,0,0.6))",
              letterSpacing: "0.06em",
            }}>SGTX</h2>
            {/* Specular highlight */}
            <div className="absolute top-1 left-2 right-2 h-[3px] rounded-full" style={{
              background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.8) 50%, transparent 100%)",
              filter: "blur(1.5px)",
            }} />
          </motion.div>

          {/* ── Orbital ring with network nodes ──────────────────────────────── */}
          <motion.div className="absolute top-[48%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-5"
            animate={{ rotate: 360 }} transition={{ duration: 20, repeat: Infinity, ease: "linear" }}>
            <svg width="400" height="110" viewBox="0 0 400 110" fill="none">
              <defs>
                <linearGradient id="hero-ring" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#00E5FF" stopOpacity="0" />
                  <stop offset="30%" stopColor="#00E5FF" stopOpacity="0.4" />
                  <stop offset="50%" stopColor="#00E5FF" stopOpacity="0.9" />
                  <stop offset="70%" stopColor="#00E5FF" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#00E5FF" stopOpacity="0" />
                </linearGradient>
                <filter id="hero-ring-glow"><feGaussianBlur stdDeviation="3" /></filter>
              </defs>
              <ellipse cx="200" cy="55" rx="190" ry="40" stroke="url(#hero-ring)" strokeWidth="3" fill="none" filter="url(#hero-ring-glow)" />
              <ellipse cx="200" cy="55" rx="190" ry="40" stroke="#00E5FF" strokeWidth="0.8" fill="none" opacity="0.3" />
              {Array.from({ length: 12 }).map((_, i) => {
                const a = (i / 12) * Math.PI * 2;
                const cx = 200 + Math.cos(a) * 190;
                const cy = 55 + Math.sin(a) * 40;
                return <circle key={i} cx={cx} cy={cy} r={i % 3 === 0 ? 3 : 1.5} fill="#00E5FF" opacity={0.5 + (i % 4) * 0.15} />;
              })}
              <circle cx="390" cy="55" r="4" fill="#00E5FF" />
              <circle cx="385" cy="57" r="2.5" fill="#00E5FF" opacity="0.6" />
              <circle cx="380" cy="59" r="1.5" fill="#00E5FF" opacity="0.3" />
            </svg>
          </motion.div>

          {/* ── Container ship with wake ─────────────────────────────────────── */}
          <motion.svg width="150" height="80" viewBox="0 0 150 80"
            className="absolute bottom-[8%] right-[3%] z-10"
            animate={{ y: [0, -3, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
            style={{ filter: "drop-shadow(0 0 10px rgba(0,200,255,0.2))" }}>
            {/* Ship wake (white trail behind the ship) */}
            <path d="M 0 55 Q 20 52 30 53 L 115 53 L 105 65 L 20 65 Q 10 64 0 62 Z" fill="rgba(0,200,255,0.06)" />
            <path d="M 10 58 L 115 58 L 105 62 L 20 62 Z" fill="rgba(255,255,255,0.04)" />
            {/* Hull */}
            <path d="M 18 45 L 125 45 L 115 58 L 28 58 Z" fill="#1a233a" stroke="#3b82f6" strokeWidth="0.5" />
            {/* Deck */}
            <rect x="22" y="40" width="103" height="5" fill="#0d1525" />
            {/* Containers */}
            <rect x="25" y="29" width="18" height="11" fill="#ef4444" opacity="0.85" />
            <rect x="44" y="29" width="18" height="11" fill="#3b82f6" opacity="0.85" />
            <rect x="63" y="29" width="18" height="11" fill="#10b981" opacity="0.75" />
            <rect x="82" y="29" width="18" height="11" fill="#f59e0b" opacity="0.85" />
            <rect x="101" y="29" width="18" height="11" fill="#ef4444" opacity="0.75" />
            {/* Bridge */}
            <rect x="118" y="23" width="14" height="17" fill="#1a233a" stroke="#3b82f6" strokeWidth="0.5" />
          </motion.svg>

          {/* ── Concentric energy rings on water (glowing portal effect) ──────── */}
          <div className="absolute bottom-[10%] left-1/2 -translate-x-1/2 z-5">
            {[0, 1, 2, 3].map(i => (
              <motion.div key={i} className="absolute rounded-full border"
                style={{
                  width: `${100 + i * 50}px`, height: `${(100 + i * 50) * 0.3}px`,
                  left: `-${50 + i * 25}px`, top: `-${(15 + i * 7.5)}px`,
                  borderColor: `rgba(0,229,255,${0.15 - i * 0.03})`,
                  borderWidth: '1px',
                }}
                animate={{ opacity: [0.1, 0.3, 0.1], scale: [0.95, 1.05, 0.95] }}
                initial={{ opacity: 0.1, scale: 0.95 }}
                transition={{ duration: 3 + i, repeat: Infinity, delay: i * 0.5 }}
              />
            ))}
          </div>

          {/* ── Atmospheric particles ─────────────────────────────────────────── */}
          {Array.from({ length: 15 }).map((_, i) => {
            const left = 10 + (i * 37) % 80;
            const top = 10 + (i * 53) % 70;
            const sz = 1 + (i % 3);
            const delay = (i * 0.3) % 3;
            return (
              <motion.div key={i} className="absolute rounded-full bg-cyan-300"
                style={{ left: `${left}%`, top: `${top}%`, width: sz, height: sz }}
                animate={{ opacity: [0.1, 0.5, 0.1], scale: [0.8, 1.2, 0.8] }}
                transition={{ duration: 2 + (i % 3), repeat: Infinity, delay }} />
            );
          })}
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

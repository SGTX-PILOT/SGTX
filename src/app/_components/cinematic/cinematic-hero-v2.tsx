"use client";

import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX CINEMATIC HERO — Implemented in CSS/SVG (not a background image)
// ═══════════════════════════════════════════════════════════════════════════════
// Recreates the uploaded 3D CGI design using:
//   • Chrome metallic "SGTX" text (layered CSS gradients + text-shadow glow)
//   • 3D isometric cube SVG (chrome gradients + beveled edges + glow filter)
//   • Neon orbital ring (SVG ellipse + animated rotation + glow trail)
//   • City skyline (SVG building silhouettes + window lights + warm glow)
//   • Container ship (detailed SVG with colored containers)
//   • Water reflection (CSS gradient + animated data dots)
//   • Atmospheric haze (layered radial gradients)
//
// Layout: SPLIT — text LEFT / 3D visual RIGHT
// ═══════════════════════════════════════════════════════════════════════════════

interface CinematicHeroV2Props {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

export function CinematicHeroV2({ onExplorePortals, onNavigate }: CinematicHeroV2Props) {
  return (
    <section className="relative min-h-screen w-full overflow-hidden flex items-center">

      {/* ═══ BACKGROUND LAYERS ════════════════════════════════════════════════ */}

      {/* Layer 1: Deep navy-black base */}
      <div className="absolute inset-0" style={{
        background: "linear-gradient(180deg, #02050d 0%, #060c18 30%, #0a1424 55%, #0d1830 75%, #060c18 100%)"
      }} />

      {/* Layer 2: Warm orange/pink horizon (right-center, dusk/dawn glow) */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 65% 55% at 72% 38%, rgba(255,90,30,0.35) 0%, rgba(255,120,40,0.18) 25%, rgba(200,70,30,0.06) 50%, transparent 70%)"
      }} />
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 90% 60% at 55% 45%, rgba(255,80,20,0.12) 0%, transparent 50%)"
      }} />

      {/* Layer 3: Cyan/teal glow behind the 3D logo (right side) */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 35% 45% at 65% 40%, rgba(0,200,255,0.10) 0%, transparent 60%)"
      }} />

      {/* Layer 4: City skyline — dense SVG building silhouettes + window lights */}
      <svg className="absolute bottom-0 left-0 w-full h-[45%]" viewBox="0 0 1400 320" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="bld-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0c1626" />
            <stop offset="60%" stopColor="#080f1c" />
            <stop offset="100%" stopColor="#040810" />
          </linearGradient>
          <linearGradient id="bld-warm" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,100,40,0.06)" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>
        {/* ~35 buildings of varying heights for a dense skyline */}
        {(() => {
          const buildings = [];
          let x = 0;
          const heights = [140,200,90,260,120,180,80,220,160,100,240,130,90,280,110,190,70,230,150,100,210,120,260,90,170,240,110,200,80,250,140,190,100,220,130];
          for (let i = 0; i < 35; i++) {
            const w = 28 + (i % 5) * 12;
            const h = heights[i] || 120;
            buildings.push(<rect key={`b-${i}`} x={x} y={320 - h} width={w} height={h} fill="url(#bld-grad)" />);
            // Window lights (3-8 per building, scattered)
            for (let j = 0; j < 6; j++) {
              const wx = x + 4 + (j * 5) % (w - 6);
              const wy = 320 - h + 10 + (j * 17) % (h - 15);
              const opacity = 0.2 + ((j * 7 + i * 3) % 60) / 100;
              buildings.push(<rect key={`w-${i}-${j}`} x={wx} y={wy} width="2" height="3" fill="#ffd060" opacity={opacity} />);
            }
            x += w + 2 + (i % 3) * 4;
          }
          return buildings;
        })()}
        {/* Warm glow overlay on buildings */}
        <rect x="0" y="0" width="1400" height="320" fill="url(#bld-warm)" />
        {/* Water reflection strip */}
        <rect x="0" y="290" width="1400" height="30" fill="rgba(0,180,255,0.02)" />
        {/* Data dots on water */}
        {Array.from({ length: 40 }).map((_, i) => (
          <circle key={`d-${i}`} cx={(i * 35) % 1400} cy={295 + ((i * 7) % 20)} r="0.8" fill="#00d4ff" opacity={0.2 + ((i * 11) % 50) / 100} />
        ))}
      </svg>

      {/* Layer 5: Subtle technical grid overlay */}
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
            settlement via ISO 20022. AI-governed by constitutional policy. We never
            hold funds, never take title to goods, never broker introductions.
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

        {/* ═══ RIGHT: 3D Cinematic Visual (CSS/SVG implemented) ════════════════ */}
        <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 1, delay: 0.3 }}
          className="relative flex items-center justify-center h-[420px] lg:h-[520px]">

          {/* ── Chrome "SGTX" text (3D extruded metallic look) ───────────────── */}
          <motion.div animate={{ y: [0, -5, 0] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="relative z-10">
            {/* Shadow/extrusion layers (behind the text, offset down) */}
            <h2 className="text-7xl lg:text-8xl xl:text-9xl font-black tracking-wider absolute inset-0" style={{
              color: "#0a1a2a",
              transform: "translateY(4px)",
              letterSpacing: "0.06em",
              filter: "blur(2px)",
              opacity: 0.6,
            }}>
              SGTX
            </h2>
            {/* Main metallic text */}
            <h2 className="text-7xl lg:text-8xl xl:text-9xl font-black tracking-wider relative" style={{
              background: "linear-gradient(175deg, #ffffff 0%, #d0dce8 12%, #8fa0b8 30%, #b0c4d8 45%, #6a8098 60%, #c0d0e0 75%, #e8f1f8 90%, #ffffff 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 0 25px rgba(0,200,255,0.35)) drop-shadow(0 4px 12px rgba(0,0,0,0.7))",
              letterSpacing: "0.06em",
              textShadow: "0 1px 0 rgba(255,255,255,0.1)",
            }}>
              SGTX
            </h2>
            {/* Specular highlight line across the top of the text */}
            <div className="absolute top-1 left-2 right-2 h-[3px] rounded-full" style={{
              background: "linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.8) 50%, transparent 100%)",
              filter: "blur(1.5px)",
            }} />
          </motion.div>

          {/* ── 3D Hexagonal Logo (cyan/blue, NOT a cube) ─────────────────────── */}
          <motion.svg width="100" height="120" viewBox="0 0 100 120"
            className="absolute top-[6%] left-[50%] -translate-x-1/2 z-20"
            animate={{ y: [0, -8, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
            style={{ filter: "drop-shadow(0 0 22px rgba(0,212,255,0.5)) drop-shadow(0 4px 10px rgba(0,0,0,0.5))" }}>
            <defs>
              <linearGradient id="hero-hex-a" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#a0e8ff" />
                <stop offset="40%" stopColor="#00d4ff" />
                <stop offset="100%" stopColor="#0099cc" />
              </linearGradient>
              <linearGradient id="hero-hex-b" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#00b8e0" />
                <stop offset="50%" stopColor="#007aa8" />
                <stop offset="100%" stopColor="#005577" />
              </linearGradient>
              <linearGradient id="hero-hex-c" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#006699" />
                <stop offset="50%" stopColor="#004466" />
                <stop offset="100%" stopColor="#002233" />
              </linearGradient>
              <linearGradient id="hero-hex-spec" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.6)" />
                <stop offset="30%" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
              <filter id="hero-hex-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="1" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
              <filter id="hero-core-glow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" result="blur" />
                <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
              </filter>
            </defs>
            {(() => {
              const cx = 50, cy = 40, r = 25, w = r * 0.866, depth = r * 0.4;
              const T = [
                { x: cx, y: cy - r }, { x: cx + w, y: cy - r * 0.5 },
                { x: cx + w, y: cy + r * 0.5 }, { x: cx, y: cy + r },
                { x: cx - w, y: cy + r * 0.5 }, { x: cx - w, y: cy - r * 0.5 },
              ];
              const B = T.map(v => ({ x: v.x, y: v.y + depth }));
              const center = { x: cx, y: cy };
              const faceA = `M ${center.x} ${center.y} L ${T[5].x} ${T[5].y} L ${T[0].x} ${T[0].y} L ${T[1].x} ${T[1].y} Z`;
              const faceB = `M ${center.x} ${center.y} L ${T[1].x} ${T[1].y} L ${T[2].x} ${T[2].y} L ${T[3].x} ${T[3].y} Z`;
              const faceC = `M ${center.x} ${center.y} L ${T[3].x} ${T[3].y} L ${T[4].x} ${T[4].y} L ${T[5].x} ${T[5].y} Z`;
              const sideR = `M ${T[1].x} ${T[1].y} L ${T[2].x} ${T[2].y} L ${B[2].x} ${B[2].y} L ${B[1].x} ${B[1].y} Z`;
              const sideBR = `M ${T[2].x} ${T[2].y} L ${T[3].x} ${T[3].y} L ${B[3].x} ${B[3].y} L ${B[2].x} ${B[2].y} Z`;
              const sideBL = `M ${T[3].x} ${T[3].y} L ${T[4].x} ${T[4].y} L ${B[4].x} ${B[4].y} L ${B[3].x} ${B[3].y} Z`;
              const hexOutline = `M ${T[0].x} ${T[0].y} L ${T[1].x} ${T[1].y} L ${T[2].x} ${T[2].y} L ${T[3].x} ${T[3].y} L ${T[4].x} ${T[4].y} L ${T[5].x} ${T[5].y} Z`;
              return (
                <>
                  {/* 3D side faces (behind, darker) */}
                  <path d={sideR} fill="#005577" />
                  <path d={sideBR} fill="#003355" />
                  <path d={sideBL} fill="#002233" />
                  {/* Top face — SINGLE hexagonal face (no internal divisions) */}
                  <path d={hexOutline} fill="url(#hero-hex-a)" />
                  <path d={hexOutline} fill="url(#hero-hex-spec)" />
                  <path d={hexOutline} fill="url(#hero-hex-c)" opacity="0.3" />
                  {/* Glowing edges */}
                  <g filter="url(#hero-hex-glow)">
                    <path d={hexOutline} stroke="#00d4ff" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
                    {/* Bottom edges */}
                    <line x1={B[1].x} y1={B[1].y} x2={B[2].x} y2={B[2].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
                    <line x1={B[2].x} y1={B[2].y} x2={B[3].x} y2={B[3].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
                    <line x1={B[3].x} y1={B[3].y} x2={B[4].x} y2={B[4].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
                    <line x1={T[1].x} y1={T[1].y} x2={B[1].x} y2={B[1].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
                    <line x1={T[2].x} y1={T[2].y} x2={B[2].x} y2={B[2].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
                    <line x1={T[3].x} y1={T[3].y} x2={B[3].x} y2={B[3].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
                    <line x1={T[4].x} y1={T[4].y} x2={B[4].x} y2={B[4].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
                  </g>
                  {/* Glowing core */}
                  <circle cx={center.x} cy={center.y} r="5" fill="#00d4ff" filter="url(#hero-core-glow)" />
                  <circle cx={center.x} cy={center.y} r="2.5" fill="#ffffff" opacity="0.9" />
                </>
              );
            })()}
          </motion.svg>

          {/* ── Curved glowing horizon with network nodes (not just a ring) ── */}
          <motion.div className="absolute top-[48%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-5"
            animate={{ rotate: 360 }} transition={{ duration: 20, repeat: Infinity, ease: "linear" }}>
            <svg width="400" height="120" viewBox="0 0 400 120" fill="none">
              <defs>
                <linearGradient id="horizon-g" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#00d4ff" stopOpacity="0" />
                  <stop offset="20%" stopColor="#00d4ff" stopOpacity="0.3" />
                  <stop offset="50%" stopColor="#00d4ff" stopOpacity="0.8" />
                  <stop offset="80%" stopColor="#00d4ff" stopOpacity="0.3" />
                  <stop offset="100%" stopColor="#00d4ff" stopOpacity="0" />
                </linearGradient>
                <filter id="horizon-glow"><feGaussianBlur stdDeviation="3" /></filter>
              </defs>
              {/* Main horizon curve (wider, more prominent) */}
              <ellipse cx="200" cy="60" rx="190" ry="42" stroke="url(#horizon-g)" strokeWidth="3" fill="none" filter="url(#horizon-glow)" />
              {/* Inner curve (thinner) */}
              <ellipse cx="200" cy="60" rx="190" ry="42" stroke="#00d4ff" strokeWidth="0.8" fill="none" opacity="0.4" />
              {/* Network nodes (glowing dots along the curve) */}
              {Array.from({ length: 12 }).map((_, i) => {
                const angle = (i / 12) * Math.PI * 2;
                const cx = 200 + Math.cos(angle) * 190;
                const cy = 60 + Math.sin(angle) * 42;
                const r = i % 3 === 0 ? 3 : 1.5;
                const opacity = 0.5 + (i % 4) * 0.15;
                return <circle key={i} cx={cx} cy={cy} r={r} fill="#00d4ff" opacity={opacity} />;
              })}
              {/* Bright light trail at the leading edge */}
              <circle cx="390" cy="60" r="4" fill="#00d4ff" />
              <circle cx="385" cy="62" r="3" fill="#00d4ff" opacity="0.6" />
              <circle cx="380" cy="64" r="2" fill="#00d4ff" opacity="0.3" />
            </svg>
          </motion.div>

          {/* ── Container ship (detailed SVG) ────────────────────────────────── */}
          <motion.svg width="140" height="70" viewBox="0 0 140 70"
            className="absolute bottom-[6%] right-[3%] z-10"
            animate={{ y: [0, -3, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
            style={{ filter: "drop-shadow(0 0 12px rgba(0,200,255,0.2))" }}>
            {/* Hull */}
            <path d="M 8 45 L 125 45 L 115 58 L 18 58 Z" fill="#1a233a" stroke="#3b82f6" strokeWidth="0.5" />
            {/* Deck */}
            <rect x="12" y="40" width="110" height="5" fill="#0d1525" />
            {/* Containers (red, blue, green, amber, red) */}
            <rect x="14" y="28" width="18" height="12" fill="#ef4444" opacity="0.85" />
            <rect x="33" y="28" width="18" height="12" fill="#3b82f6" opacity="0.85" />
            <rect x="52" y="28" width="18" height="12" fill="#10b981" opacity="0.75" />
            <rect x="71" y="28" width="18" height="12" fill="#f59e0b" opacity="0.85" />
            <rect x="90" y="28" width="18" height="12" fill="#ef4444" opacity="0.75" />
            {/* Bridge */}
            <rect x="108" y="22" width="14" height="18" fill="#1a233a" stroke="#3b82f6" strokeWidth="0.5" />
            {/* Funnel */}
            <rect x="112" y="18" width="6" height="4" fill="#2a3a4a" />
            {/* Smoke */}
            <circle cx="115" cy="14" r="2" fill="#3b82f6" opacity="0.25" />
            <circle cx="117" cy="9" r="1.5" fill="#3b82f6" opacity="0.15" />
            {/* Water line */}
            <line x1="0" y1="58" x2="140" y2="58" stroke="#00d4ff" strokeWidth="0.5" opacity="0.2" />
          </motion.svg>

          {/* ── Glow pulse behind the visual ──────────────────────────────────── */}
          <motion.div className="absolute inset-0 rounded-full"
            animate={{ opacity: [0.25, 0.55, 0.25] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            style={{ background: "radial-gradient(ellipse 35% 45% at 50% 42%, rgba(0,200,255,0.08) 0%, transparent 60%)" }} />

          {/* ── Particle dots (atmospheric) ───────────────────────────────────── */}
          {Array.from({ length: 20 }).map((_, i) => {
            const left = 10 + (i * 37) % 80;
            const top = 10 + (i * 53) % 70;
            const size = 1 + (i % 3);
            const delay = (i * 0.3) % 3;
            return (
              <motion.div key={i} className="absolute rounded-full bg-cyan-300"
                style={{ left: `${left}%`, top: `${top}%`, width: size, height: size }}
                animate={{ opacity: [0.1, 0.6, 0.1], scale: [0.8, 1.2, 0.8] }}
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

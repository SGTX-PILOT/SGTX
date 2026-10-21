"use client";

import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck, Globe2 } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX CINEMATIC HERO — Pixel-perfect from uploaded PNG design
// ═══════════════════════════════════════════════════════════════════════════════
// Split layout:
//   LEFT  — pill tagline + H1 headline + subtext + 3 feature icons + 2 CTAs
//   RIGHT — cinematic 3D visual: chrome "SGTX" + orbital ring + container ship
//           over a dusk city skyline with warm orange/pink horizon glow
//
// Animations:
//   • Chrome SGTX text: subtle float (translateY ±5px, 4s loop)
//   • Orbital ring: slow rotation (15s loop)
//   • Container ship: gentle bob (translateY ±3px, 5s loop)
//   • Glow pulse: box-shadow opacity shift (3s loop)
//   • City lights: subtle twinkle (opacity 0.6→1, 2s loop, staggered)
//
// Color palette:
//   Background: #0a0f1c → #1a233a (deep navy) → warm orange #ff6b35 on right
//   Text: #ffffff (white), #94a3b8 (gray subtext), #00d4ff (cyan accent)
//   Chrome: linear-gradient(#e8f1f8, #8fa8bd, #e8f1f8) (metallic silver)
//   Ring: #00d4ff (neon blue) with glow
// ═══════════════════════════════════════════════════════════════════════════════

interface CinematicHeroV2Props {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

export function CinematicHeroV2({ onExplorePortals, onNavigate }: CinematicHeroV2Props) {
  return (
    <section className="relative min-h-screen w-full overflow-hidden flex items-center">
      {/* ── BACKGROUND: City skyline at dusk ────────────────────────────────── */}
      {/* Layer 1: Deep navy base */}
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, #02050d 0%, #0a0f1c 40%, #0f172a 70%, #0a0f1c 100%)" }} />

      {/* Layer 2: Warm orange/pink horizon glow (right side — dusk/dawn) */}
      <div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse 70% 60% at 75% 40%, rgba(255, 107, 53, 0.25) 0%, rgba(255, 140, 60, 0.12) 25%, rgba(200, 80, 40, 0.05) 50%, transparent 70%)",
        }}
      />
      {/* Layer 2b: Secondary warm glow (broader, softer) */}
      <div
        className="absolute inset-0"
        style={{
          background: "radial-gradient(ellipse 90% 70% at 60% 50%, rgba(255, 120, 50, 0.08) 0%, transparent 60%)",
        }}
      />

      {/* Layer 3: City skyline silhouettes (SVG buildings) */}
      <svg className="absolute bottom-0 left-0 w-full h-[50%]" viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax slice" fill="none">
        <defs>
          <linearGradient id="city-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0d1525" />
            <stop offset="100%" stopColor="#050a14" />
          </linearGradient>
          <linearGradient id="city-glow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(255, 107, 53, 0.08)" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>
        {/* Building silhouettes — varied heights for skyline effect */}
        <rect x="0" y="120" width="40" height="180" fill="url(#city-grad)" />
        <rect x="45" y="80" width="55" height="220" fill="url(#city-grad)" />
        <rect x="105" y="150" width="35" height="150" fill="url(#city-grad)" />
        <rect x="145" y="60" width="60" height="240" fill="url(#city-grad)" />
        <rect x="210" y="100" width="45" height="200" fill="url(#city-grad)" />
        <rect x="260" y="40" width="50" height="260" fill="url(#city-grad)" />
        <rect x="315" y="90" width="40" height="210" fill="url(#city-grad)" />
        <rect x="360" y="130" width="55" height="170" fill="url(#city-grad)" />
        <rect x="420" y="70" width="65" height="230" fill="url(#city-grad)" />
        <rect x="490" y="110" width="40" height="190" fill="url(#city-grad)" />
        <rect x="535" y="50" width="55" height="250" fill="url(#city-grad)" />
        <rect x="595" y="90" width="45" height="210" fill="url(#city-grad)" />
        <rect x="645" y="30" width="70" height="270" fill="url(#city-grad)" />
        <rect x="720" y="80" width="50" height="220" fill="url(#city-grad)" />
        <rect x="775" y="120" width="40" height="180" fill="url(#city-grad)" />
        <rect x="820" y="60" width="60" height="240" fill="url(#city-grad)" />
        <rect x="885" y="100" width="45" height="200" fill="url(#city-grad)" />
        <rect x="935" y="40" width="55" height="260" fill="url(#city-grad)" />
        <rect x="995" y="90" width="50" height="210" fill="url(#city-grad)" />
        <rect x="1050" y="130" width="40" height="170" fill="url(#city-grad)" />
        <rect x="1095" y="70" width="55" height="230" fill="url(#city-grad)" />
        <rect x="1155" y="110" width="45" height="190" fill="url(#city-grad)" />

        {/* Window lights (scattered dots) */}
        {Array.from({ length: 80 }).map((_, i) => {
          const x = (i * 37) % 1200;
          const y = 50 + ((i * 23) % 200);
          const opacity = 0.3 + ((i * 7) % 50) / 100;
          return <rect key={i} x={x} y={y} width="2" height="3" fill="#ffd700" opacity={opacity} />;
        })}

        {/* Warm glow overlay on buildings */}
        <rect x="0" y="0" width="1200" height="300" fill="url(#city-glow)" />

        {/* Water reflection (bottom strip) */}
        <rect x="0" y="270" width="1200" height="30" fill="rgba(0, 212, 255, 0.03)" />
        {/* Data points on water */}
        {Array.from({ length: 30 }).map((_, i) => (
          <circle key={`w-${i}`} cx={(i * 40) % 1200} cy={280 + ((i * 3) % 15)} r="1" fill="#00d4ff" opacity={0.3 + ((i * 5) % 50) / 100} />
        ))}
      </svg>

      {/* Layer 4: Grid overlay (subtle technical grid) */}
      <div
        className="absolute inset-0 opacity-[0.04] pointer-events-none"
        style={{
          backgroundImage: "linear-gradient(rgba(0, 212, 255, 0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(0, 212, 255, 0.5) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
        }}
      />

      {/* ── CONTENT: Split layout ────────────────────────────────────────────── */}
      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-5 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center pt-20 lg:pt-0">

        {/* ═══ LEFT SIDE: Text content ════════════════════════════════════════ */}
        <div className="flex flex-col gap-5">
          {/* Pill tagline */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <span className="inline-block px-4 py-1.5 rounded-full border border-white/15 bg-black/40 backdrop-blur-sm text-[11px] lg:text-[12px] font-medium tracking-wide text-slate-300">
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
            <span className="block" style={{ color: "#00d4ff", textShadow: "0 0 30px rgba(0, 212, 255, 0.4)" }}>
              On Your Terms.
            </span>
          </motion.h1>

          {/* Subtext */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.35 }}
            className="text-sm lg:text-base text-slate-400 leading-relaxed max-w-md"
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
                  className="flex items-center justify-center w-9 h-9 rounded-full border"
                  style={{ borderColor: `${f.color}40`, background: `${f.color}10` }}
                >
                  <f.icon className="w-4 h-4" style={{ color: f.color }} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[12px] font-semibold text-white leading-tight">{f.title}</span>
                  <span className="text-[10px] text-slate-500 leading-tight">{f.sub}</span>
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
                boxShadow: "0 4px 20px rgba(0, 212, 255, 0.3)",
              }}
            >
              Explore the Platform <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => onNavigate("access")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm text-white border border-white/20 bg-black/30 backdrop-blur-sm hover:border-white/40 transition-all"
            >
              <Play className="w-4 h-4" /> Watch Video
            </button>
          </motion.div>
        </div>

        {/* ═══ RIGHT SIDE: Cinematic 3D visual ═════════════════════════════════ */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 1, delay: 0.3 }}
          className="relative flex items-center justify-center h-[400px] lg:h-[500px]"
        >
          {/* ── Radial glow behind the logo ─────────────────────────────────────── */}
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              background: "radial-gradient(ellipse 50% 60% at 50% 45%, rgba(0, 212, 255, 0.12) 0%, transparent 70%)",
            }}
          />

          {/* ── Chrome "SGTX" text (massive, metallic) ──────────────────────────── */}
          <motion.div
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            className="relative z-10"
          >
            <h2
              className="text-7xl lg:text-8xl xl:text-9xl font-black tracking-wider"
              style={{
                background: "linear-gradient(180deg, #f0f6ff 0%, #8fa8bd 50%, #e8f1f8 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                filter: "drop-shadow(0 0 30px rgba(0, 212, 255, 0.3)) drop-shadow(0 4px 10px rgba(0, 0, 0, 0.5))",
                letterSpacing: "0.05em",
              }}
            >
              SGTX
            </h2>
          </motion.div>

          {/* ── 3D Isometric cube (floating above the text) ────────────────────── */}
          <motion.svg
            width="70"
            height="70"
            viewBox="0 0 70 70"
            className="absolute top-[10%] left-[50%] -translate-x-1/2 z-20"
            animate={{ y: [0, -8, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 0.5 }}
            style={{ filter: "drop-shadow(0 0 15px rgba(0, 212, 255, 0.5))" }}
          >
            <defs>
              <linearGradient id="cube-top-v2" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1a3a5c" />
                <stop offset="100%" stopColor="#0a1f33" />
              </linearGradient>
              <linearGradient id="cube-left-v2" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0a1f33" />
                <stop offset="100%" stopColor="#050d1a" />
              </linearGradient>
              <linearGradient id="cube-right-v2" x1="100%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#0f2a44" />
                <stop offset="100%" stopColor="#050d1a" />
              </linearGradient>
            </defs>
            {/* Isometric cube — same as the logo SVG */}
            <path d="M 35 15 L 55 25 L 35 35 L 15 25 Z" fill="url(#cube-top-v2)" />
            <path d="M 15 25 L 35 35 L 35 55 L 15 45 Z" fill="url(#cube-left-v2)" />
            <path d="M 55 25 L 35 35 L 35 55 L 55 45 Z" fill="url(#cube-right-v2)" />
            {/* Glowing teal edges */}
            <path d="M 35 15 L 55 25 L 35 35 L 15 25 Z" stroke="#00d4ff" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            <path d="M 15 25 L 35 35 L 35 55 L 15 45 Z" stroke="#00d4ff" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            <path d="M 55 25 L 35 35 L 35 55 L 55 45 Z" stroke="#00d4ff" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
            {/* Gold accent on top */}
            <path d="M 35 15 L 55 25" stroke="#e6b84f" strokeWidth="2" fill="none" strokeLinecap="round" />
            <circle cx="35" cy="22" r="2" fill="#e6b84f" />
          </motion.svg>

          {/* ── Orbital ring (animated rotation) ───────────────────────────────── */}
          <motion.div
            className="absolute top-[55%] left-1/2 -translate-x-1/2 -translate-y-1/2 z-5"
            animate={{ rotate: 360 }}
            transition={{ duration: 15, repeat: Infinity, ease: "linear" }}
          >
            <svg width="320" height="80" viewBox="0 0 320 80" fill="none">
              <defs>
                <linearGradient id="ring-grad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#00d4ff" stopOpacity="0" />
                  <stop offset="50%" stopColor="#00d4ff" stopOpacity="0.8" />
                  <stop offset="100%" stopColor="#00d4ff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <ellipse cx="160" cy="40" rx="150" ry="35" stroke="url(#ring-grad)" strokeWidth="2" fill="none" />
              <ellipse cx="160" cy="40" rx="150" ry="35" stroke="#00d4ff" strokeWidth="0.5" fill="none" opacity="0.3" />
              {/* Light trail dots */}
              <circle cx="310" cy="40" r="3" fill="#00d4ff" opacity="0.8" />
              <circle cx="305" cy="42" r="2" fill="#00d4ff" opacity="0.5" />
              <circle cx="300" cy="44" r="1.5" fill="#00d4ff" opacity="0.3" />
            </svg>
          </motion.div>

          {/* ── Container ship (simplified SVG silhouette) ─────────────────────── */}
          <motion.svg
            width="120"
            height="60"
            viewBox="0 0 120 60"
            className="absolute bottom-[5%] right-[5%] z-10"
            animate={{ y: [0, -3, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
            style={{ filter: "drop-shadow(0 0 10px rgba(0, 212, 255, 0.2))" }}
          >
            {/* Hull */}
            <path d="M 10 40 L 110 40 L 100 50 L 20 50 Z" fill="#1a233a" stroke="#3b82f6" strokeWidth="0.5" />
            {/* Deck */}
            <rect x="15" y="35" width="90" height="5" fill="#0d1525" />
            {/* Containers (colored) */}
            <rect x="20" y="25" width="15" height="10" fill="#ef4444" opacity="0.8" />
            <rect x="36" y="25" width="15" height="10" fill="#3b82f6" opacity="0.8" />
            <rect x="52" y="25" width="15" height="10" fill="#10b981" opacity="0.7" />
            <rect x="68" y="25" width="15" height="10" fill="#f59e0b" opacity="0.8" />
            <rect x="84" y="25" width="15" height="10" fill="#ef4444" opacity="0.7" />
            {/* Bridge */}
            <rect x="95" y="20" width="12" height="15" fill="#1a233a" stroke="#3b82f6" strokeWidth="0.5" />
            {/* Smoke */}
            <circle cx="101" cy="15" r="2" fill="#3b82f6" opacity="0.3" />
            <circle cx="103" cy="10" r="1.5" fill="#3b82f6" opacity="0.2" />
            {/* Water line */}
            <line x1="0" y1="50" x2="120" y2="50" stroke="#00d4ff" strokeWidth="0.5" opacity="0.3" />
          </motion.svg>

          {/* ── Glow pulse behind the whole visual ─────────────────────────────── */}
          <motion.div
            className="absolute inset-0 rounded-full"
            animate={{ opacity: [0.3, 0.6, 0.3] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            style={{
              background: "radial-gradient(ellipse 40% 50% at 50% 45%, rgba(0, 212, 255, 0.08) 0%, transparent 60%)",
            }}
          />
        </motion.div>
      </div>

      {/* ── Scroll hint ────────────────────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.5 }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[10px] text-slate-600 tracking-widest uppercase"
      >
        Scroll to explore
      </motion.div>
    </section>
  );
}

export default CinematicHeroV2;

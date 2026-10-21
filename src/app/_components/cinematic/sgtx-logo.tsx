"use client";

import { motion } from "framer-motion";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX LOGO — Rebuilt pixel by pixel in SVG matching the uploaded design
// ═══════════════════════════════════════════════════════════════════════════════
// EXACT geometry + colors from VLM analysis of the uploaded design:
//
// GEOMETRY: 3 rhombic sectors meeting at center (isometric hexagonal prism)
//   • Top face: rhombus pointing up (LIGHTEST — specular highlight)
//   • Left face: rhombus pointing down-left (MID-TONE)
//   • Right face: rhombus pointing down-right (DARKEST)
//   • Inner "Y" junction lines (bevel edges between the 3 faces)
//   • Solid center (not hollow)
//
// COLORS (exact hex from VLM):
//   • Top face: #4FC3F7 (icy cyan-blue, lightest)
//   • Left face: #0288D1 (strong primary blue, mid-tone)
//   • Right face: #01579B (deep navy/royal blue, darkest)
//   • Edge glow: #00E5FF (bright cyan/electric blue)
//   • Specular: white→transparent at ~135° angle
//
// EFFECTS:
//   • Glowing outer perimeter (#00E5FF, 2-3px stroke, Gaussian blur)
//   • Glowing inner "Y" junction lines (#00E5FF, thinner)
//   • Specular highlight on upper-left of top face (white overlay, opacity 0.4-0.8)
//   • Drop-shadow glow (cyan halo)
// ═══════════════════════════════════════════════════════════════════════════════

interface SGTXLogoProps {
  size?: number;
  showText?: boolean;
  textClassName?: string;
  animate?: boolean;
  className?: string;
}

export function SGTXLogo({
  size = 40,
  showText = true,
  textClassName = "",
  animate = true,
  className = "",
}: SGTXLogoProps) {
  const s = size;
  const cx = s * 0.5;
  const cy = s * 0.42;
  const r = s * 0.38; // hexagon radius
  const w = r * 0.866; // cos(30°)
  const depth = r * 0.35; // 3D extrusion depth

  // 6 vertices of the hexagon (pointy-top)
  const V = [
    { x: cx, y: cy - r },           // 0: top
    { x: cx + w, y: cy - r * 0.5 }, // 1: top-right
    { x: cx + w, y: cy + r * 0.5 }, // 2: bottom-right
    { x: cx, y: cy + r },           // 3: bottom
    { x: cx - w, y: cy + r * 0.5 }, // 4: bottom-left
    { x: cx - w, y: cy - r * 0.5 }, // 5: top-left
  ];

  // Bottom vertices (3D extrusion — shifted down)
  const B = V.map(v => ({ x: v.x, y: v.y + depth }));

  // Center point (where 3 faces meet)
  const center = { x: cx, y: cy };

  // ── 3 rhombic faces (top, left, right) ──────────────────────────────────
  // Top face: V[5] → V[0] → V[1] → center (brightest, light from above)
  const faceTop = `M ${center.x} ${center.y} L ${V[5].x} ${V[5].y} L ${V[0].x} ${V[0].y} L ${V[1].x} ${V[1].y} Z`;
  // Left face: V[3] → V[4] → V[5] → center (mid-tone)
  const faceLeft = `M ${center.x} ${center.y} L ${V[3].x} ${V[3].y} L ${V[4].x} ${V[4].y} L ${V[5].x} ${V[5].y} Z`;
  // Right face: V[1] → V[2] → V[3] → center (darkest)
  const faceRight = `M ${center.x} ${center.y} L ${V[1].x} ${V[1].y} L ${V[2].x} ${V[2].y} L ${V[3].x} ${V[3].y} Z`;

  // 3D side faces (visible from isometric angle — the extrusion below)
  const sideR = `M ${V[1].x} ${V[1].y} L ${V[2].x} ${V[2].y} L ${B[2].x} ${B[2].y} L ${B[1].x} ${B[1].y} Z`;
  const sideBR = `M ${V[2].x} ${V[2].y} L ${V[3].x} ${V[3].y} L ${B[3].x} ${B[3].y} L ${B[2].x} ${B[2].y} Z`;
  const sideBL = `M ${V[3].x} ${V[3].y} L ${V[4].x} ${V[4].y} L ${B[4].x} ${B[4].y} L ${B[3].x} ${B[3].y} Z`;

  // Hexagon outline
  const hexOutline = `M ${V[0].x} ${V[0].y} L ${V[1].x} ${V[1].y} L ${V[2].x} ${V[2].y} L ${V[3].x} ${V[3].y} L ${V[4].x} ${V[4].y} L ${V[5].x} ${V[5].y} Z`;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <motion.svg
        width={s}
        height={s * 1.2}
        viewBox={`0 0 ${s} ${s * 1.2}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        animate={animate ? { y: [0, -2, 0] } : undefined}
        transition={animate ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : undefined}
        style={{ filter: "drop-shadow(0 0 6px rgba(0,229,255,0.4))" }}
      >
        <defs>
          {/* Top face gradient — lightest icy cyan-blue */}
          <linearGradient id="logo-top" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#80DEEA" />
            <stop offset="30%" stopColor="#4FC3F7" />
            <stop offset="70%" stopColor="#29B6F6" />
            <stop offset="100%" stopColor="#0288D1" />
          </linearGradient>
          {/* Left face gradient — mid-tone primary blue */}
          <linearGradient id="logo-left" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#039BE5" />
            <stop offset="50%" stopColor="#0288D1" />
            <stop offset="100%" stopColor="#01579B" />
          </linearGradient>
          {/* Right face gradient — darkest deep navy */}
          <linearGradient id="logo-right" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0277BD" />
            <stop offset="50%" stopColor="#01579B" />
            <stop offset="100%" stopColor="#0D47A1" />
          </linearGradient>
          {/* 3D side faces — even darker */}
          <linearGradient id="logo-side-1" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#01579B" />
            <stop offset="100%" stopColor="#0D47A1" />
          </linearGradient>
          <linearGradient id="logo-side-2" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0D47A1" />
            <stop offset="100%" stopColor="#082C5A" />
          </linearGradient>
          <linearGradient id="logo-side-3" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#082C5A" />
            <stop offset="100%" stopColor="#051930" />
          </linearGradient>
          {/* Specular highlight — white→transparent at ~135° */}
          <linearGradient id="logo-spec" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.7)" />
            <stop offset="25%" stopColor="rgba(255,255,255,0.2)" />
            <stop offset="50%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          {/* Edge glow filter */}
          <filter id="logo-edge-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="0.6" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          {/* Strong outer glow */}
          <filter id="logo-outer-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* ── 3D side faces (behind, darkest) ──────────────────────────────── */}
        <path d={sideR} fill="url(#logo-side-1)" />
        <path d={sideBR} fill="url(#logo-side-2)" />
        <path d={sideBL} fill="url(#logo-side-3)" />

        {/* ── 3 rhombic faces (top, left, right) ────────────────────────────── */}
        {/* Right face — DARKEST (#01579B → #0D47A1) */}
        <path d={faceRight} fill="url(#logo-right)" />
        {/* Left face — MID-TONE (#039BE5 → #01579B) */}
        <path d={faceLeft} fill="url(#logo-left)" />
        {/* Top face — LIGHTEST (#80DEEA → #0288D1) */}
        <path d={faceTop} fill="url(#logo-top)" />
        {/* Specular highlight on top face (upper-left, white→transparent, 135°) */}
        <path d={faceTop} fill="url(#logo-spec)" />

        {/* ── Glowing edges (#00E5FF) ──────────────────────────────────────── */}
        <g filter="url(#logo-edge-glow)">
          {/* Outer hexagon perimeter */}
          <path d={hexOutline} stroke="#00E5FF" strokeWidth="1.2" fill="none" strokeLinejoin="round" />
          {/* Inner "Y" junction lines (bevel between 3 faces) */}
          <line x1={center.x} y1={center.y} x2={V[1].x} y2={V[1].y} stroke="#00E5FF" strokeWidth="0.6" opacity="0.6" />
          <line x1={center.x} y1={center.y} x2={V[3].x} y2={V[3].y} stroke="#00E5FF" strokeWidth="0.6" opacity="0.6" />
          <line x1={center.x} y1={center.y} x2={V[5].x} y2={V[5].y} stroke="#00E5FF" strokeWidth="0.6" opacity="0.6" />
          {/* 3D bottom edges */}
          <line x1={B[1].x} y1={B[1].y} x2={B[2].x} y2={B[2].y} stroke="#0288D1" strokeWidth="0.6" opacity="0.5" />
          <line x1={B[2].x} y1={B[2].y} x2={B[3].x} y2={B[3].y} stroke="#0288D1" strokeWidth="0.6" opacity="0.5" />
          <line x1={B[3].x} y1={B[3].y} x2={B[4].x} y2={B[4].y} stroke="#0288D1" strokeWidth="0.6" opacity="0.5" />
          {/* 3D vertical edges */}
          <line x1={V[1].x} y1={V[1].y} x2={B[1].x} y2={B[1].y} stroke="#01579B" strokeWidth="0.5" opacity="0.4" />
          <line x1={V[2].x} y1={V[2].y} x2={B[2].x} y2={B[2].y} stroke="#01579B" strokeWidth="0.5" opacity="0.4" />
          <line x1={V[3].x} y1={V[3].y} x2={B[3].x} y2={B[3].y} stroke="#01579B" strokeWidth="0.5" opacity="0.4" />
          <line x1={V[4].x} y1={V[4].y} x2={B[4].x} y2={B[4].y} stroke="#01579B" strokeWidth="0.5" opacity="0.4" />
        </g>

        {/* ── Center vertex highlight (small bright dot) ────────────────────── */}
        <circle cx={center.x} cy={center.y} r={s * 0.025} fill="#00E5FF" opacity="0.8" />
        <circle cx={center.x} cy={center.y} r={s * 0.012} fill="#ffffff" opacity="0.9" />
      </motion.svg>

      {showText && (
        <span className={`font-bold tracking-wider ${textClassName}`} style={{
          fontSize: size * 0.42,
          color: "#e8f1f8",
          textShadow: "0 0 8px rgba(0,229,255,0.3)",
        }}>
          SGTX
        </span>
      )}
    </div>
  );
}

export default SGTXLogo;

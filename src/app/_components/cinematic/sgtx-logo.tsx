"use client";

import { motion } from "framer-motion";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX LOGO — Isometric 3D Cube with Glowing Teal/Gold Edges
// ═══════════════════════════════════════════════════════════════════════════════
// Design: A stylized isometric 3D cube (representing a shipping container block
// / digital asset) with metallic silver faces and bright teal (#1fc9b0) glowing
// edges. A gold (#e6b84f) accent line runs along the top edge. The "SGTX" wordmark
// sits beside the cube in a bold geometric sans-serif.
//
// The cube is drawn as an SVG isometric projection:
//   • Top face: parallelogram (lightest, silver gradient)
//   • Left face: parallelogram (medium, silver gradient)
//   • Right face: parallelogram (darkest, silver gradient)
//   • Edges: teal strokes with a subtle drop-shadow glow
//   • Gold accent: a thin line on the top-right edge
//
// The cube has a subtle float animation (gentle up/down, 4s loop) to suggest
// "digital infrastructure in motion".
//
// Props:
//   size: number (default 40) — the cube's edge length in px
//   showText: boolean (default true) — show "SGTX" wordmark beside the cube
//   textClassName: string — CSS classes for the text
//   animate: boolean (default true) — enable the float animation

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
  // Isometric projection — cube drawn as 3 parallelograms
  // The cube is centered on (size/2, size/2) with edge length = size
  const s = size;
  const cx = s / 2;
  const cy = s / 2;
  const h = s * 0.28; // half-height of the top face (isometric skew)

  // Vertices of the isometric cube
  const topFace = `M ${cx} ${cy - h} L ${cx + s * 0.4} ${cy - h * 0.5} L ${cx} ${cy + h * 0.5} L ${cx - s * 0.4} ${cy - h * 0.5} Z`;
  const leftFace = `M ${cx - s * 0.4} ${cy - h * 0.5} L ${cx} ${cy + h * 0.5} L ${cx} ${cy + s * 0.35} L ${cx - s * 0.4} ${cy + s * 0.15} Z`;
  const rightFace = `M ${cx + s * 0.4} ${cy - h * 0.5} L ${cx} ${cy + h * 0.5} L ${cx} ${cy + s * 0.35} L ${cx + s * 0.4} ${cy + s * 0.15} Z`;

  // Edge lines (for the glowing outline)
  const topEdge = `M ${cx} ${cy - h} L ${cx + s * 0.4} ${cy - h * 0.5} L ${cx} ${cy + h * 0.5} L ${cx - s * 0.4} ${cy - h * 0.5} Z`;
  const verticalEdges = `M ${cx} ${cy + h * 0.5} L ${cx} ${cy + s * 0.35} M ${cx - s * 0.4} ${cy - h * 0.5} L ${cx - s * 0.4} ${cy + s * 0.15} M ${cx + s * 0.4} ${cy - h * 0.5} L ${cx + s * 0.4} ${cy + s * 0.15}`;
  const bottomEdge = `M ${cx - s * 0.4} ${cy + s * 0.15} L ${cx} ${cy + s * 0.35} L ${cx + s * 0.4} ${cy + s * 0.15}`;

  // Gold accent on the top-right edge
  const goldAccent = `M ${cx} ${cy - h} L ${cx + s * 0.4} ${cy - h * 0.5}`;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <motion.svg
        width={s}
        height={s * 1.3}
        viewBox={`0 0 ${s} ${s * 1.3}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        animate={animate ? { y: [0, -3, 0] } : undefined}
        transition={animate ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : undefined}
        style={{ filter: "drop-shadow(0 0 6px rgba(31,201,176,0.4))" }}
      >
        <defs>
          <linearGradient id="sgtx-top" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#d8e0e8" />
            <stop offset="40%" stopColor="#8a98a8" />
            <stop offset="70%" stopColor="#5a6878" />
            <stop offset="100%" stopColor="#3a4858" />
          </linearGradient>
          <linearGradient id="sgtx-left" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#6a7888" />
            <stop offset="50%" stopColor="#3a4858" />
            <stop offset="100%" stopColor="#1a2838" />
          </linearGradient>
          <linearGradient id="sgtx-right" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#8a98a8" />
            <stop offset="50%" stopColor="#4a5868" />
            <stop offset="100%" stopColor="#2a3848" />
          </linearGradient>
          <filter id="sgtx-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="1.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Top face (lightest) */}
        <path d={topFace} fill="url(#sgtx-top)" />
        {/* Left face (medium) */}
        <path d={leftFace} fill="url(#sgtx-left)" />
        {/* Right face (darkest) */}
        <path d={rightFace} fill="url(#sgtx-right)" />

        {/* Glowing teal edges */}
        <g filter="url(#sgtx-glow)">
          <path d={topEdge} stroke="#1fc9b0" strokeWidth="1.5" strokeLinejoin="round" fill="none" />
          <path d={verticalEdges} stroke="#1fc9b0" strokeWidth="1.5" strokeLinejoin="round" fill="none" />
          <path d={bottomEdge} stroke="#1fc9b0" strokeWidth="1.5" strokeLinejoin="round" fill="none" />
        </g>

        {/* Gold accent on top-right edge */}
        <path d={goldAccent} stroke="#e6b84f" strokeWidth="2" strokeLinecap="round" fill="none" />

        {/* Inner detail — a small dot in the center of the top face (like a "seal") */}
        <circle cx={cx} cy={cy - h * 0.15} r={s * 0.04} fill="#e6b84f" opacity="0.8" />
      </motion.svg>

      {showText && (
        <span className={`font-bold tracking-wider text-[#e8f1f8] ${textClassName}`} style={{ fontSize: size * 0.45 }}>
          SGTX
        </span>
      )}
    </div>
  );
}

export default SGTXLogo;

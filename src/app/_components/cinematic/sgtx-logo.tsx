"use client";

import { motion } from "framer-motion";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX LOGO — 3D Isometric "S" Shape (interlocking folded ribbons)
// ═══════════════════════════════════════════════════════════════════════════════
// Rebuilt pixel by pixel from VLM analysis of the uploaded design:
//
// SHAPE: A 3D isometric "S" shape — two interlocking folded ribbons/chevrons
//   forming a continuous loop. 8 vertices, 3 visible faces.
//
// THE 8 VERTICES (in a normalized 200×200 viewBox):
//   1. (40, 30)   — Top-Left Tip
//   2. (110, 60)  — Top-Right Inner Corner
//   3. (170, 20)  — Top-Right Outer Tip
//   4. (120, 100) — Middle-Right Inner Corner
//   5. (180, 140) — Bottom-Right Tip
//   6. (90, 110)  — Bottom-Left Inner Corner
//   7. (30, 150)  — Bottom-Left Outer Tip
//   8. (100, 80)  — Middle-Left Inner Corner
//
// 3 VISIBLE FACES:
//   Face 1 (Top/Bright): 1→2→4→8 — lightest, light from top-left
//   Face 2 (Right/Front): 2→3→5→4 — darkest, in shadow
//   Face 3 (Bottom Loop): 8→4→5→6→7 — mid-tone
//
// COLORS:
//   Left/inner: electric cyan/blue (#80DEEA → #4FC3F7 → #0288D1)
//   Right/outer: polished chrome/silver (#E8E8E8 → #FFFFFF)
//   Edge glow: #00E5FF
//   Material: polished metal, anodized aluminum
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
  // Scale factor from the 200×200 reference to the requested size
  const scale = size / 200;

  // 8 vertices (normalized, will be scaled)
  const V = [
    { x: 40, y: 30 },   // 1: Top-Left Tip
    { x: 110, y: 60 },  // 2: Top-Right Inner
    { x: 170, y: 20 },  // 3: Top-Right Outer Tip
    { x: 120, y: 100 },  // 4: Mid-Right Inner
    { x: 180, y: 140 },  // 5: Bottom-Right Tip
    { x: 90, y: 110 },   // 6: Bottom-Left Inner
    { x: 30, y: 150 },   // 7: Bottom-Left Outer Tip
    { x: 100, y: 80 },   // 8: Mid-Left Inner
  ];

  // 3D depth offset (extrusion direction — down-right)
  const dx = 12;
  const dy = 8;

  // Bottom vertices (extruded)
  const B = V.map(v => ({ x: v.x + dx, y: v.y + dy }));

  // 3 face paths
  const face1 = `M ${V[0].x} ${V[0].y} L ${V[1].x} ${V[1].y} L ${V[3].x} ${V[3].y} L ${V[7].x} ${V[7].y} Z`;
  const face2 = `M ${V[1].x} ${V[1].y} L ${V[2].x} ${V[2].y} L ${V[4].x} ${V[4].y} L ${V[3].x} ${V[3].y} Z`;
  const face3 = `M ${V[7].x} ${V[7].y} L ${V[3].x} ${V[3].y} L ${V[4].x} ${V[4].y} L ${V[5].x} ${V[5].y} L ${V[6].x} ${V[6].y} Z`;

  // Outer outline (all 8 vertices in order)
  const outline = `M ${V[0].x} ${V[0].y} L ${V[1].x} ${V[1].y} L ${V[2].x} ${V[2].y} L ${V[4].x} ${V[4].y} L ${V[5].x} ${V[5].y} L ${V[6].x} ${V[6].y} Z`;

  // 3D side faces (extrusion visible from bottom-right)
  const side1 = `M ${V[2].x} ${V[2].y} L ${B[2].x} ${B[2].y} L ${B[4].x} ${B[4].y} L ${V[4].x} ${V[4].y} Z`;
  const side2 = `M ${V[4].x} ${V[4].y} L ${B[4].x} ${B[4].y} L ${B[5].x} ${B[5].y} L ${V[5].x} ${V[5].y} Z`;
  const side3 = `M ${V[5].x} ${V[5].y} L ${B[5].x} ${B[5].y} L ${B[6].x} ${B[6].y} L ${V[6].x} ${V[6].y} Z`;
  const side4 = `M ${V[6].x} ${V[6].y} L ${B[6].x} ${B[6].y} L ${B[0].x} ${B[0].y} L ${V[0].x} ${V[0].y} Z`;

  const vbSize = 200;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <motion.svg
        width={size}
        height={size * 0.9}
        viewBox={`0 0 ${vbSize} ${vbSize * 0.9}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        animate={animate ? { y: [0, -2, 0] } : undefined}
        transition={animate ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : undefined}
        style={{ filter: "drop-shadow(0 0 6px rgba(0,229,255,0.4))" }}
      >
        <defs>
          {/* Face 1 — Top/Bright (light blue, lightest) */}
          <linearGradient id="s-face1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#E8F8FF" />
            <stop offset="30%" stopColor="#80DEEA" />
            <stop offset="60%" stopColor="#4FC3F7" />
            <stop offset="100%" stopColor="#0288D1" />
          </linearGradient>
          {/* Face 2 — Right/Front (dark blue, in shadow) */}
          <linearGradient id="s-face2" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#0277BD" />
            <stop offset="50%" stopColor="#01579B" />
            <stop offset="100%" stopColor="#0D47A1" />
          </linearGradient>
          {/* Face 3 — Bottom Loop (medium blue) */}
          <linearGradient id="s-face3" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#29B6F6" />
            <stop offset="40%" stopColor="#039BE5" />
            <stop offset="100%" stopColor="#0277BD" />
          </linearGradient>
          {/* Chrome/silver for right outer edges */}
          <linearGradient id="s-chrome" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="50%" stopColor="#E8E8E8" />
            <stop offset="100%" stopColor="#B0B0B0" />
          </linearGradient>
          {/* Side faces — dark */}
          <linearGradient id="s-side" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#01579B" />
            <stop offset="100%" stopColor="#082C5A" />
          </linearGradient>
          {/* Specular highlight */}
          <linearGradient id="s-spec" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.7)" />
            <stop offset="30%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          {/* Edge glow filter */}
          <filter id="s-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="0.8" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* ── 3D side faces (darkest, behind) ─────────────────────────────── */}
        <path d={side1} fill="url(#s-side)" />
        <path d={side2} fill="url(#s-side)" opacity="0.8" />
        <path d={side3} fill="url(#s-side)" opacity="0.6" />
        <path d={side4} fill="url(#s-side)" opacity="0.7" />

        {/* ── 3 visible faces ────────────────────────────────────────────────── */}
        {/* Face 3 — Bottom Loop (medium blue) */}
        <path d={face3} fill="url(#s-face3)" />
        {/* Face 2 — Right/Front (dark blue, shadow) */}
        <path d={face2} fill="url(#s-face2)" />
        {/* Face 1 — Top/Bright (light blue, lightest) */}
        <path d={face1} fill="url(#s-face1)" />
        {/* Specular highlight on Face 1 */}
        <path d={face1} fill="url(#s-spec)" />

        {/* ── Glowing edges (#00E5FF) ────────────────────────────────────────── */}
        <g filter="url(#s-glow)">
          {/* Face 1 edges */}
          <path d={face1} stroke="#00E5FF" strokeWidth="1" fill="none" strokeLinejoin="round" opacity="0.7" />
          {/* Face 2 edges */}
          <path d={face2} stroke="#00B8E0" strokeWidth="0.8" fill="none" strokeLinejoin="round" opacity="0.5" />
          {/* Face 3 edges */}
          <path d={face3} stroke="#00B8E0" strokeWidth="0.8" fill="none" strokeLinejoin="round" opacity="0.5" />
          {/* Outer outline */}
          <path d={outline} stroke="#00E5FF" strokeWidth="1.2" fill="none" strokeLinejoin="round" opacity="0.8" />
          {/* Inner fold lines (where faces meet) */}
          <line x1={V[1].x} y1={V[1].y} x2={V[3].x} y2={V[3].y} stroke="#00E5FF" strokeWidth="0.6" opacity="0.4" />
          <line x1={V[3].x} y1={V[3].y} x2={V[7].x} y2={V[7].y} stroke="#00E5FF" strokeWidth="0.6" opacity="0.4" />
        </g>

        {/* ── Center highlight ──────────────────────────────────────────────── */}
        <circle cx="100" cy="70" r="3" fill="#00E5FF" opacity="0.6" />
        <circle cx="100" cy="70" r="1.5" fill="#FFFFFF" opacity="0.8" />
      </motion.svg>

      {showText && (
        <span className={`font-bold tracking-wider ${textClassName}`} style={{
          fontSize: size * 0.42,
          background: "linear-gradient(175deg, #ffffff 0%, #d8e0e8 20%, #a0b0c0 40%, #c8d4e0 55%, #708898 70%, #b0c0d0 85%, #ffffff 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          filter: "drop-shadow(0 0 6px rgba(0,229,255,0.2))",
        }}>
          SGTX
        </span>
      )}
    </div>
  );
}

export default SGTXLogo;

"use client";

import { motion } from "framer-motion";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX LOGO — Two Interlocking Hexagonal Rings (figure-8 / infinity symbol)
// ═══════════════════════════════════════════════════════════════════════════════
// From VLM analysis of uploaded Gemini_Generated_Image_eg2fnzeg2fnzeg2f.jpg:
//
// SHAPE: Two interlocking C-shaped hexagonal rings forming a figure-8/infinity:
//   • Shape A (left): thick hexagonal ring, BLUE (#00A8E8 → #01579B), open on right
//   • Shape B (right): thick hexagonal ring, SILVER/CHROME (#E8E8E8 → #FFFFFF), open on left
//   • They interlock: each passes over and under the other (3D chain-link)
//
// MATERIAL: Polished metal, anodized aluminum, chrome-plated steel
// EDGES: #00E5FF glow with Gaussian blur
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
  const vb = 200; // viewBox size

  // Helper: generate hexagon points (pointy-top, centered at cx,cy, radius r)
  function hexPoints(cx: number, cy: number, r: number): string {
    const w = r * 0.866;
    return [
      `${cx},${cy - r}`,
      `${cx + w},${cy - r * 0.5}`,
      `${cx + w},${cy + r * 0.5}`,
      `${cx},${cy + r}`,
      `${cx - w},${cy + r * 0.5}`,
      `${cx - w},${cy - r * 0.5}`,
    ].join(" ");
  }

  // Ring A (BLUE) — left ring, centered at (70, 100), outer radius 50, inner radius 30
  const ringA_outer = hexPoints(70, 100, 50);
  const ringA_inner = hexPoints(70, 100, 28);

  // Ring B (SILVER) — right ring, centered at (130, 100), outer radius 50, inner radius 30
  const ringB_outer = hexPoints(130, 100, 50);
  const ringB_inner = hexPoints(130, 100, 28);

  // 3D depth offset
  const dx = 4, dy = 3;

  // Bottom (extruded) hexagons
  const ringA_outerB = hexPoints(70 + dx, 100 + dy, 50);
  const ringA_innerB = hexPoints(70 + dx, 100 + dy, 28);
  const ringB_outerB = hexPoints(130 + dx, 100 + dy, 50);
  const ringB_innerB = hexPoints(130 + dx, 100 + dy, 28);

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <motion.svg
        width={size}
        height={size}
        viewBox={`0 0 ${vb} ${vb}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        animate={animate ? { y: [0, -2, 0] } : undefined}
        transition={animate ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : undefined}
        style={{ filter: "drop-shadow(0 0 6px rgba(0,229,255,0.4))" }}
      >
        <defs>
          {/* Blue ring gradient (left) */}
          <linearGradient id="ring-blue" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#80DEEA" />
            <stop offset="30%" stopColor="#4FC3F7" />
            <stop offset="60%" stopColor="#0288D1" />
            <stop offset="100%" stopColor="#01579B" />
          </linearGradient>
          {/* Silver/chrome ring gradient (right) */}
          <linearGradient id="ring-silver" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="30%" stopColor="#E8E8E8" />
            <stop offset="60%" stopColor="#B0B0B0" />
            <stop offset="100%" stopColor="#808080" />
          </linearGradient>
          {/* Specular highlight */}
          <linearGradient id="ring-spec" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.5)" />
            <stop offset="30%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          {/* Edge glow */}
          <filter id="ring-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="0.8" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* ── 3D extrusion side walls (behind, dark) ────────────────────── */}
        {/* Blue ring side */}
        <polygon points={ringA_outerB} fill="#01579B" opacity="0.5" />
        {/* Silver ring side */}
        <polygon points={ringB_outerB} fill="#404040" opacity="0.5" />

        {/* ── Ring A (BLUE, left) — hexagonal donut ────────────────────── */}
        <g fillRule="evenodd">
          <polygon points={ringA_outer} fill="url(#ring-blue)" />
          <polygon points={ringA_inner} fill="#050d1a" />
        </g>
        {/* Specular on blue ring */}
        <g fillRule="evenodd" opacity="0.6">
          <polygon points={ringA_outer} fill="url(#ring-spec)" />
        </g>

        {/* ── Ring B (SILVER, right) — hexagonal donut, interlocking ────── */}
        <g fillRule="evenodd">
          <polygon points={ringB_outer} fill="url(#ring-silver)" />
          <polygon points={ringB_inner} fill="#050d1a" />
        </g>
        {/* Specular on silver ring */}
        <g fillRule="evenodd" opacity="0.4">
          <polygon points={ringB_outer} fill="url(#ring-spec)" />
        </g>

        {/* ── Glowing edges ────────────────────────────────────────────────── */}
        <g filter="url(#ring-glow)">
          {/* Blue ring outline */}
          <polygon points={ringA_outer} stroke="#00E5FF" strokeWidth="1" fill="none" strokeLinejoin="round" opacity="0.7" />
          <polygon points={ringA_inner} stroke="#00E5FF" strokeWidth="0.6" fill="none" strokeLinejoin="round" opacity="0.4" />
          {/* Silver ring outline */}
          <polygon points={ringB_outer} stroke="#00E5FF" strokeWidth="1" fill="none" strokeLinejoin="round" opacity="0.5" />
          <polygon points={ringB_inner} stroke="#00E5FF" strokeWidth="0.6" fill="none" strokeLinejoin="round" opacity="0.3" />
        </g>

        {/* ── Center highlight (where the two rings interlock) ─────────────── */}
        <circle cx="100" cy="100" r="3" fill="#00E5FF" opacity="0.5" />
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

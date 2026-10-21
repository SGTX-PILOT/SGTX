"use client";

import { motion } from "framer-motion";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX LOGO — 3D Isometric Hexagon (cyan/blue metallic, NOT a cube)
// ═══════════════════════════════════════════════════════════════════════════════
// Based on VLM analysis of the uploaded design:
//   • Shape: 3D isometric HEXAGON (hexagonal prism viewed from angle)
//   • NOT a cube — has 6 sides, not 4
//   • Three rhombic faces converging at a central point
//   • "Folded" or "layered" design — resembles a stylized crystal structure
//   • Color: vibrant electric Cyan/Blue (#00D4FF) primary
//   • Deep Navy Blue + Silver/White highlights on edges
//   • Strong top-left light source → bright white specular highlights
//   • Bottom-right faces in shadow
//   • Glowing core — "glowing, futuristic appearance"
//
// SVG construction:
//   The hexagon is drawn as 3 visible rhombic faces (top, upper-left, upper-right)
//   meeting at the center vertex. Each face has a different shade of cyan/blue
//   to create the 3D depth effect. Edges glow with #00D4FF. A center dot
//   represents the "glowing core".
//
// Props:
//   size: number (default 40) — the hexagon's diameter in px
//   showText: boolean (default true) — show "SGTX" wordmark beside the hexagon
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
  const s = size;
  const cx = s / 2;
  const cy = s / 2;
  const r = s * 0.42; // hexagon radius
  const w = r * 0.866; // half-width (cos 30°)
  const depth = r * 0.35; // prism depth (how tall the 3D extrusion is)

  // ── Hexagon vertices (top face) ─────────────────────────────────────────
  // Pointy-top hexagon: 6 vertices
  const T = [
    { x: cx, y: cy - r },           // T0: top
    { x: cx + w, y: cy - r * 0.5 }, // T1: top-right
    { x: cx + w, y: cy + r * 0.5 }, // T2: bottom-right
    { x: cx, y: cy + r },           // T3: bottom
    { x: cx - w, y: cy + r * 0.5 }, // T4: bottom-left
    { x: cx - w, y: cy - r * 0.5 }, // T5: top-left
  ];

  // Bottom face = top face shifted down by `depth`
  const B = T.map(v => ({ x: v.x, y: v.y + depth }));

  // ── 3 visible side faces (rhombi) ───────────────────────────────────────
  // From isometric angle, we see: left face (T5→T4→B4→B5),
  // right face (T1→T2→B2→B1), and bottom face (T4→T3→B3→B4)
  // But for the "emblem" look, we use 3 internal sectors instead

  // Face paths (as SVG path strings)
  const topFacePath = `M ${T[0].x} ${T[0].y} L ${T[1].x} ${T[1].y} L ${T[2].x} ${T[2].y} L ${T[3].x} ${T[3].y} L ${T[4].x} ${T[4].y} L ${T[5].x} ${T[5].y} Z`;

  // 3 rhombic sectors (from center to 3 alternate vertex pairs)
  // Sector 1 (top-right): center → T0 → T1 → center
  // Sector 2 (right): center → T1 → T2 → center  (no, that's only 2 vertices)
  // Actually, for 3 rhombic faces converging at center:
  // Face A: center, T5, T0, T1 (upper-left to top-right) — brightest (top-lit)
  // Face B: center, T1, T2, T3 (right side) — medium (side-lit)
  // Face C: center, T3, T4, T5 (bottom-left) — darkest (shadow)

  const center = { x: cx, y: cy };

  const faceA = `M ${center.x} ${center.y} L ${T[5].x} ${T[5].y} L ${T[0].x} ${T[0].y} L ${T[1].x} ${T[1].y} Z`;
  const faceB = `M ${center.x} ${center.y} L ${T[1].x} ${T[1].y} L ${T[2].x} ${T[2].y} L ${T[3].x} ${T[3].y} Z`;
  const faceC = `M ${center.x} ${center.y} L ${T[3].x} ${T[3].y} L ${T[4].x} ${T[4].y} L ${T[5].x} ${T[5].y} Z`;

  // 3D extrusion side faces (visible from the isometric angle)
  // Right side: T1→T2→B2→B1
  const sideRight = `M ${T[1].x} ${T[1].y} L ${T[2].x} ${T[2].y} L ${B[2].x} ${B[2].y} L ${B[1].x} ${B[1].y} Z`;
  // Bottom-right: T2→T3→B3→B2
  const sideBottomRight = `M ${T[2].x} ${T[2].y} L ${T[3].x} ${T[3].y} L ${B[3].x} ${B[3].y} L ${B[2].x} ${B[2].y} Z`;
  // Bottom-left: T3→T4→B4→B3
  const sideBottomLeft = `M ${T[3].x} ${T[3].y} L ${T[4].x} ${T[4].y} L ${B[4].x} ${B[4].y} L ${B[3].x} ${B[3].y} Z`;

  // Hexagon outline
  const hexOutline = topFacePath;

  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <motion.svg
        width={s}
        height={s * 1.2}
        viewBox={`0 0 ${s} ${s * 1.2}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        animate={animate ? { y: [0, -3, 0] } : undefined}
        transition={animate ? { duration: 4, repeat: Infinity, ease: "easeInOut" } : undefined}
        style={{ filter: "drop-shadow(0 0 8px rgba(0,212,255,0.5))" }}
      >
        <defs>
          {/* Face A — brightest (top-lit, specular highlight) */}
          <linearGradient id="hex-face-a" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#a0e8ff" />
            <stop offset="40%" stopColor="#00d4ff" />
            <stop offset="100%" stopColor="#0099cc" />
          </linearGradient>
          {/* Face B — medium (side-lit) */}
          <linearGradient id="hex-face-b" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#00b8e0" />
            <stop offset="50%" stopColor="#007aa8" />
            <stop offset="100%" stopColor="#005577" />
          </linearGradient>
          {/* Face C — darkest (shadow) */}
          <linearGradient id="hex-face-c" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#006699" />
            <stop offset="50%" stopColor="#004466" />
            <stop offset="100%" stopColor="#002233" />
          </linearGradient>
          {/* Side faces — even darker (3D depth) */}
          <linearGradient id="hex-side-r" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#005577" />
            <stop offset="100%" stopColor="#002233" />
          </linearGradient>
          <linearGradient id="hex-side-br" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#004466" />
            <stop offset="100%" stopColor="#001122" />
          </linearGradient>
          <linearGradient id="hex-side-bl" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#003355" />
            <stop offset="100%" stopColor="#000911" />
          </linearGradient>
          {/* Specular highlight overlay */}
          <linearGradient id="hex-spec" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.6)" />
            <stop offset="30%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
          {/* Glow filter for edges */}
          <filter id="hex-edge-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="0.8" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          {/* Core glow filter */}
          <filter id="hex-core-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        {/* ── 3D extrusion side faces (drawn first, behind the top) ──────── */}
        <path d={sideRight} fill="url(#hex-side-r)" />
        <path d={sideBottomRight} fill="url(#hex-side-br)" />
        <path d={sideBottomLeft} fill="url(#hex-side-bl)" />

        {/* ── Top face — SINGLE hexagonal face (no internal divisions) ─────── */}
        {/* Fill the entire hexagon with a gradient (not 3 sectors) */}
        <path d={topFacePath} fill="url(#hex-face-a)" />
        {/* Specular highlight overlay */}
        <path d={topFacePath} fill="url(#hex-spec)" />
        {/* Subtle gradient for depth (darker on bottom-right) */}
        <path d={topFacePath} fill="url(#hex-face-c)" opacity="0.3" />

        {/* ── Hexagon outline (glowing cyan edges) ────────────────────────── */}
        <g filter="url(#hex-edge-glow)">
          <path d={hexOutline} stroke="#00d4ff" strokeWidth="1.5" fill="none" strokeLinejoin="round" />
          {/* Internal sector lines removed — hexagon is now a SINGLE face (6-sided, not 3 cubes) */}
          {/* Bottom edges (3D extrusion) */}
          <line x1={B[1].x} y1={B[1].y} x2={B[2].x} y2={B[2].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
          <line x1={B[2].x} y1={B[2].y} x2={B[3].x} y2={B[3].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
          <line x1={B[3].x} y1={B[3].y} x2={B[4].x} y2={B[4].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
          {/* Vertical edges */}
          <line x1={T[1].x} y1={T[1].y} x2={B[1].x} y2={B[1].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
          <line x1={T[2].x} y1={T[2].y} x2={B[2].x} y2={B[2].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
          <line x1={T[3].x} y1={T[3].y} x2={B[3].x} y2={B[3].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
          <line x1={T[4].x} y1={T[4].y} x2={B[4].x} y2={B[4].y} stroke="#0099cc" strokeWidth="0.8" opacity="0.4" />
        </g>

        {/* ── Glowing core (center dot) ────────────────────────────────────── */}
        <circle cx={center.x} cy={center.y} r={s * 0.05} fill="#00d4ff" filter="url(#hex-core-glow)" />
        <circle cx={center.x} cy={center.y} r={s * 0.03} fill="#ffffff" opacity="0.8" />
      </motion.svg>

      {showText && (
        <span className={`font-bold tracking-wider ${textClassName}`} style={{
          fontSize: size * 0.45,
          background: "linear-gradient(175deg, #ffffff 0%, #d0dce8 15%, #8fa0b8 40%, #b0c4d8 55%, #6a8098 70%, #c0d0e0 85%, #ffffff 100%)",
          WebkitBackgroundClip: "text",
          WebkitTextFillColor: "transparent",
          filter: "drop-shadow(0 0 8px rgba(0,212,255,0.3))",
        }}>
          SGTX
        </span>
      )}
    </div>
  );
}

export default SGTXLogo;

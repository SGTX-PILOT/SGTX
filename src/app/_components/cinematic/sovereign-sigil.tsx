"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — SOVEREIGN SIGIL (cinematic animated SVG, replaces static PNG)
// ═══════════════════════════════════════════════════════════════════════════════
//
// A 7-layer animated SVG sigil — the cinematic brand centrepiece for the hero.
// Replaces the static `sgtx-icon-dark.png` image with a fully-programmatic,
// infinitely-scalable, motion-rich sigil that feels alive.
//
// LAYERS (back → front):
//   1. Cosmic halo           — large radial gradient backdrop, slow hue shift
//   2. Outer orbital ring    — dashed circle with 8 Governor-gate node dots, +360°/60s
//   3. Counter-rotating hexagon — 6-sided sovereignty hex, gradient stroke, -360°/45s
//   4. Inner hexagram        — 2 overlapping triangles (Star of David pattern,
//                              representing BUY/SELL dual trader modes), +360°/30s
//   5. Central crystalline core — pulsing hexagonal gem with radial gradient
//                              fill, breathing scale 1→1.04→1 (2.5s)
//   6. 6 energy rays         — at 60° intervals from centre, opacity flicker
//   7. 12 orbiting particles — small dots at radius 150 at varied speeds,
//                              representing live trade ticker / USTN activity
//
// The sigil is fully responsive (viewBox 0 0 420 420, scales to container).
// All animations respect the global `prefers-reduced-motion` override in
// globals.css (animation-duration 0.01ms !important).
//
// Accent palette (matches the cinematic landing page — NO blue/indigo primary):
//   • Emerald #10b981 / #34d399 (canonical / operational / success)
//   • Cyan    #06b6d4 / #22d3ee (intelligence / data flow / execution)
//   • Violet  #8b5cf6 / #a78bfa (governance / multisig / constitutional)
//   • Amber   #fbbf24         (Governor gates G1-G7)
//   • Rose    #fb7185         (caution / exception / dispute)
//
// Backend reference: pure SVG + framer-motion, zero dependencies beyond the
// existing stack. Drop-in replacement for `<HeroBrandIcon />`.
// ═══════════════════════════════════════════════════════════════════════════════

import { motion } from "framer-motion";
import { useMemo } from "react";

interface SovereignSigilProps {
  /** Pixel size of the square sigil (defaults to 100% of parent). */
  size?: number | string;
  /** Optional className for the wrapping div. */
  className?: string;
  /** Show the central "SGTX" wordmark inside the core (default true). */
  showWordmark?: boolean;
}

/**
 * Helper: compute (x, y) coordinates on a circle of given radius at given angle.
 * Angle is in degrees, 0° = right (3 o'clock), increasing counter-clockwise.
 */
function polar(center: number, radius: number, angleDeg: number) {
  const rad = (angleDeg - 90) * (Math.PI / 180); // -90 so 0° is at top
  return {
    x: center + radius * Math.cos(rad),
    y: center + radius * Math.sin(rad),
  };
}

/** Helper: build an SVG hexagon path string (6 vertices) at given radius. */
function hexagonPath(center: number, radius: number, rotationDeg = 0): string {
  const pts = [0, 60, 120, 180, 240, 300].map((a) => {
    const p = polar(center, radius, a + rotationDeg);
    return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  });
  return `M ${pts.join(" L ")} Z`;
}

/** Helper: build an SVG triangle path (3 vertices) at given radius, rotated. */
function trianglePath(center: number, radius: number, rotationDeg = 0): string {
  const pts = [0, 120, 240].map((a) => {
    const p = polar(center, radius, a + rotationDeg);
    return `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
  });
  return `M ${pts.join(" L ")} Z`;
}

/** 8 Governor-gate labels for the orbital node dots. */
const GATE_LABELS = ["G1", "G2", "G3", "G4", "G5", "G6", "G7", "★"];

/** 12 orbiting particles — varied speeds, sizes, colors (representing live trades). */
const PARTICLES = Array.from({ length: 12 }, (_, i) => ({
  id: i,
  radius: 145 + (i % 3) * 8,
  size: 1.5 + (i % 4) * 0.5,
  color: ["#34d399", "#22d3ee", "#a78bfa", "#fbbf24"][i % 4],
  duration: 25 + i * 4,
  delay: -i * 2,
}));

export function SovereignSigil({
  size = "100%",
  className = "",
  showWordmark = true,
}: SovereignSigilProps) {
  // Pre-compute path strings (no mutation during render).
  const { outerHexPath, innerHexPath, upTrianglePath, downTrianglePath } =
    useMemo(
      () => ({
        outerHexPath: hexagonPath(210, 170, 0),
        innerHexPath: hexagonPath(210, 110, 30),
        upTrianglePath: trianglePath(210, 130, 0),
        downTrianglePath: trianglePath(210, 130, 180),
      }),
      []
    );

  // The 8 orbital node dot positions (radius 200).
  const orbitalNodes = useMemo(
    () =>
      GATE_LABELS.map((label, i) => {
        const angle = i * 45; // 8 nodes evenly spaced
        const p = polar(210, 200, angle);
        return { label, ...p, angle };
      }),
    []
  );

  return (
    <div
      className={`relative ${className}`}
      style={{
        width: size,
        height: size,
      }}
    >
      <motion.svg
        viewBox="0 0 420 420"
        xmlns="http://www.w3.org/2000/svg"
        className="absolute inset-0 w-full h-full"
        role="img"
        aria-label="SGTX sovereign sigil — animated crystalline brand centrepiece"
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
      >
        {/* ════════════════════════════════════════════════════════════════════════
            DEFS — gradients, filters, glows
            ════════════════════════════════════════════════════════════════════════ */}
        <defs>
          {/* Cosmic halo radial gradient — the ambient backdrop */}
          <radialGradient id="sgtx-cosmic" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#1e293b" stopOpacity="0.4" />
            <stop offset="35%" stopColor="#0f766e" stopOpacity="0.18" />
            <stop offset="70%" stopColor="#1e1b4b" stopOpacity="0.10" />
            <stop offset="100%" stopColor="#02040c" stopOpacity="0" />
          </radialGradient>

          {/* Sovereignty hexagon stroke — emerald → cyan → violet */}
          <linearGradient id="sgtx-hex-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#34d399" />
            <stop offset="50%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#a78bfa" />
          </linearGradient>

          {/* Inner hexagram stroke — cyan → violet */}
          <linearGradient id="sgtx-tri-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#06b6d4" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>

          {/* Crystalline core radial fill — bright centre, violet rim */}
          <radialGradient id="sgtx-core" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#f0fdfa" stopOpacity="1" />
            <stop offset="25%" stopColor="#a7f3d0" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#22d3ee" stopOpacity="0.85" />
            <stop offset="85%" stopColor="#8b5cf6" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#312e81" stopOpacity="0.3" />
          </radialGradient>

          {/* Inner bright core — white-hot */}
          <radialGradient id="sgtx-core-hot" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="60%" stopColor="#a5f3fc" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity="0" />
          </radialGradient>

          {/* Energy ray gradient — fades outward */}
          <linearGradient id="sgtx-ray" x1="50%" y1="0%" x2="50%" y2="100%">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
            <stop offset="50%" stopColor="#22d3ee" stopOpacity="0.8" />
            <stop offset="100%" stopColor="#a78bfa" stopOpacity="0" />
          </linearGradient>

          {/* Glow filter for the core */}
          <filter id="sgtx-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Stronger glow for the centre */}
          <filter id="sgtx-glow-strong" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="12" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 1 — Cosmic halo (radial gradient backdrop, slow hue shift)
            ════════════════════════════════════════════════════════════════════════ */}
        <motion.circle
          cx="210"
          cy="210"
          r="210"
          fill="url(#sgtx-cosmic)"
          animate={{
            opacity: [0.6, 0.85, 0.6],
          }}
          transition={{
            duration: 8,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 2 — Outer orbital ring (dashed circle + 8 Governor-gate nodes)
            ════════════════════════════════════════════════════════════════════════ */}
        <motion.g
          style={{ transformOrigin: "210px 210px" }}
          animate={{ rotate: 360 }}
          transition={{ duration: 60, repeat: Infinity, ease: "linear" }}
        >
          {/* The dashed orbital ring */}
          <circle
            cx="210"
            cy="210"
            r="200"
            fill="none"
            stroke="#22d3ee"
            strokeWidth="0.6"
            strokeDasharray="2 6"
            opacity="0.5"
          />
          {/* 8 Governor-gate node dots — varied accent colors */}
          {orbitalNodes.map((node, i) => {
            const color =
              i === 7
                ? "#fbbf24" // central authority ★ node
                : i % 2 === 0
                ? "#34d399" // even gates emerald
                : "#a78bfa"; // odd gates violet
            return (
              <g key={i}>
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="3.5"
                  fill={color}
                  opacity="0.9"
                  filter="url(#sgtx-glow)"
                />
                <text
                  x={node.x}
                  y={node.y - 8}
                  textAnchor="middle"
                  className="fill-slate-400"
                  style={{
                    fontSize: "8px",
                    fontFamily: "ui-monospace, monospace",
                    fontWeight: 600,
                  }}
                >
                  {node.label}
                </text>
              </g>
            );
          })}
        </motion.g>

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 3 — Counter-rotating sovereignty hexagon (outer)
            ════════════════════════════════════════════════════════════════════════ */}
        <motion.g
          style={{ transformOrigin: "210px 210px" }}
          animate={{ rotate: -360 }}
          transition={{ duration: 45, repeat: Infinity, ease: "linear" }}
        >
          <path
            d={outerHexPath}
            fill="none"
            stroke="url(#sgtx-hex-stroke)"
            strokeWidth="1.5"
            strokeLinejoin="round"
            opacity="0.75"
            filter="url(#sgtx-glow)"
          />
          {/* Vertex dots on the hexagon corners */}
          {[0, 60, 120, 180, 240, 300].map((a) => {
            const p = polar(210, 170, a);
            return (
              <circle
                key={a}
                cx={p.x}
                cy={p.y}
                r="2.5"
                fill="#34d399"
                opacity="0.8"
                filter="url(#sgtx-glow)"
              />
            );
          })}
        </motion.g>

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 4 — Inner hexagram (2 overlapping triangles, BUY/SELL duality)
            ════════════════════════════════════════════════════════════════════════ */}
        <motion.g
          style={{ transformOrigin: "210px 210px" }}
          animate={{ rotate: 360 }}
          transition={{ duration: 30, repeat: Infinity, ease: "linear" }}
        >
          {/* Upward triangle (BUY mode) */}
          <path
            d={upTrianglePath}
            fill="none"
            stroke="url(#sgtx-tri-stroke)"
            strokeWidth="1.2"
            strokeLinejoin="round"
            opacity="0.65"
          />
          {/* Downward triangle (SELL mode) — forms hexagram with the up triangle */}
          <path
            d={downTrianglePath}
            fill="none"
            stroke="url(#sgtx-tri-stroke)"
            strokeWidth="1.2"
            strokeLinejoin="round"
            opacity="0.65"
          />
        </motion.g>

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 5 — 6 energy rays (flicker outward from centre at 60° intervals)
            ════════════════════════════════════════════════════════════════════════ */}
        <motion.g
          style={{ transformOrigin: "210px 210px" }}
          animate={{ rotate: 360 }}
          transition={{ duration: 90, repeat: Infinity, ease: "linear" }}
        >
          {[0, 60, 120, 180, 240, 300].map((angle, i) => {
            const inner = polar(210, 50, angle);
            const outer = polar(210, 200, angle);
            return (
              <motion.line
                key={angle}
                x1={inner.x}
                y1={inner.y}
                x2={outer.x}
                y2={outer.y}
                stroke="url(#sgtx-ray)"
                strokeWidth="0.8"
                strokeLinecap="round"
                animate={{
                  opacity: [0.15, 0.7, 0.15],
                }}
                transition={{
                  duration: 2 + (i % 3) * 0.5,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: i * 0.3,
                }}
              />
            );
          })}
        </motion.g>

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 6 — Central crystalline core (pulsing hexagonal gem)
            ════════════════════════════════════════════════════════════════════════ */}
        <motion.g
          style={{ transformOrigin: "210px 210px" }}
          animate={{ scale: [1, 1.04, 1] }}
          transition={{
            duration: 2.5,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        >
          {/* Outer crystalline hexagon (radius 80) — gradient fill */}
          <path
            d={hexagonPath(210, 80, 0)}
            fill="url(#sgtx-core)"
            stroke="#22d3ee"
            strokeWidth="1"
            opacity="0.95"
            filter="url(#sgtx-glow-strong)"
          />
          {/* Mid hexagon (radius 50) — slightly brighter */}
          <path
            d={hexagonPath(210, 50, 30)}
            fill="url(#sgtx-core-hot)"
            opacity="0.7"
          />
          {/* Inner hot core (radius 22) — white-hot centre */}
          <motion.circle
            cx="210"
            cy="210"
            r="22"
            fill="url(#sgtx-core-hot)"
            animate={{
              r: [22, 26, 22],
              opacity: [0.9, 1, 0.9],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          />
        </motion.g>

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 7 — 12 orbiting particles (live trade ticker representation)
            ════════════════════════════════════════════════════════════════════════ */}
        {PARTICLES.map((p) => (
          <motion.circle
            key={p.id}
            r={p.size}
            fill={p.color}
            opacity="0.8"
            filter="url(#sgtx-glow)"
            style={{ transformOrigin: "210px 210px" }}
            animate={{
              rotate: 360,
            }}
            transition={{
              duration: p.duration,
              repeat: Infinity,
              ease: "linear",
              delay: p.delay,
            }}
            // Position the particle on its orbit initially at angle 0 (top)
            // After rotation, framer-motion will rotate the whole coordinate
            // system around (210, 210), so the particle stays on its circle.
            cx={210}
            cy={210 - p.radius}
          />
        ))}

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 8 (optional) — Central SGTX wordmark
            ════════════════════════════════════════════════════════════════════════ */}
        {showWordmark && (
          <motion.text
            x="210"
            y="215"
            textAnchor="middle"
            className="fill-white"
            style={{
              fontSize: "13px",
              fontFamily: "ui-monospace, monospace",
              fontWeight: 800,
              letterSpacing: "0.18em",
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0.6, 1, 0.6] }}
            transition={{
              duration: 3,
              repeat: Infinity,
              ease: "easeInOut",
              delay: 1,
            }}
            filter="url(#sgtx-glow)"
          >
            SGTX
          </motion.text>
        )}

        {/* ════════════════════════════════════════════════════════════════════════
            LAYER 9 — Inner counter-rotating dotted ring (extra detail)
            ════════════════════════════════════════════════════════════════════════ */}
        <motion.g
          style={{ transformOrigin: "210px 210px" }}
          animate={{ rotate: -360 }}
          transition={{ duration: 75, repeat: Infinity, ease: "linear" }}
        >
          <circle
            cx="210"
            cy="210"
            r="100"
            fill="none"
            stroke="#a78bfa"
            strokeWidth="0.4"
            strokeDasharray="0.5 4"
            opacity="0.5"
          />
        </motion.g>
      </motion.svg>
    </div>
  );
}

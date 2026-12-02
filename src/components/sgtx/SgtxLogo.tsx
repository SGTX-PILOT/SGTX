"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Official Logo Component (JOZOUR / SGTX brand, Dec 2026)
// ═══════════════════════════════════════════════════════════════════════════════
// Renders the approved Jozour-powered brand system as crisp SVG:
//   • The mark — the "rooted J": a thick J whose stem terminates in organic,
//     branching tree roots (vectorised 1:1 from the approved SGTX_Favicon.png
//     via contour tracing, so the geometry is pixel-faithful).
//   • A short rust rule beneath the mark (as in the favicon).
//   • The SGTX wordmark — "SGT" in deep teal ink, "X" in terracotta.
//   • The full lockup — Jozour® wordmark | POWERED BY JOZOUR kicker +
//     SGTX wordmark + SOVEREIGN GOVERN TRADE EXECUTION subtitle
//     (mirrors the approved SGTX_Powered_by_Jozour_Logo.png).
//
// Brand palette (sampled from the approved assets):
//   teal #254441 · terracotta #C05A2E · rule #C35326 · olive #A6B436
//   ivory tile #EFEDE6 · cream ink #EDEBE3 · sage muted #A9BBB4
//
// Backward-compatible API (legacy callers pass animated/glow/variant):
//   variant "icon" (default)  → rooted-J mark + rule + SGTX on the ivory tile
//   variant "mark"            → floating rooted-J mark (currentColor, adapts)
//   variant "full-light"      → Jozour co-brand lockup, teal ink
//   variant "full-dark"       → same lockup, cream ink (for dark sections)
//   variant "full" / "mixed"  → aliases of full-light
//   prop animated             → subtle framer-motion fade/scale-in
//   prop glow                 → soft teal radial halo behind the mark
// ═══════════════════════════════════════════════════════════════════════════════
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

// ── Brand constants ──────────────────────────────────────────────────────────
const BRAND = {
  teal: "#254441", // primary ink — SGT lettering, Jozour wordmark, glyph
  rust: "#C05A2E", // X lettering, kickers, accents
  rule: "#C35326", // the short rule beneath the glyph
  olive: "#A6B436",
  ivory: "#EFEDE6", // icon tile background (favicon ivory)
  cream: "#EDEBE3", // dark-mode ink
  sage: "#A9BBB4", // dark-mode muted ink
} as const;

// ── The rooted-J glyph — vectorised from the approved favicon ────────────────
// Coordinate space: 0 0 83.7 110.3 (glyph body 0–100 tall, rule at y 108.3).
const GLYPH_PATH =
  "M 83.41 0 L 57.78 0 L 57.78 48.89 L 57.04 54.67 L 56.3 56.15 L 54.96 57.48 L 53.19 58.22 " +
  "L 51.56 58.22 L 49.19 57.48 L 48.15 56.44 L 47.11 54.52 L 46.22 50.96 L 45.93 43.11 " +
  "L 45.48 41.48 L 45.48 39.56 L 45.93 38.81 L 44.74 39.7 L 44.44 41.04 L 41.63 38.07 " +
  "L 41.33 37.33 L 40.89 37.93 L 40.59 37.63 L 40.59 38.07 L 42.67 42.22 L 43.56 45.93 " +
  "L 43.41 53.33 L 43.7 55.26 L 44.74 58.07 L 46.52 60 L 44 60 L 40.74 59.26 L 33.78 56.74 " +
  "L 33.33 55.7 L 32.59 50.37 L 32 49.19 L 30.22 47.56 L 27.7 46.81 L 29.93 48.59 L 30.52 49.78 " +
  "L 30.52 51.7 L 29.48 55.26 L 26.81 54.81 L 22.81 54.81 L 19.85 55.56 L 17.78 56.59 " +
  "L 15.85 56.59 L 13.04 56 L 6.96 52.44 L 11.7 57.63 L 13.78 58.96 L 9.63 61.48 L 6.07 62.52 " +
  "L 1.93 62.81 L 0 61.78 L 0.15 62.81 L 2.22 63.7 L 8.74 63.7 L 13.04 62.37 L 20.44 58.81 " +
  "L 24.74 58.67 L 28.74 59.85 L 37.04 64.44 L 42.07 66.67 L 38.67 69.78 L 36 75.41 " +
  "L 29.63 77.63 L 19.7 78.52 L 25.48 79.41 L 17.63 83.41 L 16.15 85.04 L 15.56 86.52 " +
  "L 15.85 85.63 L 17.04 84.3 L 20.15 82.81 L 32.15 79.85 L 34.37 80 L 34.52 80.44 " +
  "L 31.41 90.22 L 29.93 91.41 L 27.41 92 L 25.63 92 L 24 91.26 L 26.07 92.44 L 29.78 92.74 " +
  "L 29.48 93.63 L 28 95.11 L 25.04 96.89 L 22.52 97.78 L 18.81 98.52 L 13.04 98.96 " +
  "L 16.89 99.41 L 23.41 99.11 L 27.41 98.07 L 30.37 96.44 L 32.59 94.37 L 34.37 91.7 " +
  "L 41.48 77.19 L 42.96 74.96 L 45.19 73.04 L 53.78 69.33 L 61.93 64.44 L 62.07 64.74 " +
  "L 60.44 67.56 L 58.07 76.44 L 58.07 82.22 L 57.19 91.41 L 57.63 95.85 L 60.59 86.52 " +
  "L 63.41 89.33 L 65.63 92.44 L 67.11 96 L 67.56 99.85 L 67.85 99.85 L 68.15 98.52 " +
  "L 68 94.07 L 66.81 90.37 L 63.11 84 L 62.96 80.3 L 64.3 77.78 L 65.93 76 L 68.44 74.07 " +
  "L 72 72.15 L 76.59 68 L 80.15 62.22 L 81.93 57.19 L 82.96 52 L 83.56 45.19 Z";

interface SgtxLogoProps {
  size?: number;
  animated?: boolean;
  animation?: string;
  className?: string;
  glow?: boolean;
  variant?: "icon" | "full-light" | "full-dark" | "mixed" | "mark" | "full";
}

interface SgtxWordmarkProps {
  className?: string;
  /** aria-label override */
  label?: string;
}

// ── The rooted-J mark (glyph + rule) — drops into any viewBox via transform ──
// Placed to match the approved favicon composition inside a 100×100 square:
// glyph x 22.4–77.4 · y 4.3–70.1, rule x 38.8 w 22.4 · y 75.7.
function RootedMark({ x = 0, y = 0, scale = 1, ink }: { x?: number; y?: number; scale?: number; ink: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d={GLYPH_PATH} fill={ink} />
      {/* short rust rule beneath the roots (favicon geometry) */}
      <rect x="24.89" y="108.30" width="34.07" height="1.93" rx="0.96" fill={BRAND.rule} />
    </g>
  );
}

// ── Compact horizontal wordmark lockup: "SGT" (theme ink) + rust "X" ────────
// Used in headers next to the mark (e.g. <SgtxWordmark className="h-5" />).
// Ink uses currentColor so it adapts to light/dark themes automatically; the X
// keeps the approved terracotta in both themes.
export function SgtxWordmark({ className, label = "SGTX" }: SgtxWordmarkProps) {
  return (
    <svg
      viewBox="0 0 118 34"
      fill="none"
      role="img"
      aria-label={label}
      className={cn("inline-block h-5 w-auto", className)}
    >
      <text
        x="0"
        y="26"
        fontFamily="var(--font-display, Poppins, sans-serif)"
        fontWeight="800"
        fontSize="30"
        letterSpacing="0.5"
        fill="currentColor"
      >
        SGT
      </text>
      <text
        x="78"
        y="26"
        fontFamily="var(--font-display, Poppins, sans-serif)"
        fontWeight="800"
        fontSize="30"
        letterSpacing="0.5"
        fill={BRAND.rust}
      >
        X
      </text>
    </svg>
  );
}

// ── Raster full lockup (the approved "Powered by Jozour" artwork) ────────────
// Transparent PNG export of SGTX_Powered_by_Jozour_Logo.png — use for splash
// screens, film sections, and anywhere the exact approved artwork is wanted.
export function SgtxFullLogoImage({
  className,
  alt = "SGTX — Powered by Jozour",
  width = 480,
}: {
  className?: string;
  alt?: string;
  width?: number;
}) {
  return (
    <img
      src="/brand/jozour-sgtx-lockup-transparent.png"
      alt={alt}
      width={width}
      className={cn("h-auto w-auto max-w-full", className)}
    />
  );
}

export function SgtxLogo({
  size = 96,
  animated = true,
  className,
  glow = true,
  variant = "icon",
}: SgtxLogoProps) {
  const isFull = variant === "full-light" || variant === "full-dark" || variant === "mixed" || variant === "full";
  const darkInk = variant === "full-dark";
  const isMark = variant === "mark";

  // "icon" keeps the ivory tile (like the approved favicon); mark floats.
  const tile = variant === "icon";

  // Full lockup aspect ≈ 3.96:1 (mirrors the approved logo artwork layout).
  const width = isFull ? size * 3.96 : isMark ? size * 0.76 : size;
  const height = size;

  const ink = darkInk ? BRAND.cream : BRAND.teal;
  const mutedInk = darkInk ? BRAND.sage : BRAND.teal;
  const jozourInk = darkInk ? BRAND.cream : BRAND.teal;

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width, height }}
    >
      {glow && (
        <div
          className="absolute inset-0 rounded-full blur-2xl opacity-40 pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(37,68,65,0.30), transparent 70%)" }}
        />
      )}
      <motion.div
        initial={animated ? { opacity: 0, scale: 0.8 } : false}
        animate={animated ? { opacity: 1, scale: 1 } : {}}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="relative w-full h-full"
      >
        {/* ── ICON — rooted-J mark + rule + SGTX on the ivory tile ── */}
        {tile && (
          <svg
            viewBox="0 0 100 100"
            fill="none"
            role="img"
            aria-label="SGTX — Sovereign Governed Trade Execution"
            className="w-full h-full"
          >
            {/* ivory tile like the approved favicon */}
            <rect x="2" y="2" width="96" height="96" rx="21" fill={BRAND.ivory} />
            {/* rooted-J mark, positioned per favicon geometry */}
            <RootedMark x={22.4} y={4.3} scale={0.659} ink={BRAND.teal} />
            {/* SGTX wordmark beneath the rule */}
            <text
              x="50"
              y="93"
              textAnchor="middle"
              fontFamily="var(--font-display, Poppins, sans-serif)"
              fontWeight="700"
              fontSize="15.5"
              letterSpacing="2.2"
              fill={BRAND.teal}
            >
              SGTX
            </text>
          </svg>
        )}

        {/* ── MARK — floating rooted-J (currentColor, theme-adaptive) ── */}
        {isMark && (
          <svg
            viewBox="0 0 83.7 110.3"
            fill="none"
            role="img"
            aria-label="SGTX mark"
            className="w-full h-full"
          >
            <RootedMark ink="currentColor" />
          </svg>
        )}

        {/* ── FULL LOCKUP — Jozour® | POWERED BY JOZOUR / SGTX / subtitle ── */}
        {isFull && (
          <svg
            viewBox="0 0 380 96"
            fill="none"
            role="img"
            aria-label="SGTX — Sovereign Govern Trade Execution — Powered by Jozour"
            className="w-full h-full"
          >
            {/* Left — Jozour® wordmark (lowercase, root-anchored brand) */}
            <text
              x="0"
              y="58"
              fontFamily="var(--font-display, Poppins, sans-serif)"
              fontWeight="600"
              fontSize="30"
              fill={jozourInk}
            >
              jozour
            </text>
            <text
              x="94"
              y="34"
              fontFamily="var(--font-display, Poppins, sans-serif)"
              fontWeight="600"
              fontSize="10"
              fill={jozourInk}
            >
              ®
            </text>

            {/* Divider — rust cap over a light hairline (logo artwork style) */}
            <line x1="118" y1="18" x2="118" y2="38" stroke={BRAND.rust} strokeWidth="2" />
            <line x1="118" y1="38" x2="118" y2="78" stroke={darkInk ? "rgba(237,235,227,0.28)" : "#D9D9D6"} strokeWidth="1.4" />

            {/* Right — kicker + SGTX wordmark + subtitle */}
            <text
              x="134"
              y="18"
              fontFamily="var(--font-display, Poppins, sans-serif)"
              fontWeight="600"
              fontSize="8"
              letterSpacing="1.8"
              fill={BRAND.rust}
            >
              POWERED BY JOZOUR
            </text>
            <text
              x="134"
              y="58"
              fontFamily="var(--font-display, Poppins, sans-serif)"
              fontWeight="800"
              fontSize="44"
              letterSpacing="1"
              fill={ink}
            >
              SGT
            </text>
            <text
              x="226"
              y="58"
              fontFamily="var(--font-display, Poppins, sans-serif)"
              fontWeight="800"
              fontSize="44"
              letterSpacing="1"
              fill={BRAND.rust}
            >
              X
            </text>
            <text
              x="134"
              y="82"
              fontFamily="var(--font-geist-sans, sans-serif)"
              fontWeight="500"
              fontSize="7.2"
              letterSpacing="2.3"
              fill={mutedInk}
              opacity={darkInk ? 0.85 : 0.9}
            >
              SOVEREIGN GOVERN TRADE EXECUTION
            </text>

            {/* Accent bar — terracotta · hairline · olive (logo artwork style) */}
            <rect x="134" y="88" width="26" height="2.6" rx="1.3" fill={BRAND.rust} />
            <rect x="164" y="88" width="150" height="2.6" fill={darkInk ? "rgba(237,235,227,0.25)" : "#D9D9D6"} />
            <rect x="318" y="88" width="14" height="2.6" rx="1.3" fill={BRAND.olive} />
          </svg>
        )}
      </motion.div>
    </div>
  );
}

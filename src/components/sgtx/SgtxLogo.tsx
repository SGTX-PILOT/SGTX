"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Official Logo Component (Brand 2026)
// ═══════════════════════════════════════════════════════════════════════════════
// Renders the approved brand mark as crisp SVG (no raster dependency):
//   • Infinity loop — continuous trade flow between connected systems
//   • Wireframe globe nested in the left lobe — global reach
//   • Arrowhead on the left stroke — exchange / circulation
//   • Brand gradient ramp: cyan #4FC3E8 → azure #2E8BE8 → violet #7A3BF0
//     → purple-magenta #A048D8 (matches the approved app icon exactly)
//   • Optional navy squircle tile (#0D2137) — like the app icon / favicon
//
// Backward-compatible API (legacy callers pass animated/glow/variant):
//   variant "icon" (default)  → mark on the navy tile (was: gold icon image)
//   variant "full-light"      → mark + SGTX wordmark + tagline, navy ink
//   variant "full-dark"      → same lockup, light ink (for navy sections)
//   variant "mixed"          → lockup with gradient X (logo-lockup style)
//   prop animated            → subtle framer-motion fade/scale-in
//   prop glow                → cyan radial glow halo behind the mark
// ═══════════════════════════════════════════════════════════════════════════════
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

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

// ── Compact horizontal wordmark lockup: "SGT" (theme ink) + gradient "X" ──
// Used in headers next to the mark (e.g. <SgtxWordmark className="h-5" />).
// Ink uses currentColor so it adapts to light/dark themes automatically;
// the X keeps the brand ramp gradient in both themes.
export function SgtxWordmark({ className, label = "SGTX" }: SgtxWordmarkProps) {
  const wordmarkGradientId = "sgtx-wordmark-ramp";
  return (
    <svg
      viewBox="0 0 118 34"
      fill="none"
      role="img"
      aria-label={label}
      className={cn("inline-block h-5 w-auto", className)}
    >
      <defs>
        <linearGradient id={wordmarkGradientId} x1="6%" y1="16%" x2="94%" y2="88%">
          <stop offset="0%" stopColor="#4FC3E8" />
          <stop offset="38%" stopColor="#2E8BE8" />
          <stop offset="72%" stopColor="#7A3BF0" />
          <stop offset="100%" stopColor="#A048D8" />
        </linearGradient>
      </defs>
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
        fill={`url(#${wordmarkGradientId})`}
      >
        X
      </text>
    </svg>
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
  // "icon" keeps the navy tile (like the app icon); other variants float.
  const tile = variant === "icon" || variant === "mark" ? variant === "icon" : false;

  const width = isFull ? size * 2.5 : size;
  const height = size;

  const gradientId = "sgtx-brand-ramp";
  const inkColor = darkInk ? "#E8F1F8" : "#0F2A52";
  const tagColor = darkInk ? "#8FA8BD" : "#4A5D7A";

  return (
    <div
      className={cn("relative inline-flex items-center justify-center", className)}
      style={{ width, height }}
    >
      {glow && (
        <div
          className="absolute inset-0 rounded-full blur-2xl opacity-40 pointer-events-none"
          style={{ background: "radial-gradient(circle, rgba(79,195,232,0.35), transparent 70%)" }}
        />
      )}
      <motion.div
        initial={animated ? { opacity: 0, scale: 0.8 } : false}
        animate={animated ? { opacity: 1, scale: 1 } : {}}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="relative w-full h-full"
      >
        <svg
          viewBox={isFull ? "0 0 240 96" : "0 0 96 96"}
          fill="none"
          role="img"
          aria-label="SGTX — Sovereign Governed Trade Execution"
          className="w-full h-full"
        >
          <defs>
            {/* Brand ramp: cyan → azure → violet → purple-magenta */}
            <linearGradient id={gradientId} x1="6%" y1="16%" x2="94%" y2="88%">
              <stop offset="0%" stopColor="#4FC3E8" />
              <stop offset="38%" stopColor="#2E8BE8" />
              <stop offset="72%" stopColor="#7A3BF0" />
              <stop offset="100%" stopColor="#A048D8" />
            </linearGradient>
          </defs>

          {tile && (
            <rect x="4" y="4" width="88" height="88" rx="20" fill="#0D2137" />
          )}

          {/* ── The infinity-loop mark ── */}
          <g transform="translate(48 48) rotate(-12) translate(-48 -48)">
            {/* Left lobe + right lobe as one continuous ribbon */}
            <path
              d="M48 32.4
                 C40.2 21.6 26.4 19.8 18.8 26.2
                 C11.2 32.6 11.2 45.4 18.8 51.8
                 C26.4 58.2 40.2 56.4 48 45.6
                 C55.8 34.8 69.2 26.6 76.6 33
                 C84 39.4 84 52.2 76.6 58.6
                 C69.2 65 55.8 56.8 48 46"
              stroke={`url(#${gradientId})`}
              strokeWidth="9.6"
              strokeLinecap="round"
              fill="none"
            />
            {/* Arrowhead on the left stroke (up-right) */}
            <path d="M41.6 20.6 L49.4 30.6 L37.8 32 Z" fill={`url(#${gradientId})`} />
            {/* Wireframe globe nested in the left lobe */}
            <g stroke="#2FA8DC" strokeWidth="2.4" fill="none" opacity="0.95">
              <circle cx="29.8" cy="39" r="10.6" />
              <ellipse cx="29.8" cy="39" rx="4.6" ry="10.6" />
              <path d="M20.6 35.4 H39 M20.6 42.6 H39" />
            </g>
          </g>

          {isFull && (
            <>
              <text
                x="104"
                y="56"
                fontFamily="var(--font-display, Poppins, sans-serif)"
                fontWeight="800"
                fontSize="44"
                letterSpacing="1"
                fill={inkColor}
              >
                SGT
              </text>
              <text
                x="196"
                y="56"
                fontFamily="var(--font-display, Poppins, sans-serif)"
                fontWeight="800"
                fontSize="44"
                letterSpacing="1"
                fill={`url(#${gradientId})`}
              >
                X
              </text>
              <text
                x="104"
                y="82"
                fontFamily="var(--font-geist-sans, sans-serif)"
                fontWeight="500"
                fontSize="10.6"
                letterSpacing="4.4"
                fill={tagColor}
              >
                SOVEREIGN GOVERNED TRADE EXECUTION
              </text>
            </>
          )}
        </svg>
      </motion.div>
    </div>
  );
}

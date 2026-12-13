"use client";

/**
 * Cinematic aurora background — PERFORMANCE-OPTIMIZED.
 * Pure CSS animations (GPU-accelerated @keyframes) — zero main-thread compute.
 * Replaced 3 framer-motion infinite loops (14s/18s/16s) that were constantly
 * repainting large gradient layers on the main thread, causing slowness.
 *
 * The CSS @keyframes animations below are composited on the GPU's compositor
 * thread, so they don't block the main thread even when the user is scrolling
 * or interacting with the page.
 */

export function AuroraBackground() {
  return (
    <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden" aria-hidden="true">
      {/* Base near-black with blue tint */}
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 120% 80% at 50% 0%, #0a1230 0%, #050816 45%, #02040c 100%)" }} />

      {/* Drifting aurora orbs — pure CSS @keyframes (GPU-accelerated, zero main-thread compute) */}
      <div
        className="absolute top-[-15%] left-[20%] w-[60vw] h-[60vw] rounded-full sgtx-aurora-1"
      >
        <div className="w-full h-full rounded-full blur-[80px]" style={{ background: "radial-gradient(circle, rgba(37,99,235,0.45) 0%, rgba(37,99,235,0) 65%)" }} />
      </div>

      <div
        className="absolute top-[20%] left-[60%] w-[45vw] h-[45vw] rounded-full sgtx-aurora-2"
      >
        <div className="w-full h-full rounded-full blur-[90px]" style={{ background: "radial-gradient(circle, rgba(124,58,237,0.5) 0%, rgba(124,58,237,0) 65%)" }} />
      </div>

      <div
        className="absolute top-[55%] left-[30%] w-[40vw] h-[40vw] rounded-full sgtx-aurora-3"
      >
        <div className="w-full h-full rounded-full blur-[80px]" style={{ background: "radial-gradient(circle, rgba(6,182,212,0.42) 0%, rgba(6,182,212,0) 65%)" }} />
      </div>

      {/* Fine grid overlay (very subtle) */}
      <div className="absolute inset-0 opacity-[0.012]" style={{
        backgroundImage: `linear-gradient(rgba(120,180,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(120,180,255,1) 1px, transparent 1px)`,
        backgroundSize: "96px 96px",
      }} />

      {/* Vignette */}
      <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse 90% 70% at 50% 50%, transparent 40%, rgba(2,4,12,0.7) 100%)" }} />

      {/* Top noise gradient for film grain feel */}
      <div className="absolute inset-0 opacity-[0.04] mix-blend-overlay" style={{
        backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%25' height='100%25' filter='url(%23n)' opacity='0.6'/></svg>")`,
      }} />
    </div>
  );
}

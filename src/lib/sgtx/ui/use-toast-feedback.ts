"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — TOAST FEEDBACK HOOK
// ═══════════════════════════════════════════════════════════════════════════════
// Global side-effect hook that listens for the three custom events the
// cinematic landing page dispatches and fires a Sonner toast for each — so
// every portal open, every surface open, and the command-palette open itself
// gives the user immediate visual confirmation.
//
// EVENTS LISTENED FOR (all dispatched on `window`):
//   • `sgtx:open-portal`           detail: number (1..12)
//     → `toast.success("Opening portal", { description: <name> })`
//   • `sgtx:open-surface`          detail: string ('air'|'roro'|'multimodal'
//                                                |'reverse-trade'|'canonical')
//     → `toast.info("Opening surface", { description: <name> })`
//   • `sgtx:open-command-palette`  (no detail)
//     → `toast.info("Command palette opened", { description: keyboard hint })`
//
// REDUCED-MOTION SUPPORT:
//   When the user has `prefers-reduced-motion: reduce` enabled, toast
//   duration is shortened from 4000 ms → 1500 ms so they don't linger on
//   screen. The matcher is re-evaluated up-front inside each event handler
//   (cheap — `matchMedia` is cached by the browser), so toggling the OS
//   setting at runtime affects subsequent toasts without a reload.
//
// ZERO STATE — this hook returns nothing. It is purely side-effects; mount
// it once at the layout root via `<ToastFeedbackListener />`.
// ═══════════════════════════════════════════════════════════════════════════════

import { useEffect } from "react";
import { toast } from "sonner";
import { getPortalEntry, getSurfaceEntry } from "./portal-catalogue";

// ─── Duration constants ───────────────────────────────────────────────────────
const DURATION_DEFAULT = 4000;
const DURATION_REDUCED = 1500;
// The command-palette toast is always short — it's a transient hint, not a
// confirmation of a user action. The reduced-motion value is even shorter
// so it dismisses quickly for users who don't want motion.
const DURATION_PALETTE_DEFAULT = 2200;
const DURATION_PALETTE_REDUCED = 1200;

// ─── Helpers ───────────────────────────────────────────────────────────────────
function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false
  );
}

/**
 * Mount this hook ONCE at the layout root (via `<ToastFeedbackListener />`).
 * It registers three `window` event listeners and tears them down on unmount.
 *
 * Returns nothing — pure side-effects.
 */
export function useToastFeedback(): void {
  useEffect(() => {
    // ── Handler 1: portal open ─────────────────────────────────────────────
    const onOpenPortal = (e: Event) => {
      const detail = (e as CustomEvent<number>).detail;
      const n = typeof detail === "number" ? detail : Number(detail) || 0;
      const entry = getPortalEntry(n);
      const reduced = prefersReducedMotion();
      toast.success("Opening portal", {
        description: entry.name,
        duration: reduced ? DURATION_REDUCED : DURATION_DEFAULT,
        // Tint the toast's left border with the portal accent so users get
        // a glanceable color cue (each portal has its own brand accent).
        style: { borderLeftColor: entry.accent, borderLeftWidth: 3 },
      });
    };

    // ── Handler 2: surface open ────────────────────────────────────────────
    const onOpenSurface = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      const kind = typeof detail === "string" ? detail : String(detail ?? "");
      const entry = getSurfaceEntry(kind);
      const reduced = prefersReducedMotion();
      toast.info("Opening surface", {
        description: entry.name,
        duration: reduced ? DURATION_REDUCED : DURATION_DEFAULT,
        style: { borderLeftColor: entry.accent, borderLeftWidth: 3 },
      });
    };

    // ── Handler 3: command palette open ────────────────────────────────────
    // Always short — this is a transient hint, not a confirmation of a user
    // action. Uses info styling (neutral, not success/error).
    const onOpenPalette = () => {
      const reduced = prefersReducedMotion();
      toast.info("Command palette opened", {
        description: "Press ↑↓ to navigate · ↵ to select · esc to close",
        duration: reduced
          ? DURATION_PALETTE_REDUCED
          : DURATION_PALETTE_DEFAULT,
      });
    };

    // ── Subscribe ──────────────────────────────────────────────────────────
    window.addEventListener("sgtx:open-portal", onOpenPortal as EventListener);
    window.addEventListener(
      "sgtx:open-surface",
      onOpenSurface as EventListener
    );
    window.addEventListener(
      "sgtx:open-command-palette",
      onOpenPalette as EventListener
    );

    // ── Cleanup ────────────────────────────────────────────────────────────
    return () => {
      window.removeEventListener(
        "sgtx:open-portal",
        onOpenPortal as EventListener
      );
      window.removeEventListener(
        "sgtx:open-surface",
        onOpenSurface as EventListener
      );
      window.removeEventListener(
        "sgtx:open-command-palette",
        onOpenPalette as EventListener
      );
    };
  }, []);
}

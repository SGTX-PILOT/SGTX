"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — TOAST FEEDBACK LISTENER
// ═══════════════════════════════════════════════════════════════════════════════
// Zero-UI mount point for the `useToastFeedback` hook. Mounted once at the
// layout root next to `<SonnerToaster />` — listens for the three custom
// events the cinematic landing page dispatches (`sgtx:open-portal`,
// `sgtx:open-surface`, `sgtx:open-command-palette`) and fires the matching
// Sonner toast for each. See `src/lib/sgtx/ui/use-toast-feedback.ts` for
// the implementation.
// ═══════════════════════════════════════════════════════════════════════════════

import { useToastFeedback } from "@/lib/sgtx/ui/use-toast-feedback";

export function ToastFeedbackListener() {
  useToastFeedback();
  return null;
}

// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FC-5)
// ═════════════════════════════════════════════════════════════════════════════
// This route executed settlement approvals/cancellations from AI voice-intent
// with `biometricVerified: true` hardcoded.
// v21.2.10 §18.1: "AI suggestions must not automatically … create payment
// authority"; §8.2: payer authentication/consent belongs to the bank/PSP
// channel; Annex I.2: SGTX records only permitted reference evidence — no
// credentials, no OTP, no payer-authentication capture.
// Compliant flow: voice transcription/intent remains advisory
// (/api/sgtx/voice/transcribe, /interpret); execution requires an explicit
// human-confirmed action through the case-graph flow.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/voice-approve",
    blueprintRef: "v21.2.10 §18.1 / §8.2 / Annex I.2",
    reason:
      "AI intent never auto-executes payment approvals; biometric verification is never fabricated — payer authorization happens in the bank/PSP channel.",
    alternative:
      "Advisory voice intent: /api/sgtx/voice/transcribe + /interpret. Execution: explicit human-confirmed case-graph actions.",
  });
}

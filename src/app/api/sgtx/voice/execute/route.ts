// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-3/FC-5)
// ═════════════════════════════════════════════════════════════════════════════
// This route executed sensitive voice intents (approve, confirm_milestone)
// gated only by a caller-supplied biometric.verified flag.
// v21.2.10 §18.1: AI output "must not automatically modify the canonical
// record, close an exception, certify goods, approve a document or create
// payment authority"; §2.4: no automatic release because an AI/Governor state
// says PASS. Advisory voice (transcribe/interpret) remains available.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export const dynamic = "force-dynamic";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/voice/execute",
    blueprintRef: "v21.2.10 §18.1 / §2.4 / §8.2",
    reason:
      "AI voice intent never auto-executes sensitive actions, and caller-asserted biometric flags are not verification.",
    alternative:
      "Advisory intent: /api/sgtx/voice/transcribe + /interpret. Sensitive actions go through the human-confirmed case-graph flows.",
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-5)
// ═════════════════════════════════════════════════════════════════════════════
// This route confirmed settlements from any poster's pspReference with a
// hardcoded `verifiedByAi: true, aiVerdict: "MATCHED"` and marked instructions
// CONFIRMED without bank-source evidence.
// v21.2.10 §14.5: SOURCE_STATUS_RECEIVED requires authenticated bank/PSP
// messages; §14.6: "An HTTP 200 … must not be mapped to SETTLED without the
// required bank status/account evidence." §18.1: AI must not create payment
// authority. Retired under the Volume II archive rule.
// Compliant flow: /api/sgtx/cases/{id}/orders/{orderId}/status —
// provider-tenant-guarded status emission with per-order finality guard.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/confirm",
    blueprintRef: "v21.2.10 §14.5 / §14.6 / §18.1",
    reason:
      "Settlement confirmation requires authenticated bank/PSP source status per external order — never a caller-supplied reference with a fabricated AI verdict.",
    alternative:
      "POST /api/sgtx/cases/{id}/orders/{orderId}/status (provider-owned status emission, finality-guarded).",
  });
}

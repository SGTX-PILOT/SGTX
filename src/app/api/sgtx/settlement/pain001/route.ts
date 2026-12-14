// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-1/FC-6)
// ═════════════════════════════════════════════════════════════════════════════
// This route generated ISO 20022 pain.001.001.09 payment-initiation batches.
// v21.2.10 §14.2: "SGTX does not generate, sign or submit production pain.001."
// §14.4.4: SGTX must not create provider batch IDs, EndToEndIds, UETRs or
// payment-order identifiers. Retired under the Volume II archive rule.
// Compliant flow: TradePayableGroup assembly via /api/sgtx/cases/{id}/payable-group.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/pain001",
    blueprintRef: "v21.2.10 §14.2 / §14.4.4 / Annex I.2",
    reason:
      "SGTX never generates payment-initiation messages (pain.001) or mints EndToEndId/UETR/batch identifiers — those are bank/PSP-owned.",
    alternative:
      "POST /api/sgtx/cases/{id}/payable-group — non-submittable TradePayableGroup (business data only); the payer independently initiates in the bank/PSP channel.",
  });
}

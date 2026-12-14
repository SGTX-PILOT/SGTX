// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-5/FC-3)
// ═════════════════════════════════════════════════════════════════════════════
// This route approved legacy settlements internally (two STAGE approvals) and
// marked the Trade SETTLED — with a fail-open Governor call
// (`.catch(() => ({ verdict: "ALLOW" }))`) and body-supplied actor identity.
// v21.2.10 §14.5: SGTX obligation state is separate from bank/PSP settlement
// state; SETTLED_REPORTED requires source-reported status. §8.2: "Missing,
// invalid, stale or contradictory ALLOW means deny/fail closed."
// Compliant flow: provider-owned status emission + finality guard via
// /api/sgtx/cases/{id}/orders/{orderId}/status.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/approve",
    blueprintRef: "v21.2.10 §14.5 / §8.2 / §13.5",
    reason:
      "Internal approvals never produce settlement; provider-source status is the only settlement evidence, and the Governor path fails closed.",
    alternative:
      "POST /api/sgtx/cases/{id}/orders/{orderId}/status — provider-tenant-guarded, finality-guarded status emission.",
  });
}

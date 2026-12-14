// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-3)
// ═════════════════════════════════════════════════════════════════════════════
// This route dispatched multi-leg settlement batches to simulated banks and
// minted SGTX-side bank references / BANK_ACCEPTED acknowledgements.
// v21.2.10 §13.5: SGTX "does not initiate, create, sign, authenticate, submit
// or execute payment orders." Retired under the Volume II archive rule.
// Compliant flow: /api/sgtx/cases/{id}/handoff (payer-controlled) + provider
// simulator at /api/sgtx/cases/{id}/handoff/simulate (provider-tenant-guarded).
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/dispatch",
    blueprintRef: "v21.2.10 §13.5 / §14.1 / Annex I.2",
    reason:
      "SGTX never dispatches, executes or acknowledges payment orders; bank/PSP references are source-owned only.",
    alternative:
      "POST /api/sgtx/cases/{id}/handoff — payer-controlled handoff record; provider simulator: /api/sgtx/cases/{id}/handoff/simulate.",
  });
}

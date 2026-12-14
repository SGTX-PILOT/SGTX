// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-3)
// ═════════════════════════════════════════════════════════════════════════════
// This route submitted payment legs "to the PSP for execution" (minting PSP
// external references) and was auto-invoked during customs-declaration
// submission.
// v21.2.10 §13.5: SGTX never submits payment orders; §12.2: customs is a
// checklist/reference surface — no payment submission bundled with statutory
// processes. Retired under the Volume II archive rule.
// Compliant flow: FinancialObligation + TradePayableGroup via the case graph.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/imports/payments/batch/[id]/submit",
    blueprintRef: "v21.2.10 §13.5 / §12.2 / §14.4.7",
    reason:
      "SGTX never submits payment batches to a PSP for execution; external order references are provider-created only.",
    alternative:
      "POST /api/sgtx/cases/{id}/payable-group + payer-controlled provider handoff — the PSP creates its own orders.",
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-3/FA-12)
// ═════════════════════════════════════════════════════════════════════════════
// This route generated order-shaped SettlementInstructions (full beneficiary
// account data, autoExecute semantics).
// v21.2.10 §13.9.4: a TradePayableGroup is business data only — "It is not a
// PaymentInstruction, pain.001, provider batch, payment order or payer
// mandate; do not expose any SGTX endpoint that can submit it as an order."
// §13.4: no auto-debit/milestone-triggered release. Retired under the
// Volume II archive rule.
// Compliant flow: FinancialObligation + TradePayableGroup via the case graph.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/generate",
    blueprintRef: "v21.2.10 §13.4 / §13.9.4 / Annex D.1",
    reason:
      "Order-shaped settlement instructions with auto-execute semantics are withdrawn; payable data is grouped as a non-submittable TradePayableGroup.",
    alternative:
      "POST /api/sgtx/cases/{id}/payable-group — assembles the non-submittable group from validated FinancialObligations.",
  });
}

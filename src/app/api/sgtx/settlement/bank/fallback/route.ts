// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-4)
// ═════════════════════════════════════════════════════════════════════════════
// This route re-dispatched settlement batches to a next-tier bank after
// SLA_TIMEOUT / BANK_ERROR — including outcomes where an external order may
// already have been created.
// v21.2.10 §14.11: "A provider timeout is UNKNOWN if order creation cannot be
// excluded… must not create a second order or switch provider while the first
// attempt is ambiguous." Annex I.6: "Unknown outcome after handoff → … No new
// provider route until first order status resolved."
// Compliant posture: quarantine the obligation (RECONCILIATION_REQUIRED /
// UNKNOWN), resolve provider status by native reference, then proceed.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/bank/fallback",
    blueprintRef: "v21.2.10 §14.11 / §27 risk register / Annex I.6",
    reason:
      "Automatic route fallback after a possibly-created external order is prohibited — duplicate-payment risk; ambiguous outcomes are quarantined for provider-status resolution.",
    alternative:
      "Route the obligation to REVIEW_REQUIRED via the case-graph exceptions flow; no new provider route until the first order status is authoritatively resolved.",
  });
}

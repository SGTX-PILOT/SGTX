// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-11)
// ═════════════════════════════════════════════════════════════════════════════
// This route ranked PSPs by commercial scoring (fee %, settlement days,
// uptime, FX spread).
// v21.2.10 §14.9/Annex I.6: the route selector is deterministic and
// explainable from the versioned capability registry — SGTX "must not select a
// route solely to optimize price" or steer by referral revenue; eligibility
// requires verified provider capability records.
// Compliant flow: /api/sgtx/cases/{id}/payable-group computes permittedRoutes
// fail-closed from PaymentProviderCapability; the payer selects.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function GET() {
  return v21DisabledSurface({
    handler: "GET /api/sgtx/settlement/psp-recommend",
    blueprintRef: "v21.2.10 §14.9 / Annex I.5-I.6",
    reason:
      "Provider recommendation by commercial scoring is prohibited steering; route eligibility is derived from the versioned capability registry with payer choice.",
    alternative:
      "POST /api/sgtx/cases/{id}/payable-group returns permittedRoutes with eligibility reasons; the payer independently selects the provider.",
  });
}

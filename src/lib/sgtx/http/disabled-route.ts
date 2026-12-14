// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — V21.2.10 BOUNDARY: DISABLED-SURFACE RESPONSE
// ═════════════════════════════════════════════════════════════════════════════
// Blueprint (sole source of truth): audit/blueprint_full.txt —
// "SGTX Integrated Trade Coordination Master Blueprint v21.2.10" (13 Dec 2026).
//
// The v21.2.10 payment boundary (§13.5, §14.1, Annex I.2) withdraws the legacy
// v18 payment-execution estate: SGTX never creates, signs, submits or executes
// payment orders; it never generates production pain.001 or any pacs message;
// it never fabricates settlement status; it never auto-fails-over between
// providers. The Volume II archive rule (blueprint line 2346) is explicit:
// "No archived instruction, API, schema or endpoint is reactivated."
//
// This helper renders the uniform 410 GONE response for retired legacy
// surfaces. The compliant financial flow is the case-graph core:
//   POST /api/sgtx/cases/{id}/payable-group  (non-submittable TradePayableGroup)
//   POST /api/sgtx/cases/{id}/handoff        (payer-controlled handoff record)
//   POST /api/sgtx/cases/{id}/orders/{orderId}/status (provider-owned status)
// ═════════════════════════════════════════════════════════════════════════════
import { NextResponse } from "next/server";

export interface DisabledSurfaceInfo {
  handler: string;
  blueprintRef: string;
  reason: string;
  alternative: string;
}

export function v21DisabledSurface(info: DisabledSurfaceInfo): NextResponse {
  return NextResponse.json(
    {
      ok: false,
      error: "This surface is retired under the v21.2.10 blueprint boundary.",
      disabled: true,
      handler: info.handler,
      blueprintRef: info.blueprintRef,
      reason: info.reason,
      alternative: info.alternative,
      source: "SGTX Integrated Trade Coordination Master Blueprint v21.2.10 (audit/blueprint_full.txt, sole source of truth)",
    },
    {
      status: 410,
      headers: { "Cache-Control": "no-store", "Deprecation": "true", "Sunset": "v21.2.10" },
    },
  );
}

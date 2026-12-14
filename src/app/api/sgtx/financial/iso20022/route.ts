// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-1/FA-2)
// ═════════════════════════════════════════════════════════════════════════════
// This route generated pain.001 / pacs.008 / pacs.002 XML messages.
// v21.2.10 §14.2: "SGTX does not generate, sign or submit production
// pain.001"; the pacs family "… [is] not SGTX interfaces. Used only by
// authorized financial institutions in their own networks. SGTX must not
// masquerade as a financial institution or submit directly to interbank
// networks." Retired under the Volume II archive rule.
// Compliant flow: TradePayableGroup business data via the case graph; the
// payer's bank or licensed PSP builds and owns its own messages.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export const dynamic = "force-dynamic";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/financial/iso20022",
    blueprintRef: "v21.2.10 §14.2 / §14.4.7 / Annex I.2",
    reason:
      "SGTX never generates payment-initiation (pain.001) or interbank (pacs.*) messages — the bank/PSP owns message creation within its verified role.",
    alternative:
      "POST /api/sgtx/cases/{id}/payable-group — non-submittable TradePayableGroup; the provider builds its own messages in its channel.",
  });
}

export async function GET() {
  return v21DisabledSurface({
    handler: "GET /api/sgtx/financial/iso20022",
    blueprintRef: "v21.2.10 §14.2 / §14.4.7 / Annex I.2",
    reason:
      "ISO 20022 payment-message generation is retired; the self-describing schema listing is retired with it.",
    alternative:
      "GET /api/sgtx/openapi — platform API surface; /api/sgtx/cases/{id}/payable-group for the compliant flow.",
  });
}

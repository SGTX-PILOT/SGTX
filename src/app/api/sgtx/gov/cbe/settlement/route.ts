// ═══════════════════════════════════════════════════════════════════════════════
// RETIRED SURFACE — v21.2.10 blueprint boundary (2026-12-14 audit, FA-3)
// ═════════════════════════════════════════════════════════════════════════════
// This route created CBE settlement instructions with caller-supplied
// beneficiary IBANs (a central-bank payment-order surface).
// v21.2.10 §13.5: SGTX does not initiate payment orders; §12.2/§19.2:
// government integrations remain simulated and fail-closed under the L1
// authorization regime; the CBE channel description in the legacy code
// ("SWIFT MT103 / ISO 20022 pacs.008 over an IP-VPN + HSM-signed channel") is
// precisely the FI-interface masquerade §14.2 prohibits.
// Compliant flow: TradePayableGroup + payer-controlled bank route.
// ═════════════════════════════════════════════════════════════════════════════
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";

export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/gov/cbe/settlement",
    blueprintRef: "v21.2.10 §13.5 / §14.2 / §12.2",
    reason:
      "SGTX never creates central-bank payment instructions; government integrations are simulated, fail-closed and separately gated (L3+).",
    alternative:
      "POST /api/sgtx/cases/{id}/payable-group — the payer's bank owns initiation through its own CBE-approved channel.",
  });
}

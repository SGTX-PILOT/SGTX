// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — FEE ACTIVATION GATE (V21.2.10 §20.2)
// ═════════════════════════════════════════════════════════════════════════════
// Blueprint (sole source of truth): audit/blueprint_full.txt — v21.2.10 §20:
//   "20.1 The v21.2.7 source records a 1.5% fee on applicable invoice value …
//    as a prior policy baseline. This is not activated by v21.2.10."
//   "20.2 … No fee calculation, FeeLock, invoice issuance, collection,
//    deduction or remittance in the synthetic MVP."
//
// The fee stack (engine, FeeLock, SGTX-fee legs, disbursement fee splits,
// deferred fees, late penalties) is therefore DISABLED BY DEFAULT. Activation
// requires the §20.2 gate: precise payer/base/trigger/cap definitions, legal/
// tax/accounting review, explicit commercial acceptance — recorded in a
// versioned change request (§2.5 scope-change rule).
//
// Operator override (documented governance decision, §0.3): set
//   SGTX_FEES_ENABLED=true
// ONLY after the §20.2 activation evidence exists.
// ═════════════════════════════════════════════════════════════════════════════

export function feesEnabled(): boolean {
  return process.env.SGTX_FEES_ENABLED === "true";
}

export const FEES_DISABLED_REASON =
  "Fee calculation is disabled under the v21.2.10 blueprint (§20.2: no fee calculation, FeeLock, invoice issuance, collection, deduction or remittance in the synthetic MVP; §20.1: the D-1 1.5% baseline is a recorded policy reference, not an active entitlement). Activation requires the §20.2 gate (legal/tax/accounting review + explicit commercial acceptance in a versioned change request).";

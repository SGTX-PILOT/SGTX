// SGTX Governor Phase 6 Gates — Settlement & Payment Orchestration (v21.3 §15)
// ---------------------------------------------------------------------------
// v21.3 Ch. 33.2 computed gate inventory: Phase 6 defines G6U1–G6U9 —
// "Not in the v20 registry" — i.e. these nine settlement gates were specified
// in Section 15 but never implemented as named gates. This module closes that
// gap (blueprint OPEN-02 backlog item).
//
// Enforcers and failure actions per the Section 15 matrix:
//   G6U1  Mandate scope (rail + GI-05 operating model enabled; payer mandate
//         effective, scoped, unrevoked)          → WasmEdge (A4) → CONDITIONAL:
//         "Bank mandate missing or expired. Re-authorize required before
//         dispatch."
//   G6U2  Every payment leg references an accepted commercial obligation/quote
//         and verified beneficiary (Request UUID/object IDs before lock, USTN
//         after lock; QES only where legally/contractually required)
//                                                 → Governor (A4) → DENY:
//         "dispatch blocked until QES confirmation"
//   G6U3  Every leg references an accepted quote/obligation linked to a
//         verified GTID and the phase-appropriate trade identity
//                                                 → WasmEdge (A4) → CONDITIONAL:
//         "unquoted legs rejected from manifest"
//   G6U4  Contractual trigger confirmed by the designated authoritative source
//         and applicable evidence policy before the payment leg can proceed
//                                                 → Milestone Verifier (A2/A3) →
//         degrade to human verification; leg held
//   G6U5  Bank/provider/rail finality evidence authenticated and matched to
//         the payment leg under the active Jurisdiction Pack (pain.002,
//         camt.054, gpi, statement — only where authoritative for that rail)
//                                                 → Governor (A4) → UNKNOWN
//         state preserved; reconciliation required
//   G6U6  All legs SETTLED and reconciled before closure eligibility
//                                                 → Reconciliation Engine (A4) →
//         CONDITIONAL: closure blocked
//   G6U7  No active dispute freeze on the USTN legs
//                                                 → OPA (A4) → DENY: pending
//         legs suspended
//   G6U8  Jurisdiction-specific regulatory reports generated only where
//         required for this entity, transaction, rail and corridor
//                                                 → Compliance (A4) → Warning:
//         reporting queue escalated
//   G6U9  Bank health check current for every dispatch
//                                                 → Governor (A4) → CONDITIONAL:
//         fallback to bank statement reconciliation
//
// NON-MARKETPLACE: gates answer binary per-gate "passed?" questions only.

// ============ Types (mirror the canonical registry shapes) ============

export type GateVerdict = "ALLOW" | "CONDITIONAL" | "DENY";

export interface SettlementGateResult {
  gateId: string;
  verdict: GateVerdict;
  conditions: string[];
}

/** Structural view of a payment leg the gates evaluate. */
export interface PaymentLegView {
  legId?: string;
  /** Accepted commercial obligation or quote reference (id string). */
  obligationRef?: string | null;
  /** Verified beneficiary GTID. */
  beneficiaryGtid?: string | null;
  /** Trade identity: Request UUID/object id before lock, USTN after lock. */
  tradeIdentity?: string | null;
  /** True when the referenced GTID is verified. */
  beneficiaryVerified?: boolean;
  /** True when QES is legally/contractually required for this instruction. */
  qesRequired?: boolean;
  /** True when the payer's QES confirmation is on record. */
  qesConfirmed?: boolean;
  /** Milestone/trigger reference + its authoritative confirmation. */
  trigger?: {
    milestoneType?: string;
    confirmed?: boolean;
    source?: string; // e.g. "carrier", "port", "bank"
  };
  /** Settlement state of the leg. */
  status?: string; // e.g. PENDING | DISPATCHED | SETTLED | UNKNOWN | FROZEN
  /** Finality evidence class when present (pain.002, camt.054, gpi, statement). */
  finalityEvidence?: string | null;
}

export interface Phase6GateInput {
  ustn?: string;
  /** Request UUID / object id when the trade is not yet locked. */
  requestId?: string;
  /** Payer mandate state (G6U1). */
  mandate?: {
    active?: boolean;
    scope?: string | null;
    expiresAt?: string | null;
    revoked?: boolean;
    /** GI-05 operating model: "BANK_HOSTED" | "LICENSED_PARTNER" | "SPECIFIC_AUTHORIZATION" | null */
    operatingModel?: string | null;
    payerGtid?: string | null;
    beneficiaryGtid?: string | null;
    entityJurisdiction?: string | null;
  };
  legs?: PaymentLegView[];
  /** Dispute freeze state (G6U7): frozen leg ids on this USTN. */
  frozenLegIds?: string[];
  /** Closure eligibility request (G6U6). */
  closureEligibility?: boolean;
  /** Reconciliation summary (G6U6). */
  reconciliation?: {
    allLegsSettled?: boolean;
    reconciled?: boolean;
    awaitingReview?: number;
  };
  /** Regulatory reporting requirements (G6U8). */
  regulatoryReports?: {
    required?: boolean;
    generated?: boolean;
    jurisdictions?: string[];
  };
  /** Bank health snapshot (G6U9). */
  bankHealth?: {
    current?: boolean;
    checkedAt?: string | null;
    fallbackAvailable?: boolean;
  };
}

export interface Phase6GateMerged {
  verdict: GateVerdict;
  conditions: string[];
  gates: SettlementGateResult[];
}

// ============ Helpers ============

function allow(gateId: string): SettlementGateResult {
  return { gateId, verdict: "ALLOW", conditions: [] };
}

function conditional(gateId: string, ...conditions: string[]): SettlementGateResult {
  return { gateId, verdict: "CONDITIONAL", conditions: conditions.filter(Boolean) };
}

function deny(gateId: string, ...conditions: string[]): SettlementGateResult {
  return { gateId, verdict: "DENY", conditions: conditions.filter(Boolean) };
}

function warn(gateId: string, ...conditions: string[]): SettlementGateResult {
  // G6U8's failure action is a Warning (reporting queue escalated) — mapped
  // to CONDITIONAL with an explicit "warning" prefix in the condition text.
  return { gateId, verdict: "CONDITIONAL", conditions: conditions.filter(Boolean).map(c => `Warning — ${c}`) };
}

// ============ Individual gates ============

// G6U1: Mandate scope — rail + GI-05 operating model enabled for this payer,
// beneficiary, entity and jurisdiction; payer mandate/consent is effective,
// scoped and unrevoked.
export function validateG6U1(input: Phase6GateInput): SettlementGateResult {
  const m = input.mandate;
  if (!m) {
    return conditional("G6U1", "Bank mandate missing or expired. Re-authorize required before dispatch.");
  }
  const problems: string[] = [];
  if (m.revoked) problems.push("Payer mandate is revoked.");
  if (m.active === false) problems.push("Payer mandate is not active.");
  if (m.expiresAt && new Date(m.expiresAt).getTime() <= Date.now()) {
    problems.push(`Payer mandate expired at ${m.expiresAt}.`);
  }
  if (!m.scope) problems.push("Payer mandate scope is not recorded.");
  if (!m.operatingModel) {
    problems.push("GI-05 operating model not established for this payer/beneficiary/entity/jurisdiction.");
  }
  if (problems.length === 0) return allow("G6U1");
  return conditional("G6U1", "Bank mandate missing or expired. Re-authorize required before dispatch.", ...problems);
}

// G6U2: Every payment leg references an accepted commercial
// mandate obligation/quote and verified beneficiary; identity = Request
// UUID/object IDs before lock and USTN after lock; QES only where legally or
// contractually required.
export function validateG6U2(input: Phase6GateInput): SettlementGateResult {
  const legs = input.legs || [];
  const problems: string[] = [];
  let qesBlocking = false;
  for (const leg of legs) {
    const id = leg.legId || "unnamed leg";
    if (!leg.obligationRef) problems.push(`Leg ${id} references no accepted obligation/quote.`);
    if (!leg.beneficiaryGtid) problems.push(`Leg ${id} has no beneficiary GTID.`);
    else if (leg.beneficiaryVerified === false) problems.push(`Leg ${id} beneficiary is not verified.`);
    if (!leg.tradeIdentity && !input.ustn && !input.requestId) {
      problems.push(`Leg ${id} carries no phase-appropriate trade identity (Request UUID/object id or USTN).`);
    }
    if (leg.qesRequired && !leg.qesConfirmed) {
      qesBlocking = true;
      problems.push(`Leg ${id} requires QES confirmation that is not on record.`);
    }
  }
  if (problems.length === 0) return allow("G6U2");
  if (qesBlocking) {
    return deny("G6U2", "Dispatch blocked until QES confirmation.", ...problems);
  }
  return conditional("G6U2", ...problems);
}

// G6U3: Every leg references an accepted quote/obligation linked to a
// verified GTID and the phase-appropriate trade identity.
export function validateG6U3(input: Phase6GateInput): SettlementGateResult {
  const legs = input.legs || [];
  const unquoted = legs.filter(l => !l.obligationRef || !l.tradeIdentity);
  if (unquoted.length > 0) {
    return conditional(
      "G6U3",
      "Unquoted legs rejected from manifest.",
      ...unquoted.map(l => `Leg ${l.legId || "unnamed"} lacks an accepted quote/obligation linked to the trade identity.`),
    );
  }
  return allow("G6U3");
}

// G6U4: Contractual trigger confirmed by the designated authoritative source
// and applicable evidence policy before the payment leg can proceed.
export function validateG6U4(input: Phase6GateInput): SettlementGateResult {
  const legs = input.legs || [];
  const unconfirmed = legs.filter(l => l.trigger && l.trigger.confirmed === false);
  if (unconfirmed.length > 0) {
    return conditional(
      "G6U4",
      "Contractual trigger not confirmed by the designated authoritative source — degraded to human verification; leg held.",
      ...unconfirmed.map(l => `Leg ${l.legId || "unnamed"} trigger (${l.trigger?.milestoneType || "—"}) awaits ${l.trigger?.source || "authoritative"} confirmation.`),
    );
  }
  return allow("G6U4");
}

// G6U5: Bank/provider/rail finality evidence authenticated and matched to the
// payment leg under the active Jurisdiction Pack.
export function validateG6U5(input: Phase6GateInput): SettlementGateResult {
  const legs = input.legs || [];
  const unknown = legs.filter(l => l.status === "UNKNOWN" || (l.status === "DISPATCHED" && !l.finalityEvidence));
  if (unknown.length > 0) {
    return conditional(
      "G6U5",
      "UNKNOWN state preserved; reconciliation required.",
      ...unknown.map(l => `Leg ${l.legId || "unnamed"} has no authenticated finality evidence (pain.002/camt.054/gpi/statement) matched under the active Jurisdiction Pack.`),
    );
  }
  return allow("G6U5");
}

// G6U6: All legs SETTLED and reconciled before closure eligibility.
export function validateG6U6(input: Phase6GateInput): SettlementGateResult {
  if (!input.closureEligibility) return allow("G6U6"); // not a closure request
  const r = input.reconciliation;
  const legs = input.legs || [];
  const open = legs.filter(l => l.status !== "SETTLED");
  const problems: string[] = [];
  if (open.length > 0) problems.push(`${open.length} leg(s) not SETTLED.`);
  if (r && r.allLegsSettled === false) problems.push("Reconciliation reports unsettled legs.");
  if (r && r.reconciled === false) problems.push("Reconciliation not complete.");
  if (typeof r?.awaitingReview === "number" && r.awaitingReview > 0) {
    problems.push(`${r.awaitingReview} item(s) below the 95% auto-reconcile confidence awaiting review.`);
  }
  if (problems.length === 0) return allow("G6U6");
  return conditional("G6U6", "Closure blocked.", ...problems);
}

// G6U7: No active dispute freeze on the USTN legs.
export function validateG6U7(input: Phase6GateInput): SettlementGateResult {
  const frozen = input.frozenLegIds || [];
  if (frozen.length > 0) {
    return deny("G6U7", "Pending legs suspended.", `Active dispute freeze on ${frozen.length} leg(s): ${frozen.slice(0, 5).join(", ")}${frozen.length > 5 ? "…" : ""}.`);
  }
  return allow("G6U7");
}

// G6U8: Jurisdiction-specific regulatory reports generated only where
// required for this entity, transaction, rail and corridor.
export function validateG6U8(input: Phase6GateInput): SettlementGateResult {
  const rr = input.regulatoryReports;
  if (!rr || !rr.required) return allow("G6U8");
  if (!rr.generated) {
    return warn("G6U8", `Regulatory report(s) required for ${(rr.jurisdictions || []).join(", ") || "this corridor"} not yet generated — reporting queue escalated. Submission is performed by the legally responsible institution or authorized representative.`);
  }
  return allow("G6U8");
}

// G6U9: Bank health check current for every dispatch.
export function validateG6U9(input: Phase6GateInput): SettlementGateResult {
  const bh = input.bankHealth;
  if (!bh) return allow("G6U9");
  if (bh.current) return allow("G6U9");
  if (bh.fallbackAvailable) {
    return conditional("G6U9", "Bank health check not current — fallback to bank statement reconciliation.");
  }
  return conditional("G6U9", "Bank health check not current and no statement-reconciliation fallback is available — refresh the health check before dispatch.");
}

// ============ Merged validation ============

function mergeVerdicts(gates: SettlementGateResult[]): Phase6GateMerged {
  let verdict: GateVerdict = "ALLOW";
  for (const g of gates) {
    if (g.verdict === "DENY") { verdict = "DENY"; break; }
    if (g.verdict === "CONDITIONAL") verdict = "CONDITIONAL";
  }
  const conditions = gates.flatMap(g => g.verdict === "ALLOW" ? [] : g.conditions);
  return { verdict, conditions, gates };
}

/** Run all Phase 6 settlement gates (G6U1–G6U9) and merge the verdict. */
export function validatePhase6Gates(input: Phase6GateInput): Phase6GateMerged {
  const gates: SettlementGateResult[] = [
    validateG6U1(input),
    validateG6U2(input),
    validateG6U3(input),
    validateG6U4(input),
    validateG6U5(input),
    validateG6U6(input),
    validateG6U7(input),
    validateG6U8(input),
    validateG6U9(input),
  ];
  return mergeVerdicts(gates);
}

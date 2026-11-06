// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — ACI Envelope Workflow States (Corrective remediation C-03 + Amendment 1)
// ═══════════════════════════════════════════════════════════════════════════════
// Payment confirmation must not automatically authorize customs-document
// submission. The workflow below separates commercial payment state from
// customs-document state and requires an explicit, evidence-supported
// transition between every state (no time-based or assumed advancement).
//
// States beyond ACI_ENVELOPE_PREPARED depend on provider-confirmed operations
// (relayed_transaction.hash signing flow; exact ACI send endpoint) that are
// BLOCKED pending written CargoX confirmation — they exist in the model so the
// state machine is complete, but no executable path advances into them in this
// corrective sprint.
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Canonical ACI workflow states (Prompt v1.1.1 C-03 + Amendment 1).
 *
 * `UNKNOWN/RECONCILIATION_REQUIRED` is used whenever a potentially
 * state-changing external request may have been accepted but SGTX cannot
 * establish its actual provider outcome (timeout after envelope-creation,
 * connection loss after signing/send, lost provider response, uncertain
 * webhook delivery, conflicting provider responses).
 */
export const ACI_WORKFLOW_STATES = [
  "DRAFT",
  "ACID_PENDING",
  "ACID_RECEIVED",
  "ACI_DOCUMENTS_VALIDATED",
  "ACI_ENVELOPE_PREPARATION_PENDING",
  "ACI_ENVELOPE_PREPARED",
  "AWAITING_AUTHORIZED_SIGNATURE",
  "SIGNATURE_SUBMITTED",
  "SIGNATURE_VERIFIED",
  "ACI_SEND_PENDING",
  "ACI_SENT",
  "CARGOX_ACCEPTED",
  "CARGOX_REJECTED",
  "NAFEZA_IMPORTER_REVIEW_PENDING",
  "NAFEZA_DECLARATION_SUBMITTED",
  "CUSTOMS_OUTCOME_PENDING",
  "CUSTOMS_OUTCOME_CONFIRMED",
  "UNKNOWN/RECONCILIATION_REQUIRED",
  "FAILED",
  "CANCELLED",
] as const;

export type AciWorkflowState = (typeof ACI_WORKFLOW_STATES)[number];

/** Amendment 1 sentinel state (importable for guards/tests). */
export const UNKNOWN_RECONCILIATION_REQUIRED: AciWorkflowState = "UNKNOWN/RECONCILIATION_REQUIRED";

/**
 * Evidence-supported transitions ONLY.
 *
 * Rules encoded here (Amendment 1 + C-03 "do not automatically advance"):
 *   - No transition fires because time elapsed.
 *   - From UNKNOWN/RECONCILIATION_REQUIRED the ONLY exits are:
 *       • a reconciliation outcome grounded in provider records
 *         (→ the verified terminal/next state), or
 *       • FAILED (authorized recovery decision to abandon).
 *     There is NO retry edge — "never blindly repeat an operation that may
 *     already have succeeded".
 *   - AWAITING_AUTHORIZED_SIGNATURE can only be entered from
 *     ACI_ENVELOPE_PREPARED, and only left via an authorized signer action —
 *     never by a payment event.
 */
const TRANSITIONS: Record<AciWorkflowState, readonly AciWorkflowState[]> = {
  DRAFT: ["ACID_PENDING", "CANCELLED"],
  ACID_PENDING: ["ACID_RECEIVED", "CANCELLED", "FAILED"],
  ACID_RECEIVED: ["ACI_DOCUMENTS_VALIDATED", "FAILED", "CANCELLED"],
  ACI_DOCUMENTS_VALIDATED: ["ACI_ENVELOPE_PREPARATION_PENDING", "FAILED", "CANCELLED"],
  ACI_ENVELOPE_PREPARATION_PENDING: ["ACI_ENVELOPE_PREPARED", "UNKNOWN/RECONCILIATION_REQUIRED", "FAILED", "CANCELLED"],
  ACI_ENVELOPE_PREPARED: ["AWAITING_AUTHORIZED_SIGNATURE", "FAILED", "CANCELLED"],
  // Signing submission itself is BLOCKED pending the provider-confirmed signing
  // mechanism; the edge exists for the authorized human-signing flow only.
  AWAITING_AUTHORIZED_SIGNATURE: ["SIGNATURE_SUBMITTED", "CANCELLED", "FAILED"],
  SIGNATURE_SUBMITTED: ["SIGNATURE_VERIFIED", "UNKNOWN/RECONCILIATION_REQUIRED", "FAILED"],
  SIGNATURE_VERIFIED: ["ACI_SEND_PENDING", "FAILED", "CANCELLED"],
  ACI_SEND_PENDING: ["ACI_SENT", "UNKNOWN/RECONCILIATION_REQUIRED", "FAILED"],
  ACI_SENT: ["CARGOX_ACCEPTED", "CARGOX_REJECTED", "UNKNOWN/RECONCILIATION_REQUIRED"],
  CARGOX_ACCEPTED: ["NAFEZA_IMPORTER_REVIEW_PENDING", "UNKNOWN/RECONCILIATION_REQUIRED"],
  CARGOX_REJECTED: ["FAILED"],
  // NAFEZA states are external-process visibility ONLY — SGTX does not file the
  // import declaration; the Egyptian importer operates in NAFEZA.
  NAFEZA_IMPORTER_REVIEW_PENDING: ["NAFEZA_DECLARATION_SUBMITTED", "CUSTOMS_OUTCOME_PENDING"],
  NAFEZA_DECLARATION_SUBMITTED: ["CUSTOMS_OUTCOME_PENDING", "CUSTOMS_OUTCOME_CONFIRMED"],
  CUSTOMS_OUTCOME_PENDING: ["CUSTOMS_OUTCOME_CONFIRMED", "FAILED"],
  CUSTOMS_OUTCOME_CONFIRMED: [],
  // Amendment 1: reconciliation-exit or authorized abandonment ONLY — no blind retry.
  "UNKNOWN/RECONCILIATION_REQUIRED": [
    "ACI_ENVELOPE_PREPARED", // reconciliation proved the create never landed
    "ACI_SENT", // reconciliation proved the send landed
    "CARGOX_ACCEPTED", // reconciliation fetched authoritative provider record
    "CARGOX_REJECTED",
    "SIGNATURE_VERIFIED",
    "FAILED", // authorized recovery decision to abandon
  ],
  FAILED: [],
  CANCELLED: [],
};

export function isAciWorkflowState(value: unknown): value is AciWorkflowState {
  return typeof value === "string" && (ACI_WORKFLOW_STATES as readonly string[]).includes(value);
}

/**
 * Check whether a transition is supported by the state machine. Callers must
 * additionally attach the evidence for the transition (provider record,
 * authorized signer action, reconciliation decision) — this function only
 * prevents structurally unsupported jumps (e.g. payment → CARGOX_ACCEPTED).
 */
export function isSupportedTransition(from: AciWorkflowState, to: AciWorkflowState): boolean {
  const edges = TRANSITIONS[from];
  return Array.isArray(edges) && edges.includes(to);
}

/**
 * Evidence kinds that can justify a transition. A payment event is deliberately
 * NOT a valid evidence kind for any customs-document state transition (C-03.1,
 * C-04.7): payment confirmation is commercial state only.
 */
export type AciTransitionEvidence =
  | "AUTHORIZED_SOURCE_ACID_INTAKE"
  | "DOCUMENT_VALIDATION_REPORT"
  | "PROVIDER_ENVELOPE_CREATE_RESPONSE"
  | "AUTHORIZED_SIGNER_ACTION"
  | "PROVIDER_CONFIRMED_SEND"
  | "PROVIDER_AUTHORITATIVE_RECORD" // reconciliation fetch of provider state
  | "AUTHORIZED_RECOVERY_DECISION"
  | "OPERATOR_CANCELLATION";

export const PAYMENT_EVENT_IS_NOT_ACI_EVIDENCE = true as const;

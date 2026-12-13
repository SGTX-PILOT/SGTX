// ═════════════════════════════════════════════════════════════════════════════
// SGTX canonical state machines (Blueprint §4.2)
// State families are SEPARATE by design. Never collapse them into one status.
// ═════════════════════════════════════════════════════════════════════════════

export const TRADE_CASE_STATES = [
  'DRAFT', 'PROPOSED', 'ACCEPTED', 'ACTIVE', 'EXCEPTION', 'COMPLETED', 'CLOSED', 'CANCELLED',
] as const

export const DOCUMENT_STATES = [
  'DRAFT', 'ISSUED', 'SUBMITTED', 'SOURCE_CONFIRMED', 'SUPERSEDED', 'WITHDRAWN', 'DISPUTED',
] as const

export const OBLIGATION_STATES = [
  'OPEN', 'DUE', 'EVIDENCE_PENDING', 'REVIEW_REQUIRED', 'SATISFIED_RECORDED', 'DISPUTED',
  'WAIVED_BY_AUTHORITY', 'CANCELLED_BY_AUTHORITY',
] as const

export const SERVICE_ENGAGEMENT_STATES = [
  'INVITED', 'ACCEPTED', 'QUOTED', 'ACCEPTED_SCOPE', 'IN_PROGRESS', 'REPORT_ISSUED', 'DISPUTED', 'COMPLETED',
] as const

export const PAYABLE_GROUP_STATES = [
  'DRAFT', 'VALIDATED', 'READY_FOR_PROVIDER_HANDOFF', 'HANDOFF_OPENED',
  'PROVIDER_REFERENCE_LINKED', 'REVIEW_REQUIRED', 'CLOSED',
] as const

export const EXCEPTION_STATES = [
  'OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'RESPONSE_RECEIVED', 'RESOLUTION_PROPOSED',
  'ACCEPTED_BY_AUTHORITY', 'CLOSED',
] as const

// §14.5 payment-state mapping — SGTX-side financial obligation status
export const PAYMENT_STATES = [
  'PAYABLE_DRAFT', 'PAYABLE_VALIDATED', 'READY_FOR_HANDOFF', 'HANDOFF_OPENED',
  'PROVIDER_REFERENCE_LINKED', 'SOURCE_STATUS_RECEIVED', 'SETTLED_REPORTED',
  'REJECTED', 'RETURNED', 'RECONCILIATION_REQUIRED', 'UNKNOWN',
] as const

// §5.2.3 shipment milestone machine (ocean)
export const SHIPMENT_MILESTONES = [
  'INITIATED', 'FEE_QUOTED_AND_DISCLOSED', 'FEE_SOURCE_REPORTED_PAID', 'CUSTOMS_SUBMITTED',
  'BOOKED', 'LOADED', 'DEPARTED', 'IN_TRANSIT', 'ARRIVED', 'CUSTOMS_IMPORT', 'DELIVERED',
  'CLOSURE_EVIDENCE_COMPLETE', 'COMPLETED', 'CANCELLED',
] as const

export type TradeCaseState = (typeof TRADE_CASE_STATES)[number]
export type PayableGroupState = (typeof PAYABLE_GROUP_STATES)[number]
export type PaymentState = (typeof PAYMENT_STATES)[number]
export type ShipmentMilestone = (typeof SHIPMENT_MILESTONES)[number]

// Allowed transitions — the app consults this before any state mutation.
export const TRADE_CASE_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['PROPOSED', 'CANCELLED'],
  PROPOSED: ['ACCEPTED', 'CANCELLED', 'DRAFT'],
  ACCEPTED: ['ACTIVE', 'CANCELLED'],
  ACTIVE: ['EXCEPTION', 'COMPLETED', 'CLOSED', 'CANCELLED'],
  EXCEPTION: ['ACTIVE', 'COMPLETED', 'CLOSED'],
  COMPLETED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
}

export const SHIPMENT_MILESTONE_ORDER: readonly string[] = SHIPMENT_MILESTONES

export function canAdvanceMilestone(current: string, next: string): boolean {
  if (current === next) return true
  if (next === 'CANCELLED') return true
  const ci = SHIPMENT_MILESTONE_ORDER.indexOf(current)
  const ni = SHIPMENT_MILESTONE_ORDER.indexOf(next)
  return ci >= 0 && ni >= 0 && ni === ci + 1
}

// §14.5 mapping: source-native provider status → SGTX financial-obligation status.
// Each mapping records whether SGTX may label it FINAL (§25.11 6.7).
export const SOURCE_STATUS_MAP: Record<string, { sgtx: PaymentState; final: boolean; label: string }> = {
  received: { sgtx: 'SOURCE_STATUS_RECEIVED', final: false, label: 'Received by provider' },
  accepted: { sgtx: 'SOURCE_STATUS_RECEIVED', final: false, label: 'Accepted' },
  pending: { sgtx: 'SOURCE_STATUS_RECEIVED', final: false, label: 'Pending' },
  processing: { sgtx: 'SOURCE_STATUS_RECEIVED', final: false, label: 'Processing' },
  settled: { sgtx: 'SETTLED_REPORTED', final: true, label: 'Settled (source-reported)' },
  rejected: { sgtx: 'REJECTED', final: true, label: 'Rejected by provider' },
  returned: { sgtx: 'RETURNED', final: true, label: 'Returned' },
  reversed: { sgtx: 'RETURNED', final: true, label: 'Reversed' },
  unknown: { sgtx: 'UNKNOWN', final: false, label: 'Unknown — quarantined for review' },
}

// §13.9 route types
export const ROUTE_TYPES = ['BANK_LED', 'LICENSED_PSP_LED', 'MANUAL_EXTERNAL', 'NONE'] as const
export type RouteType = (typeof ROUTE_TYPES)[number]

// §10.2 finding codes (exact, deterministic)
export const FINDING_CODES = {
  INVOICE_CONTRACT_PARTY_MISMATCH: 'HIGH',
  PRICE_MISMATCH: 'HIGH',
  QUANTITY_MISMATCH: 'HIGH',
  PACKAGES_DO_NOT_RECONCILE: 'MEDIUM',
  NET_WEIGHT_MISMATCH: 'MEDIUM',
  QC_SCOPE_COVERAGE_GAP: 'LOW',
  DAMAGE_REPORTED: 'MEDIUM',
  TEST_PANEL_INCOMPLETE: 'HIGH',
  RESULT_EXCEEDS_LIMIT: 'HIGH',
  INSPECTION_SCOPE_MISMATCH: 'LOW',
  CONDITIONAL_ACTION_OPEN: 'MEDIUM',
  UNAUTHORIZED_SERVICE_CHARGE: 'HIGH',
  PROVIDER_INVOICE_VARIANCE: 'MEDIUM',
  SHIPMENT_REFERENCE_CONFLICT: 'MEDIUM',
  PAYMENT_INSTRUCTION_DOES_NOT_MATCH_AUTHORIZED_OBLIGATION: 'CRITICAL',
  BANK_STATUS_UNMATCHED: 'HIGH',
  PARTIAL_BATCH_OUTCOME: 'MEDIUM',
} as const

export type FindingCode = keyof typeof FINDING_CODES

// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — STATE-VECTOR EVENT SPINE (Cross-Portal Harmony Wiring)
// ═══════════════════════════════════════════════════════════════════════════════
// The 12-domain state-vector engine (§7) was built but NO portal action handler
// called it — so cross-portal transitions were visible as separate rows in each
// portal's slice, but the unified finalityClass / divergenceIndex /
// transactionHealth view stayed at F0 / PENDING for every USTN.
//
// This module is the event-spine bridge: it exposes transition helpers that
// lib/workflow/execution/gov/bank code calls when a domain-defining event
// occurs. Each helper calls updateStateDomain() which auto-creates the state
// vector and recomputes the derived metrics.
//
// Three highest-leverage transitions wired here (per COO/CTO audit P0):
//   1. onShipmentDelivered    → physicalOperational = COMPLETED
//   2. onCustomsCleared       → regulatory         = COMPLETED
//   3. onInvoiceSettled       → financial          = SETTLED
//
// All helpers are non-fatal — a state-vector update failure must NEVER break
// the parent business operation (the row write already succeeded).
// ═══════════════════════════════════════════════════════════════════════════════

import { updateStateDomain } from "@/lib/sgtx/state-vector";
import { logger } from "@/lib/sgtx/logger";

/**
 * Fire when a Shipment reaches the DELIVERED milestone (Phase 5 physical
 * execution complete). Updates the physicalOperational domain to COMPLETED.
 */
export async function onShipmentDelivered(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "physicalOperational",
      "COMPLETED",
      reason || "Shipment DELIVERED milestone reached (Phase 5 execution complete)",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onShipmentDelivered failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a CustomsDeclaration is CLEARED (Phase 6 clearance complete).
 * Updates the regulatory domain to COMPLETED.
 */
export async function onCustomsCleared(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "regulatory",
      "COMPLETED",
      reason || "CustomsDeclaration CLEARED (Phase 6 clearance complete)",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onCustomsCleared failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when an Invoice / settlement is SETTLED (Phase 8 settlement complete).
 * Updates the financial domain to SETTLED.
 */
export async function onInvoiceSettled(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "financial",
      "SETTLED",
      reason || "Invoice SETTLED (Phase 8 settlement complete)",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onInvoiceSettled failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a dispute is opened (Phase 8 dispute). Updates the dispute domain
 * to OPEN. (Bonus 4th transition — disputes are cross-portal.)
 */
export async function onDisputeOpened(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "dispute",
      "OPEN",
      reason || "Dispute filed",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onDisputeOpened failed (non-fatal)", { ustn, err: e?.message });
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// REC-2 (audit 2026-11-17) — WIRE THE REMAINING 9 STATE-VECTOR DOMAINS.
// The COO/CTO audit flagged that only 3 of 12 domains auto-advance
// (physicalOperational, regulatory, financial + bonus dispute). The other
// nine stayed PENDING forever, so the §9 finalityClass / divergenceIndex /
// transactionHealth view never reflected real trade progress. The helpers
// below complete the spine: every 12-domain transition now has a
// first-class trigger wired into its natural business event.
//
//   4.  onMilestoneConfirmed  → execution          = IN_PROGRESS / COMPLETED
//   5.  onContractSigned      → legal              = CONTRACTED
//   6.  onContractLocked      → legal              = LOCKED
//   7.  onBLIssued            → documentary       = COMPLETED
//   8.  onComplianceScreened  → compliance        = COMPLETED / FAILED
//   9.  onQuoteAccepted       → counterparty       = COMPLETED
//   10. onPaymentReconciled   → reconciliation     = COMPLETED
//   11. onExposureRecorded    → exposure           = RECORDED
//   12. onUstnClosed          → closure            = CLOSED
//
// All helpers share the same non-fatal contract as the first four: a
// state-vector update failure must NEVER break the parent business
// operation (the row write already succeeded).
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Fire when a trade milestone is confirmed (Phase 5 operational execution
 * advancing). Updates the execution domain: IN_PROGRESS for intermediate
 * milestones, COMPLETED for the DELIVERED terminal milestone (which the
 * physicalOperational domain tracks separately — execution stays the
 * workflow-progress clock).
 */
export async function onMilestoneConfirmed(ustn: string, milestone: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    const isTerminal = milestone === "DELIVERED" || milestone === "CUSTOMS_RELEASED";
    await updateStateDomain(
      ustn,
      "execution",
      isTerminal ? "COMPLETED" : "IN_PROGRESS",
      reason || `Milestone ${milestone} confirmed`,
    );
  } catch (e: any) {
    logger.warn("[event-spine] onMilestoneConfirmed failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a contract signature is recorded (Phase 3.10-3.13 QES signing).
 * Updates the legal domain to CONTRACTED.
 */
export async function onContractSigned(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "legal",
      "CONTRACTED",
      reason || "Contract signed (QES signature recorded)",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onContractSigned failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a contract is locked after signature (post-signature freeze).
 * Updates the legal domain to LOCKED — the strongest pre-closure legal state.
 */
export async function onContractLocked(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "legal",
      "LOCKED",
      reason || "Contract locked after signature",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onContractLocked failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a Bill of Lading is issued (Phase 6 core transport document).
 * Updates the documentary domain to COMPLETED — B/L is the anchor transport
 * document; LC / CoO / inspection docs land via their own events but the
 * domain reads COMPLETED once the B/L evidence chain exists.
 */
export async function onBLIssued(ustn: string, blNumber?: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "documentary",
      "COMPLETED",
      reason || `Bill of Lading issued${blNumber ? ` (${blNumber})` : ""}`,
    );
  } catch (e: any) {
    logger.warn("[event-spine] onBLIssued failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire after a compliance screening completes. Updates the compliance
 * domain to COMPLETED when the screen passes, FAILED when it blocks.
 */
export async function onComplianceScreened(ustn: string, passed: boolean, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "compliance",
      passed ? "COMPLETED" : "FAILED",
      reason || `Compliance screening ${passed ? "passed" : "blocked"}`,
    );
  } catch (e: any) {
    logger.warn("[event-spine] onComplianceScreened failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a counterparty accepts a quote (Phase 2 negotiation closed).
 * Updates the counterparty domain to COMPLETED — quote acceptance is the
 * strongest counterparty-engagement signal on the platform.
 */
export async function onQuoteAccepted(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "counterparty",
      "COMPLETED",
      reason || "Quote accepted by counterparty",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onQuoteAccepted failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a payment is reconciled against its invoice (Phase 8
 * settlement matched). Updates the reconciliation domain to COMPLETED.
 * Called alongside onInvoiceSettled (financial domain) — the two clocks are
 * orthogonal: financial tracks whether money moved, reconciliation tracks
 * whether the money matches the documents.
 */
export async function onPaymentReconciled(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "reconciliation",
      "COMPLETED",
      reason || "Payment reconciled against invoice",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onPaymentReconciled failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when a financing / guarantee exposure is recorded against the USTN
 * (financing pre-clearance approved, LC issued, guarantee posted). Updates
 * the exposure domain to RECORDED.
 */
export async function onExposureRecorded(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "exposure",
      "RECORDED",
      reason || "Financial exposure recorded against USTN",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onExposureRecorded failed (non-fatal)", { ustn, err: e?.message });
  }
}

/**
 * Fire when the USTN is closed (closure policy satisfied or
 * closed-with-open-dispute). Updates the closure domain to CLOSED.
 */
export async function onUstnClosed(ustn: string, reason?: string): Promise<void> {
  if (!ustn) return;
  try {
    await updateStateDomain(
      ustn,
      "closure",
      "CLOSED",
      reason || "USTN closed (closure policy satisfied)",
    );
  } catch (e: any) {
    logger.warn("[event-spine] onUstnClosed failed (non-fatal)", { ustn, err: e?.message });
  }
}

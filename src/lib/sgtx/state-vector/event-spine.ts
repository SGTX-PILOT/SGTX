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

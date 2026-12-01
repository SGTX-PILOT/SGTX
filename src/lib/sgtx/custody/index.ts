// @ts-nocheck
/**
 * SGTX — §7 Custody Transfer Engine
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §7 — "cargo custody and
 * equipment custody may transfer separately."
 *
 * One shipment may hand over GOODS custody at a terminal gate while the
 * CONTAINER (equipment) stays with the carrier for its return leg — those
 * are two independent chains. This engine records each handover as an
 * append-only CustodyTransfer row keyed by ustn + custodyType:
 *
 *   CUSTODY chains  (custodyType = "CARGO")      — who holds the goods
 *   EQUIPMENT chains (custodyType = "EQUIPMENT") — who holds the container/
 *                                                  trailer/VIN (equipmentRef
 *                                                  required)
 *
 * Each transfer carries EVIDENCE of provenance (§15 evidence sources):
 *   EIR | GATE_RECEIPT | TERMINAL_API | TELEMATICS | DRIVER_APP |
 *   OPERATOR | CARRIER
 *
 * Lifecycle per transfer:
 *   PENDING → CONFIRMED   (recordCustodyTransfer with confirm=true — the
 *                          recording party IS the evidence holder — or
 *                          confirmCustodyTransfer by the receiving party)
 *   PENDING|CONFIRMED → DISPUTED  (disputeCustodyTransfer with reason)
 *
 * The chain is ordered by createdAt asc; the CURRENT holder is the
 * toPartyGtid of the LAST CONFIRMED transfer of that custodyType.
 *
 * All DB writes are defensive (try/catch, never throw to caller). Every
 * failure returns { ok:false, reason, code } so routes can map status codes.
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Constants ============

/** The two custodies transfer SEPARATELY (§7). */
export const CUSTODY_TYPES: string[] = ["CARGO", "EQUIPMENT"];

/** §15 evidence sources that can prove a handover. */
export const EVIDENCE_TYPES: string[] = [
  "EIR",
  "GATE_RECEIPT",
  "TERMINAL_API",
  "TELEMATICS",
  "DRIVER_APP",
  "OPERATOR",
  "CARRIER",
];

export type CustodyType = "CARGO" | "EQUIPMENT";
export type EvidenceType =
  | "EIR"
  | "GATE_RECEIPT"
  | "TERMINAL_API"
  | "TELEMATICS"
  | "DRIVER_APP"
  | "OPERATOR"
  | "CARRIER";
export type CustodyState = "PENDING" | "CONFIRMED" | "DISPUTED";

// ============ Types ============

export interface RecordCustodyTransferInput {
  ustn: string;
  custodyType: string;
  equipmentRef?: string;
  fromPartyGtid: string;
  toPartyGtid: string;
  fromRole?: string;
  toRole?: string;
  transferPoint?: string;
  evidenceType: string;
  evidenceRef?: string;
  transportOrderId?: string;
  tripId?: string;
  legId?: string;
  eirId?: string;
  gateEventId?: string;
  actorGtid: string;
  /** true → record + confirm in one step (recording party IS the evidence holder). */
  confirm?: boolean;
  metadata?: Record<string, unknown>;
}

export interface CustodyTransferResult {
  ok: boolean;
  id?: string;
  custodyState?: CustodyState;
  custodyType?: CustodyType;
  reason?: string;
  code?: string;
}

export interface CustodyChain {
  ok: boolean;
  ustn?: string;
  chains?: Array<{
    custodyType: CustodyType;
    count: number;
    currentHolderGtid: string | null;
    transfers: Array<Record<string, unknown>>;
  }>;
  reason?: string;
  code?: string;
}

// ============ Internal helpers ============

/** Merge a key into a JSON metadata column without clobbering the rest. */
function mergeMetadata(existing: string | null | undefined, patch: Record<string, unknown>): string {
  let base: Record<string, unknown> = {};
  if (existing) {
    try {
      base = typeof existing === "object" ? (existing as any) : JSON.parse(existing);
    } catch {
      base = { raw: existing };
    }
  }
  return JSON.stringify({ ...base, ...patch });
}

// ============ Engine functions ============

/**
 * Record a custody handover (PENDING, or CONFIRMED when confirm=true — the
 * recording party IS the evidence holder, e.g. a terminal API push).
 */
export async function recordCustodyTransfer(
  input: RecordCustodyTransferInput
): Promise<CustodyTransferResult> {
  try {
    if (!input.ustn || !input.fromPartyGtid || !input.toPartyGtid || !input.actorGtid) {
      return {
        ok: false,
        code: "INVALID",
        reason: "ustn, fromPartyGtid, toPartyGtid, actorGtid required",
      };
    }

    const custodyType = String(input.custodyType || "").toUpperCase();
    if (!CUSTODY_TYPES.includes(custodyType)) {
      return {
        ok: false,
        code: "INVALID_CUSTODY_TYPE",
        reason: `custodyType must be one of ${CUSTODY_TYPES.join("|")}`,
      };
    }

    const evidenceType = String(input.evidenceType || "").toUpperCase();
    if (!EVIDENCE_TYPES.includes(evidenceType)) {
      return {
        ok: false,
        code: "INVALID_EVIDENCE_TYPE",
        reason: `evidenceType must be one of ${EVIDENCE_TYPES.join("|")}`,
      };
    }

    // Equipment custody is per physical unit — it must name the unit.
    if (custodyType === "EQUIPMENT" && !input.equipmentRef) {
      return {
        ok: false,
        code: "EQUIPMENT_REF_REQUIRED",
        reason: "equipmentRef is required when custodyType is EQUIPMENT (container/VIN/trailer)",
      };
    }

    const confirm = input.confirm === true;
    const transfer = await db.custodyTransfer.create({
      data: {
        ustn: String(input.ustn),
        custodyType,
        equipmentRef: custodyType === "EQUIPMENT" ? String(input.equipmentRef) : input.equipmentRef ?? null,
        fromPartyGtid: String(input.fromPartyGtid),
        toPartyGtid: String(input.toPartyGtid),
        fromRole: input.fromRole ?? null,
        toRole: input.toRole ?? null,
        transferPoint: input.transferPoint ?? null,
        evidenceType,
        evidenceRef: input.evidenceRef ?? null,
        custodyState: confirm ? "CONFIRMED" : "PENDING",
        transportOrderId: input.transportOrderId ?? null,
        tripId: input.tripId ?? null,
        legId: input.legId ?? null,
        eirId: input.eirId ?? null,
        gateEventId: input.gateEventId ?? null,
        actorGtid: String(input.actorGtid),
        confirmedAt: confirm ? new Date() : null,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
    logger.info("[custody] transfer recorded", {
      custodyTransferId: transfer.id,
      ustn: transfer.ustn,
      custodyType: transfer.custodyType,
      from: transfer.fromPartyGtid,
      to: transfer.toPartyGtid,
      evidenceType: transfer.evidenceType,
      state: transfer.custodyState,
    });
    return {
      ok: true,
      id: transfer.id,
      custodyState: transfer.custodyState as CustodyState,
      custodyType: transfer.custodyType as CustodyType,
    };
  } catch (e: any) {
    logger.error("[custody] recordCustodyTransfer failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** PENDING → CONFIRMED (the receiving party acknowledges the handover). */
export async function confirmCustodyTransfer(input: {
  id: string;
  actorGtid: string;
}): Promise<CustodyTransferResult> {
  try {
    if (!input.actorGtid) {
      return { ok: false, code: "INVALID", reason: "actorGtid required" };
    }
    const transfer = await db.custodyTransfer.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!transfer) return { ok: false, code: "NOT_FOUND", reason: "custody transfer not found" };
    if (transfer.custodyState !== "PENDING") {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot confirm a ${transfer.custodyState} transfer`,
      };
    }
    await db.custodyTransfer.update({
      where: { id: transfer.id },
      data: {
        custodyState: "CONFIRMED",
        confirmedAt: new Date(),
        metadata: mergeMetadata(transfer.metadata, {
          confirmedBy: String(input.actorGtid),
          confirmedAt: new Date().toISOString(),
        }),
      },
    });
    logger.info("[custody] transfer confirmed", { custodyTransferId: transfer.id, actorGtid: input.actorGtid });
    return {
      ok: true,
      id: transfer.id,
      custodyState: "CONFIRMED",
      custodyType: transfer.custodyType as CustodyType,
    };
  } catch (e: any) {
    logger.error("[custody] confirmCustodyTransfer failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** PENDING|CONFIRMED → DISPUTED (with reason, stamped disputedAt). */
export async function disputeCustodyTransfer(input: {
  id: string;
  reason: string;
}): Promise<CustodyTransferResult> {
  try {
    if (!input.reason) {
      return { ok: false, code: "INVALID", reason: "dispute reason required" };
    }
    const transfer = await db.custodyTransfer.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!transfer) return { ok: false, code: "NOT_FOUND", reason: "custody transfer not found" };
    if (transfer.custodyState === "DISPUTED") {
      return { ok: false, code: "INVALID_TRANSITION", reason: "transfer already disputed" };
    }
    await db.custodyTransfer.update({
      where: { id: transfer.id },
      data: {
        custodyState: "DISPUTED",
        disputedAt: new Date(),
        disputeReason: String(input.reason),
      },
    });
    logger.warn("[custody] transfer disputed", {
      custodyTransferId: transfer.id,
      reason: input.reason,
    });
    return {
      ok: true,
      id: transfer.id,
      custodyState: "DISPUTED",
      custodyType: transfer.custodyType as CustodyType,
    };
  } catch (e: any) {
    logger.error("[custody] disputeCustodyTransfer failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * The ordered custody chain for a ustn (createdAt asc), with the computed
 * currentHolderGtid (toPartyGtid of the LAST CONFIRMED transfer). When no
 * custodyType is specified, CARGO and EQUIPMENT are returned as SEPARATE
 * chains — the two custodies transfer independently.
 */
export async function getCustodyChain(input: {
  ustn: string;
  custodyType?: string;
}): Promise<CustodyChain> {
  try {
    if (!input.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };

    let requested: string[] | null = null;
    if (input.custodyType) {
      const t = String(input.custodyType).toUpperCase();
      if (!CUSTODY_TYPES.includes(t)) {
        return {
          ok: false,
          code: "INVALID_CUSTODY_TYPE",
          reason: `custodyType must be one of ${CUSTODY_TYPES.join("|")}`,
        };
      }
      requested = [t];
    }

    const where: Record<string, unknown> = { ustn: String(input.ustn) };
    if (requested) where.custodyType = requested[0];
    const transfers = await db.custodyTransfer
      .findMany({ where, orderBy: { createdAt: "asc" } })
      .catch(() => []);

    const parseJson = (s: unknown): unknown => {
      if (typeof s !== "string" || !s) return s ?? null;
      try {
        return JSON.parse(s);
      } catch {
        return s;
      }
    };
    const serialize = (t: any): Record<string, unknown> => ({
      id: t.id,
      ustn: t.ustn,
      custodyType: t.custodyType,
      equipmentRef: t.equipmentRef,
      fromPartyGtid: t.fromPartyGtid,
      toPartyGtid: t.toPartyGtid,
      fromRole: t.fromRole,
      toRole: t.toRole,
      transferPoint: t.transferPoint,
      evidenceType: t.evidenceType,
      evidenceRef: t.evidenceRef,
      custodyState: t.custodyState,
      transportOrderId: t.transportOrderId,
      tripId: t.tripId,
      legId: t.legId,
      eirId: t.eirId,
      gateEventId: t.gateEventId,
      actorGtid: t.actorGtid,
      confirmedAt: t.confirmedAt?.toISOString() ?? null,
      disputedAt: t.disputedAt?.toISOString() ?? null,
      disputeReason: t.disputeReason,
      metadata: parseJson(t.metadata),
      createdAt: t.createdAt?.toISOString() ?? null,
    });

    const types = requested ?? ["CARGO", "EQUIPMENT"];
    const chains = types.map((type) => {
      const ofType = (transfers || []).filter((t: any) => t.custodyType === type);
      // Current holder = toPartyGtid of the LAST CONFIRMED transfer.
      const lastConfirmed = [...ofType]
        .reverse()
        .find((t: any) => t.custodyState === "CONFIRMED");
      return {
        custodyType: type as CustodyType,
        count: ofType.length,
        currentHolderGtid: lastConfirmed ? lastConfirmed.toPartyGtid : null,
        transfers: ofType.map(serialize),
      };
    });

    return { ok: true, ustn: String(input.ustn), chains };
  } catch (e: any) {
    logger.error("[custody] getCustodyChain failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

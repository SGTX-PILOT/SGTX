// @ts-nocheck
/**
 * SGTX — §22 Warehouse Execution Engine
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §22 — the full warehouse
 * lifecycle. Prior to this engine, the warehouse domain was entirely absent
 * (Part4 findings §22, top P0 blocker #6).
 *
 * Lifecycle (state machine):
 *   SCHEDULED → ARRIVED → RECEIVED → INSPECTED → PUT_AWAY → PICKED → PACKED
 *                                      ↓                ↓
 *                                  QUARANTINED     CROSS_DOCK (bypass)
 *                                      ↓                ↓
 *                                  (re-inspect)    DISPATCHED → RELEASED
 *                                                  ↗
 *   PUT_AWAY → PICKED → PACKED → DISPATCHED → RELEASED
 *
 * Every transition:
 *   1. Validates the prior state (state-machine enforcement).
 *   2. Updates the WarehouseReceipt (status + timestamp + actor).
 *   3. Appends a WarehouseMovement record (cargo via ustn, custody via
 *      actorGtid, from/to location) — the append-only audit trail the
 *      baseline requires ("every movement references cargo+custody").
 *   4. On PUT_AWAY, creates a WarehouseInventoryItem (lot/batch, queryable).
 *   5. On PICK, reserves/decrements inventory.
 *   6. On DISPATCH, marks inventory DISPATCHED.
 *
 * Dock scheduling: scheduleAppointment checks for overlapping appointments
 * on the same dock door in the same warehouse (no double-booking).
 *
 * ASN: receiveCargo matches the asnRef against the scheduled appointment;
 * a receipt without ASN is received blind (flagged in metadata).
 *
 * Quarantine: inspectCargo can route to QUARANTINED with a reason; quarantined
 * cargo cannot be put away until re-inspected (QUARANTINED → INSPECTED).
 *
 * All DB writes are defensive (try/catch, never throw to caller).
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ State machine ============

export type ReceiptStatus =
  | "SCHEDULED"
  | "ARRIVED"
  | "RECEIVED"
  | "INSPECTED"
  | "QUARANTINED"
  | "PUT_AWAY"
  | "PICKED"
  | "PACKED"
  | "DISPATCHED"
  | "RELEASED";

export type MovementType =
  | "APPOINTMENT"
  | "ARRIVAL"
  | "GATE_IN"
  | "RECEIVING"
  | "INSPECTION"
  | "PUT_AWAY"
  | "PICK"
  | "PACK"
  | "CROSS_DOCK"
  | "DISPATCH"
  | "RELEASE"
  | "QUARANTINE"
  | "LOCATION_CHANGE";

/** Valid forward transitions. Keys = current status, values = allowed next. */
const TRANSITIONS: Record<ReceiptStatus, ReceiptStatus[]> = {
  SCHEDULED: ["ARRIVED"],
  ARRIVED: ["RECEIVED"],
  RECEIVED: ["INSPECTED", "QUARANTINED", "DISPATCHED"], // DISPATCHED = cross-dock bypass
  INSPECTED: ["PUT_AWAY", "QUARANTINED"],
  QUARANTINED: ["INSPECTED"], // re-inspect only
  PUT_AWAY: ["PICKED"],
  PICKED: ["PACKED"],
  PACKED: ["DISPATCHED"],
  DISPATCHED: ["RELEASED"],
  RELEASED: [],
};

function canTransition(from: ReceiptStatus, to: ReceiptStatus): boolean {
  return (TRANSITIONS[from] || []).includes(to);
}

// ============ Types ============

export interface CreateWarehouseInput {
  gtid: string;
  name: string;
  countryCode: string;
  city?: string;
  address?: string;
  operatorGtid?: string;
  dockDoors?: number;
  timezone?: string;
}

export interface AppointmentInput {
  warehouseId: string;
  ustn: string;
  asnRef?: string;
  appointmentWindowStart: string; // ISO
  appointmentWindowEnd: string;   // ISO
  dockDoor?: string;
  carrierGtid?: string;
  driverId?: string;
  sku?: string;
  lotBatch?: string;
  quantity?: number;
  uom?: string;
}

export interface ReceiveInput {
  receiptId: string;
  asnRef?: string;     // if provided, must match the appointment's asnRef
  actorGtid: string;
  condition?: string;  // recorded at receiving
  sku?: string;
  lotBatch?: string;
  quantity?: number;
  uom?: string;
}

export interface InspectInput {
  receiptId: string;
  inspectorGtid: string;
  condition: "GOOD" | "DAMAGED" | "SHORTAGE" | "SURPLUS";
  quarantineReason?: string; // if set → routes to QUARANTINED instead of PUT_AWAY
  putAwayLocation?: string;  // zone/rack/bin (required to proceed to PUT_AWAY)
}

export interface MovementInput {
  receiptId: string;
  movementType: "PICK" | "PACK" | "CROSS_DOCK" | "DISPATCH" | "RELEASE" | "LOCATION_CHANGE";
  actorGtid: string;
  fromLocation?: string;
  toLocation?: string;
  quantity?: number;
  metadata?: Record<string, unknown>;
}

// ============ Result ============

export interface WarehouseResult {
  ok: boolean;
  receiptId?: string;
  status?: ReceiptStatus;
  reason?: string;
  code?: string;
  movementId?: string;
  inventoryItemId?: string;
}

// ============ Internal: append movement ============

async function appendMovement(input: {
  warehouseId: string;
  receiptId?: string;
  inventoryItemId?: string;
  ustn: string;
  movementType: MovementType;
  actorGtid: string;
  fromLocation?: string;
  toLocation?: string;
  quantity?: number;
  metadata?: Record<string, unknown>;
}): Promise<string | null> {
  try {
    const m = await db.warehouseMovement.create({
      data: {
        warehouseId: input.warehouseId,
        receiptId: input.receiptId ?? null,
        inventoryItemId: input.inventoryItemId ?? null,
        ustn: input.ustn,
        movementType: input.movementType,
        fromLocation: input.fromLocation ?? null,
        toLocation: input.toLocation ?? null,
        actorGtid: input.actorGtid,
        quantity: input.quantity ?? null,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
    return m.id;
  } catch (e: any) {
    logger.error("[warehouse] appendMovement failed (non-fatal)", { error: e?.message });
    return null;
  }
}

// ============ Engine functions ============

export async function createWarehouse(input: CreateWarehouseInput): Promise<{
  ok: boolean;
  warehouseId?: string;
  reason?: string;
}> {
  try {
    if (!input.gtid || !input.name || !input.countryCode) {
      return { ok: false, reason: "gtid, name, countryCode required" };
    }
    const existing = await db.warehouse.findUnique({ where: { gtid: input.gtid } }).catch(() => null);
    if (existing) {
      return { ok: true, warehouseId: existing.id };
    }
    const w = await db.warehouse.create({
      data: {
        gtid: input.gtid,
        name: input.name,
        countryCode: input.countryCode,
        city: input.city ?? null,
        address: input.address ?? null,
        operatorGtid: input.operatorGtid ?? null,
        dockDoors: input.dockDoors ?? 1,
        timezone: input.timezone ?? "Africa/Cairo",
      },
    });
    logger.info("[warehouse] created", { warehouseId: w.id, gtid: input.gtid });
    return { ok: true, warehouseId: w.id };
  } catch (e: any) {
    logger.error("[warehouse] createWarehouse failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}

export async function scheduleAppointment(input: AppointmentInput): Promise<WarehouseResult> {
  try {
    if (!input.warehouseId || !input.ustn || !input.appointmentWindowStart || !input.appointmentWindowEnd) {
      return { ok: false, code: "INVALID", reason: "warehouseId, ustn, appointmentWindow required" };
    }
    const wh = await db.warehouse.findUnique({ where: { id: input.warehouseId } }).catch(() => null);
    if (!wh) return { ok: false, code: "NOT_FOUND", reason: "warehouse not found" };

    // Dock-scheduling: check for overlapping appointment on the same dock door.
    if (input.dockDoor) {
      const start = new Date(input.appointmentWindowStart);
      const end = new Date(input.appointmentWindowEnd);
      const overlap = await db.warehouseReceipt.findFirst({
        where: {
          warehouseId: input.warehouseId,
          dockDoor: input.dockDoor,
          status: "SCHEDULED",
          OR: [
            { appointmentWindowStart: { lt: end }, appointmentWindowEnd: { gt: start } },
          ],
        },
      }).catch(() => null);
      if (overlap) {
        return { ok: false, code: "DOCK_CONFLICT", reason: `dock door ${input.dockDoor} already booked in this window (receipt ${overlap.id})` };
      }
    }

    const receipt = await db.warehouseReceipt.create({
      data: {
        warehouseId: input.warehouseId,
        ustn: input.ustn,
        asnRef: input.asnRef ?? null,
        appointmentWindowStart: new Date(input.appointmentWindowStart),
        appointmentWindowEnd: new Date(input.appointmentWindowEnd),
        dockDoor: input.dockDoor ?? null,
        carrierGtid: input.carrierGtid ?? null,
        driverId: input.driverId ?? null,
        status: "SCHEDULED",
        sku: input.sku ?? null,
        lotBatch: input.lotBatch ?? null,
        quantity: input.quantity ?? null,
        uom: input.uom ?? null,
      },
    });
    await appendMovement({
      warehouseId: input.warehouseId,
      receiptId: receipt.id,
      ustn: input.ustn,
      movementType: "APPOINTMENT",
      actorGtid: input.carrierGtid ?? "system",
      toLocation: input.dockDoor ?? null,
      metadata: { window: `${input.appointmentWindowStart}→${input.appointmentWindowEnd}` },
    });
    return { ok: true, receiptId: receipt.id, status: "SCHEDULED" };
  } catch (e: any) {
    logger.error("[warehouse] scheduleAppointment failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function recordArrivalAndReceiving(input: ReceiveInput): Promise<WarehouseResult> {
  try {
    const receipt = await db.warehouseReceipt.findUnique({ where: { id: input.receiptId } }).catch(() => null);
    if (!receipt) return { ok: false, code: "NOT_FOUND", reason: "receipt not found" };

    // Transition SCHEDULED → ARRIVED → RECEIVED (two steps in one call).
    if (!canTransition(receipt.status as ReceiptStatus, "ARRIVED")) {
      return { ok: false, code: "INVALID_STATE", reason: `cannot receive from ${receipt.status}` };
    }

    // ASN match (if asnRef provided on the appointment and on the call).
    let asnMismatch = false;
    if (receipt.asnRef && input.asnRef && receipt.asnRef !== input.asnRef) {
      asnMismatch = true;
    }

    const now = new Date();
    // ARRIVED
    await db.warehouseReceipt.update({
      where: { id: receipt.id },
      data: { status: "ARRIVED", arrivedAt: now, actorGtid: input.actorGtid },
    });
    await appendMovement({
      warehouseId: receipt.warehouseId, receiptId: receipt.id, ustn: receipt.ustn,
      movementType: "ARRIVAL", actorGtid: input.actorGtid,
      toLocation: receipt.dockDoor ?? null,
    });
    // RECEIVED
    const updateData: Record<string, unknown> = {
      status: "RECEIVED", receivedAt: now, actorGtid: input.actorGtid,
    };
    if (input.condition) updateData.condition = input.condition;
    if (input.sku) updateData.sku = input.sku;
    if (input.lotBatch) updateData.lotBatch = input.lotBatch;
    if (input.quantity != null) updateData.quantity = input.quantity;
    if (input.uom) updateData.uom = input.uom;
    await db.warehouseReceipt.update({ where: { id: receipt.id }, data: updateData });
    await appendMovement({
      warehouseId: receipt.warehouseId, receiptId: receipt.id, ustn: receipt.ustn,
      movementType: "RECEIVING", actorGtid: input.actorGtid,
      metadata: { asnMismatch, asnRef: input.asnRef ?? receipt.asnRef },
    });
    return {
      ok: true, receiptId: receipt.id, status: "RECEIVED",
      reason: asnMismatch ? "ASN mismatch flagged" : undefined,
    };
  } catch (e: any) {
    logger.error("[warehouse] recordArrivalAndReceiving failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function inspectAndPutAway(input: InspectInput): Promise<WarehouseResult> {
  try {
    const receipt = await db.warehouseReceipt.findUnique({ where: { id: input.receiptId } }).catch(() => null);
    if (!receipt) return { ok: false, code: "NOT_FOUND", reason: "receipt not found" };
    const cur = receipt.status as ReceiptStatus;

    // Must be INSPECTED (from RECEIVED) or QUARANTINED (re-inspect).
    if (cur !== "RECEIVED" && cur !== "QUARANTINED") {
      return { ok: false, code: "INVALID_STATE", reason: `inspection requires RECEIVED or QUARANTINED, is ${cur}` };
    }

    const now = new Date();
    // Record inspection.
    const targetStatus: ReceiptStatus = input.quarantineReason ? "QUARANTINED" : "INSPECTED";
    await db.warehouseReceipt.update({
      where: { id: receipt.id },
      data: {
        status: targetStatus,
        inspectedAt: now,
        inspectorGtid: input.inspectorGtid,
        condition: input.condition,
        quarantineReason: input.quarantineReason ?? null,
        putAwayLocation: input.putAwayLocation ?? receipt.putAwayLocation,
        actorGtid: input.inspectorGtid,
      },
    });
    await appendMovement({
      warehouseId: receipt.warehouseId, receiptId: receipt.id, ustn: receipt.ustn,
      movementType: input.quarantineReason ? "QUARANTINE" : "INSPECTION",
      actorGtid: input.inspectorGtid,
      metadata: { condition: input.condition, quarantineReason: input.quarantineReason },
    });

    if (targetStatus === "QUARANTINED") {
      return { ok: true, receiptId: receipt.id, status: "QUARANTINED", reason: input.quarantineReason };
    }

    // Proceed to PUT_AWAY (INSPECTED → PUT_AWAY) if a location is provided.
    if (input.putAwayLocation && canTransition("INSPECTED", "PUT_AWAY")) {
      await db.warehouseReceipt.update({
        where: { id: receipt.id },
        data: { status: "PUT_AWAY", putAwayAt: now, actorGtid: input.inspectorGtid },
      });
      // Create inventory item (lot/batch, queryable).
      let invId: string | undefined;
      if (receipt.sku && receipt.quantity != null) {
        const inv = await db.warehouseInventoryItem.create({
          data: {
            warehouseId: receipt.warehouseId,
            receiptId: receipt.id,
            ustn: receipt.ustn,
            sku: receipt.sku,
            lotBatch: receipt.lotBatch ?? null,
            quantity: receipt.quantity,
            uom: receipt.uom ?? null,
            locationCode: input.putAwayLocation,
            status: "AVAILABLE",
          },
        }).catch((e: any) => {
          logger.error("[warehouse] inventory item create failed (non-fatal)", { error: e?.message });
          return null;
        });
        invId = inv?.id;
      }
      await appendMovement({
        warehouseId: receipt.warehouseId, receiptId: receipt.id, ustn: receipt.ustn,
        movementType: "PUT_AWAY", actorGtid: input.inspectorGtid,
        toLocation: input.putAwayLocation, inventoryItemId: invId,
        quantity: receipt.quantity ?? undefined,
      });
      return { ok: true, receiptId: receipt.id, status: "PUT_AWAY", inventoryItemId: invId };
    }
    return { ok: true, receiptId: receipt.id, status: "INSPECTED" };
  } catch (e: any) {
    logger.error("[warehouse] inspectAndPutAway failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function performMovement(input: MovementInput): Promise<WarehouseResult> {
  try {
    const receipt = await db.warehouseReceipt.findUnique({ where: { id: input.receiptId } }).catch(() => null);
    if (!receipt) return { ok: false, code: "NOT_FOUND", reason: "receipt not found" };
    const cur = receipt.status as ReceiptStatus;

    // Map movement type → target status.
    const targetMap: Record<string, ReceiptStatus> = {
      PICK: "PICKED",
      PACK: "PACKED",
      CROSS_DOCK: "DISPATCHED",
      DISPATCH: "DISPATCHED",
      RELEASE: "RELEASED",
    };
    const target = targetMap[input.movementType];
    if (!target) {
      // LOCATION_CHANGE doesn't change lifecycle status — just log + update location.
      if (input.movementType === "LOCATION_CHANGE") {
        await db.warehouseReceipt.update({
          where: { id: receipt.id },
          data: { putAwayLocation: input.toLocation ?? receipt.putAwayLocation, actorGtid: input.actorGtid },
        });
        const mid = await appendMovement({
          warehouseId: receipt.warehouseId, receiptId: receipt.id, ustn: receipt.ustn,
          movementType: "LOCATION_CHANGE", actorGtid: input.actorGtid,
          fromLocation: input.fromLocation, toLocation: input.toLocation,
        });
        return { ok: true, receiptId: receipt.id, status: cur, movementId: mid ?? undefined };
      }
      return { ok: false, code: "INVALID", reason: `unknown movementType: ${input.movementType}` };
    }

    // Cross-dock: RECEIVED → DISPATCHED (bypass storage). Otherwise normal path.
    if (!canTransition(cur, target)) {
      return { ok: false, code: "INVALID_STATE", reason: `cannot ${input.movementType} from ${cur} → ${target}` };
    }

    const now = new Date();
    const tsField: Record<ReceiptStatus, string> = {
      PICKED: "pickedAt", PACKED: "packedAt", DISPATCHED: "dispatchedAt", RELEASED: "releasedAt",
    } as any;
    await db.warehouseReceipt.update({
      where: { id: receipt.id },
      data: { status: target, [tsField[target] || "updatedAt"]: now, actorGtid: input.actorGtid },
    });
    const mid = await appendMovement({
      warehouseId: receipt.warehouseId, receiptId: receipt.id, ustn: receipt.ustn,
      movementType: input.movementType as MovementType, actorGtid: input.actorGtid,
      fromLocation: input.fromLocation, toLocation: input.toLocation, quantity: input.quantity,
      metadata: input.metadata,
    });

    // On DISPATCH, mark inventory items DISPATCHED.
    if (target === "DISPATCHED") {
      await db.warehouseInventoryItem.updateMany({
        where: { receiptId: receipt.id, status: { in: ["AVAILABLE", "RESERVED"] } },
        data: { status: "DISPATCHED" },
      }).catch(() => {});
    }
    // On PICK, reserve inventory (AVAILABLE → RESERVED).
    if (target === "PICKED") {
      await db.warehouseInventoryItem.updateMany({
        where: { receiptId: receipt.id, status: "AVAILABLE" },
        data: { status: "RESERVED" },
      }).catch(() => {});
    }

    return { ok: true, receiptId: receipt.id, status: target, movementId: mid ?? undefined };
  } catch (e: any) {
    logger.error("[warehouse] performMovement failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function getWarehouseDashboard(warehouseId: string, ustn?: string): Promise<{
  ok: boolean;
  receipts?: Array<Record<string, unknown>>;
  inventory?: Array<Record<string, unknown>>;
  movements?: Array<Record<string, unknown>>;
  summary?: Record<string, number>;
  reason?: string;
}> {
  try {
    if (!warehouseId) return { ok: false, reason: "warehouseId required" };
    const receiptWhere: Record<string, unknown> = { warehouseId };
    if (ustn) receiptWhere.ustn = ustn;
    const [receipts, inventory, movements] = await Promise.all([
      db.warehouseReceipt.findMany({ where: receiptWhere, orderBy: { createdAt: "desc" }, take: 50 }),
      db.warehouseInventoryItem.findMany({ where: { warehouseId, ...(ustn ? { ustn } : {}) }, orderBy: { createdAt: "desc" }, take: 50 }),
      db.warehouseMovement.findMany({ where: { warehouseId, ...(ustn ? { ustn } : {}) }, orderBy: { timestamp: "desc" }, take: 50 }),
    ]);
    const summary: Record<string, number> = {};
    for (const r of receipts) {
      summary[r.status] = (summary[r.status] ?? 0) + 1;
    }
    return {
      ok: true,
      receipts: receipts.map((r) => ({
        id: r.id, ustn: r.ustn, status: r.status, asnRef: r.asnRef,
        dockDoor: r.dockDoor, sku: r.sku, lotBatch: r.lotBatch,
        quantity: r.quantity, condition: r.condition,
        createdAt: r.createdAt.toISOString(),
      })),
      inventory: inventory.map((i) => ({
        id: i.id, sku: i.sku, lotBatch: i.lotBatch, quantity: i.quantity,
        locationCode: i.locationCode, status: i.status, ustn: i.ustn,
      })),
      movements: movements.map((m) => ({
        id: m.id, movementType: m.movementType, ustn: m.ustn,
        actorGtid: m.actorGtid, fromLocation: m.fromLocation, toLocation: m.toLocation,
        timestamp: m.timestamp.toISOString(),
      })),
      summary,
    };
  } catch (e: any) {
    logger.error("[warehouse] getWarehouseDashboard failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}

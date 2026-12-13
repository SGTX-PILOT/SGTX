// @ts-nocheck
/**
 * SGTX — §7 Transport Order / Trip / TripStop Engine
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §7 — "One shipment,
 * several consignments/containers/vehicles/providers/trips/legs; cargo
 * custody and equipment custody may transfer separately."
 *
 * Before this engine:
 *   - Dispatch was advisory-only; there was no accepted executable
 *     instruction entity (TransportOrder).
 *   - Actual journeys (Trip + TripStop) had no representation.
 *   - Dispatch milestones could not be reconciled against executed work.
 *
 * Model split (mirrors the physical world):
 *   TransportOrder — the OFFERED then ACCEPTED executable instruction
 *     (the "what should happen", bound to cargo via ustn, to providers via
 *     contracting vs performing carrier, to quote/booking/leg lineage).
 *   Trip          — one actual journey performed for that order
 *     (the "what is happening / happened": vehicle, driver, actual times).
 *   TripStop      — the ordered stop sequence of a trip (pickup → delivery,
 *     terminal, border, customs, fuel, rest, breakdown...).
 *
 * Order state machine:
 *   DRAFT → ISSUED → ACCEPTED → IN_PROGRESS → COMPLETED
 *     ↘ CANCELLED at every non-terminal point
 *   ISSUED → REJECTED (carrier declines the executable instruction)
 *
 *   ACCEPTED is the key gate: only ACCEPTED (or IN_PROGRESS) orders may have
 *   Trips — legs stop being plans the moment the order is accepted.
 *
 * Trip state machine (kept deliberately simple):
 *   PLANNED → DISPATCHED → IN_PROGRESS → COMPLETED
 *   (any active state) → EXCEPTION (reportTripException)
 *   PLANNED → CANCELLED
 *
 * Stop state machine:
 *   PENDING → ARRIVED → DEPARTED   (with SKIPPED/FAILED as alternates)
 *
 * Auto-cascade: completing the LAST trip of an order (all trips COMPLETED)
 * auto-completes the order.
 *
 * All DB writes are defensive (try/catch, never throw to caller). Every
 * failure returns { ok:false, reason, code } so routes can map status codes.
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ State machines ============

export type TransportOrderStatus =
  | "DRAFT"
  | "ISSUED"
  | "ACCEPTED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED";

export type TripStatus =
  | "PLANNED"
  | "DISPATCHED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED"
  | "EXCEPTION";

export type TripStopStatus =
  | "PENDING"
  | "ARRIVED"
  | "DEPARTED"
  | "SKIPPED"
  | "FAILED";

/** Canonical taxonomy modes (§8). */
export const TRANSPORT_MODES: string[] = [
  "SEA",
  "AIR",
  "ROAD",
  "RAIL",
  "RORO",
  "MULTIMODAL",
];

/** The 9 canonical stop types. */
export const STOP_TYPES: string[] = [
  "PICKUP",
  "DELIVERY",
  "TERMINAL",
  "BORDER",
  "CUSTOMS",
  "FUEL",
  "REST",
  "BREAKDOWN",
  "OTHER",
];

/** Valid forward transitions. Keys = current status, values = allowed next. */
const TRANSITIONS: Record<TransportOrderStatus, TransportOrderStatus[]> = {
  DRAFT: ["ISSUED", "CANCELLED"],
  ISSUED: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};

function canTransition(from: TransportOrderStatus, to: TransportOrderStatus): boolean {
  return (TRANSITIONS[from] || []).includes(to);
}

// ============ Types ============

export interface CreateTransportOrderInput {
  ustn: string;
  mode: string;
  originCode: string;
  destinationCode: string;
  issuedByGtid: string;
  contractingCarrierGtid?: string;
  performingCarrierGtid?: string;
  providerType?: string;
  providerGtid?: string;
  originName?: string;
  destinationName?: string;
  requestedPickupFrom?: string; // ISO
  requestedPickupTo?: string;   // ISO
  cutoffAt?: string;            // ISO
  quoteId?: string;
  bookingId?: string;
  legId?: string;
  terms?: Record<string, unknown>; // JSON-stringified into `terms`
  instructions?: string;
  metadata?: Record<string, unknown>;
}

export interface CreateTripInput {
  transportOrderId: string;
  vehicleRef?: string;
  driverGtid?: string;
  driverId?: string;
  carrierGtid?: string;
  plannedStart?: string; // ISO
  plannedEnd?: string;   // ISO
  stops: Array<{
    sequence: number;
    stopType: string;
    locationCode: string;
    locationName?: string;
    plannedArrival?: string; // ISO
    plannedDeparture?: string; // ISO
  }>;
}

export interface TransportOrderResult {
  ok: boolean;
  id?: string;
  orderNumber?: string;
  status?: TransportOrderStatus;
  reason?: string;
  code?: string;
}

export interface TripResult {
  ok: boolean;
  tripId?: string;
  transportOrderId?: string;
  status?: TripStatus;
  orderStatus?: TransportOrderStatus;
  orderCompleted?: boolean;
  stopCount?: number;
  reason?: string;
  code?: string;
}

export interface StopResult {
  ok: boolean;
  tripId?: string;
  sequence?: number;
  stopStatus?: TripStopStatus;
  tripStatus?: TripStatus;
  reason?: string;
  code?: string;
}

// ============ Internal helpers ============

/** Parse an ISO date string / Date / epoch-ms number. null = invalid. */
function parseDate(v: unknown): Date | null | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const d = v instanceof Date ? v : new Date(v as any);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** 6-char unambiguous random token (no 0/O/1/I). */
function randomToken(len: number): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

/** Generate a unique `TO-YYYY-XXXXXX`, retrying up to 3 times. */
async function generateUniqueOrderNumber(): Promise<string | null> {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 3; attempt++) {
    const candidate = `TO-${year}-${randomToken(6)}`;
    const existing = await db.transportOrder
      .findUnique({ where: { orderNumber: candidate } })
      .catch(() => null);
    if (!existing) return candidate;
    logger.warn("[transport-orders] orderNumber collision, retrying", { candidate, attempt });
  }
  return null;
}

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

// ============ TransportOrder lifecycle ============

export async function createTransportOrder(
  input: CreateTransportOrderInput
): Promise<TransportOrderResult> {
  try {
    if (!input.ustn || !input.mode || !input.originCode || !input.destinationCode || !input.issuedByGtid) {
      return {
        ok: false,
        code: "INVALID",
        reason: "ustn, mode, originCode, destinationCode, issuedByGtid required",
      };
    }
    const mode = String(input.mode).toUpperCase();
    if (!TRANSPORT_MODES.includes(mode)) {
      return {
        ok: false,
        code: "INVALID_MODE",
        reason: `mode must be one of ${TRANSPORT_MODES.join("|")}`,
      };
    }

    const requestedPickupFrom = parseDate(input.requestedPickupFrom);
    const requestedPickupTo = parseDate(input.requestedPickupTo);
    const cutoffAt = parseDate(input.cutoffAt);
    if (requestedPickupFrom === null || requestedPickupTo === null || cutoffAt === null) {
      return { ok: false, code: "INVALID_DATE", reason: "requestedPickupFrom/To and cutoffAt must be valid ISO dates" };
    }

    const orderNumber = await generateUniqueOrderNumber();
    if (!orderNumber) {
      return { ok: false, code: "INTERNAL", reason: "could not generate a unique orderNumber after 3 attempts" };
    }

    const order = await db.transportOrder.create({
      data: {
        orderNumber,
        ustn: String(input.ustn),
        mode,
        status: "DRAFT",
        contractingCarrierGtid: input.contractingCarrierGtid ?? null,
        performingCarrierGtid: input.performingCarrierGtid ?? null,
        providerType: input.providerType ?? null,
        providerGtid: input.providerGtid ?? null,
        originCode: String(input.originCode),
        originName: input.originName ?? null,
        destinationCode: String(input.destinationCode),
        destinationName: input.destinationName ?? null,
        requestedPickupFrom: requestedPickupFrom ?? null,
        requestedPickupTo: requestedPickupTo ?? null,
        cutoffAt: cutoffAt ?? null,
        quoteId: input.quoteId ?? null,
        bookingId: input.bookingId ?? null,
        legId: input.legId ?? null,
        terms: input.terms ? JSON.stringify(input.terms) : null,
        instructions: input.instructions ?? null,
        issuedByGtid: String(input.issuedByGtid),
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
    logger.info("[transport-orders] created", {
      transportOrderId: order.id,
      orderNumber: order.orderNumber,
      ustn: order.ustn,
      mode: order.mode,
    });
    return { ok: true, id: order.id, orderNumber: order.orderNumber, status: "DRAFT" };
  } catch (e: any) {
    logger.error("[transport-orders] createTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** DRAFT → ISSUED (the instruction becomes binding; stamps issuedAt). */
export async function issueTransportOrder(input: { id: string }): Promise<TransportOrderResult> {
  try {
    const order = await db.transportOrder.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };
    if (!canTransition(order.status as TransportOrderStatus, "ISSUED")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot issue from ${order.status}`,
      };
    }
    await db.transportOrder.update({
      where: { id: order.id },
      data: { status: "ISSUED", issuedAt: new Date() },
    });
    logger.info("[transport-orders] issued", { id: order.id, orderNumber: order.orderNumber });
    return { ok: true, id: order.id, orderNumber: order.orderNumber, status: "ISSUED" };
  } catch (e: any) {
    logger.error("[transport-orders] issueTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * ISSUED → ACCEPTED — the accepted EXECUTABLE instruction. Legs stop being
 * plans: trips may now be created for this order.
 */
export async function acceptTransportOrder(input: {
  id: string;
  acceptedByGtid: string;
}): Promise<TransportOrderResult> {
  try {
    if (!input.acceptedByGtid) {
      return { ok: false, code: "INVALID", reason: "acceptedByGtid required" };
    }
    const order = await db.transportOrder.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };
    if (!canTransition(order.status as TransportOrderStatus, "ACCEPTED")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot accept from ${order.status}`,
      };
    }
    await db.transportOrder.update({
      where: { id: order.id },
      data: { status: "ACCEPTED", acceptedAt: new Date(), acceptedByGtid: String(input.acceptedByGtid) },
    });
    logger.info("[transport-orders] accepted", { id: order.id, orderNumber: order.orderNumber });
    return { ok: true, id: order.id, orderNumber: order.orderNumber, status: "ACCEPTED" };
  } catch (e: any) {
    logger.error("[transport-orders] acceptTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** ACCEPTED → IN_PROGRESS (execution starts). */
export async function startTransportOrder(input: { id: string }): Promise<TransportOrderResult> {
  try {
    const order = await db.transportOrder.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };
    if (!canTransition(order.status as TransportOrderStatus, "IN_PROGRESS")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot start from ${order.status}`,
      };
    }
    await db.transportOrder.update({
      where: { id: order.id },
      data: { status: "IN_PROGRESS" },
    });
    logger.info("[transport-orders] started", { id: order.id, orderNumber: order.orderNumber });
    return { ok: true, id: order.id, orderNumber: order.orderNumber, status: "IN_PROGRESS" };
  } catch (e: any) {
    logger.error("[transport-orders] startTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** IN_PROGRESS → COMPLETED (stamps completedAt). */
export async function completeTransportOrder(input: { id: string }): Promise<TransportOrderResult> {
  try {
    const order = await db.transportOrder.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };
    if (!canTransition(order.status as TransportOrderStatus, "COMPLETED")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot complete from ${order.status}`,
      };
    }
    await db.transportOrder.update({
      where: { id: order.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    logger.info("[transport-orders] completed", { id: order.id, orderNumber: order.orderNumber });
    return { ok: true, id: order.id, orderNumber: order.orderNumber, status: "COMPLETED" };
  } catch (e: any) {
    logger.error("[transport-orders] completeTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** ISSUED → REJECTED (carrier declines the executable instruction). */
export async function rejectTransportOrder(input: {
  id: string;
  byGtid?: string;
}): Promise<TransportOrderResult> {
  try {
    const order = await db.transportOrder.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };
    if (!canTransition(order.status as TransportOrderStatus, "REJECTED")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot reject from ${order.status}`,
      };
    }
    await db.transportOrder.update({
      where: { id: order.id },
      data: {
        status: "REJECTED",
        metadata: mergeMetadata(order.metadata, {
          rejectedBy: input.byGtid ?? null,
          rejectedAt: new Date().toISOString(),
        }),
      },
    });
    logger.info("[transport-orders] rejected", { id: order.id, orderNumber: order.orderNumber, byGtid: input.byGtid });
    return { ok: true, id: order.id, orderNumber: order.orderNumber, status: "REJECTED" };
  } catch (e: any) {
    logger.error("[transport-orders] rejectTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** Any non-terminal state → CANCELLED (reason recorded in metadata). */
export async function cancelTransportOrder(input: {
  id: string;
  reason?: string;
}): Promise<TransportOrderResult> {
  try {
    const order = await db.transportOrder.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };
    if (!canTransition(order.status as TransportOrderStatus, "CANCELLED")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot cancel from ${order.status} (terminal)`,
      };
    }
    await db.transportOrder.update({
      where: { id: order.id },
      data: {
        status: "CANCELLED",
        metadata: mergeMetadata(order.metadata, {
          cancelReason: input.reason ?? null,
          cancelledAt: new Date().toISOString(),
        }),
      },
    });
    logger.info("[transport-orders] cancelled", { id: order.id, orderNumber: order.orderNumber, reason: input.reason });
    return { ok: true, id: order.id, orderNumber: order.orderNumber, status: "CANCELLED" };
  } catch (e: any) {
    logger.error("[transport-orders] cancelTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ Trip + TripStop ============

/**
 * Create a Trip (PLANNED) + its ordered TripStops in ONE transaction.
 * Only ACCEPTED / IN_PROGRESS orders can have trips — the order must be an
 * accepted executable instruction, not a plan.
 */
export async function createTrip(input: CreateTripInput): Promise<TripResult> {
  try {
    if (!input.transportOrderId) {
      return { ok: false, code: "INVALID", reason: "transportOrderId required" };
    }
    const order = await db.transportOrder
      .findUnique({ where: { id: input.transportOrderId } })
      .catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };
    if (order.status !== "ACCEPTED" && order.status !== "IN_PROGRESS") {
      return {
        ok: false,
        code: "ORDER_NOT_EXECUTABLE",
        reason: `trips can only be created on ACCEPTED or IN_PROGRESS orders (order is ${order.status})`,
      };
    }

    const stops = Array.isArray(input.stops) ? input.stops : [];
    if (stops.length === 0) {
      return { ok: false, code: "INVALID", reason: "at least one stop required" };
    }

    // Validate every stop: type, location, dates.
    for (let i = 0; i < stops.length; i++) {
      const s = stops[i];
      if (!s || typeof s !== "object") {
        return { ok: false, code: "INVALID", reason: `stop ${i + 1} is not an object` };
      }
      if (!STOP_TYPES.includes(String(s.stopType).toUpperCase())) {
        return {
          ok: false,
          code: "INVALID_STOP_TYPE",
          reason: `stop ${i + 1}: stopType must be one of ${STOP_TYPES.join("|")}`,
        };
      }
      if (!s.locationCode) {
        return { ok: false, code: "INVALID", reason: `stop ${i + 1}: locationCode required` };
      }
      if (parseDate(s.plannedArrival) === null || parseDate(s.plannedDeparture) === null) {
        return { ok: false, code: "INVALID_DATE", reason: `stop ${i + 1}: plannedArrival/plannedDeparture must be valid ISO dates` };
      }
    }

    // Sequence must be 1..n contiguous ascending — no gaps, no duplicates.
    const sorted = [...stops].sort((a, b) => Number(a.sequence) - Number(b.sequence));
    for (let i = 0; i < sorted.length; i++) {
      if (Number(sorted[i].sequence) !== i + 1) {
        return {
          ok: false,
          code: "INVALID_STOP_SEQUENCE",
          reason: `stop sequences must be 1..n contiguous ascending without gaps or duplicates (expected ${i + 1}, got ${sorted[i].sequence})`,
        };
      }
    }

    const plannedStart = parseDate(input.plannedStart);
    const plannedEnd = parseDate(input.plannedEnd);
    if (plannedStart === null || plannedEnd === null) {
      return { ok: false, code: "INVALID_DATE", reason: "plannedStart/plannedEnd must be valid ISO dates" };
    }

    // Derive trip origin/destination from the ordered stop list.
    const firstStop = sorted[0];
    const lastStop = sorted[sorted.length - 1];

    const trip = await db.$transaction(async (tx) => {
      const created = await tx.trip.create({
        data: {
          transportOrderId: order.id,
          ustn: order.ustn,
          status: "PLANNED",
          vehicleRef: input.vehicleRef ?? null,
          driverGtid: input.driverGtid ?? null,
          driverId: input.driverId ?? null,
          carrierGtid: input.carrierGtid ?? null,
          plannedStart: plannedStart ?? null,
          plannedEnd: plannedEnd ?? null,
          originCode: String(firstStop.locationCode),
          destinationCode: String(lastStop.locationCode),
        },
      });
      await tx.tripStop.createMany({
        data: sorted.map((s) => ({
          tripId: created.id,
          sequence: Number(s.sequence),
          stopType: String(s.stopType).toUpperCase(),
          locationCode: String(s.locationCode),
          locationName: s.locationName ?? null,
          plannedArrival: parseDate(s.plannedArrival) ?? null,
          plannedDeparture: parseDate(s.plannedDeparture) ?? null,
          status: "PENDING",
        })),
      });
      return created;
    });
    logger.info("[transport-orders] trip created", {
      tripId: trip.id,
      transportOrderId: order.id,
      stops: sorted.length,
    });
    return {
      ok: true,
      tripId: trip.id,
      transportOrderId: order.id,
      status: "PLANNED",
      stopCount: sorted.length,
    };
  } catch (e: any) {
    logger.error("[transport-orders] createTrip failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * PLANNED → DISPATCHED (actualStart = now). If the parent order is still
 * ACCEPTED it moves to IN_PROGRESS — the actual journey has begun.
 */
export async function startTrip(input: { tripId: string }): Promise<TripResult> {
  try {
    const trip = await db.trip.findUnique({ where: { id: input.tripId } }).catch(() => null);
    if (!trip) return { ok: false, code: "NOT_FOUND", reason: "trip not found" };
    if (trip.status !== "PLANNED") {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot dispatch trip from ${trip.status}`,
      };
    }
    const now = new Date();
    await db.trip.update({
      where: { id: trip.id },
      data: { status: "DISPATCHED", actualStart: trip.actualStart ?? now },
    });
    // Order escalation: ACCEPTED → IN_PROGRESS once execution begins.
    let orderStatus: string | undefined;
    const order = await db.transportOrder
      .findUnique({ where: { id: trip.transportOrderId } })
      .catch(() => null);
    if (order && order.status === "ACCEPTED") {
      await db.transportOrder.update({
        where: { id: order.id },
        data: { status: "IN_PROGRESS" },
      });
      orderStatus = "IN_PROGRESS";
    } else if (order) {
      orderStatus = order.status;
    }
    logger.info("[transport-orders] trip dispatched", { tripId: trip.id, orderStatus });
    return {
      ok: true,
      tripId: trip.id,
      transportOrderId: trip.transportOrderId,
      status: "DISPATCHED",
      orderStatus,
    };
  } catch (e: any) {
    logger.error("[transport-orders] startTrip failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** Stop PENDING → ARRIVED (actualArrival = now); trip → IN_PROGRESS. */
export async function recordStopArrival(input: {
  tripId: string;
  sequence: number;
  evidenceRef?: string;
}): Promise<StopResult> {
  try {
    const trip = await db.trip.findUnique({ where: { id: input.tripId } }).catch(() => null);
    if (!trip) return { ok: false, code: "NOT_FOUND", reason: "trip not found" };
    if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot record stop arrival on a ${trip.status} trip`,
      };
    }
    const stop = await db.tripStop
      .findUnique({ where: { tripId_sequence: { tripId: trip.id, sequence: Number(input.sequence) } } })
      .catch(() => null);
    if (!stop) {
      return {
        ok: false,
        code: "NOT_FOUND",
        reason: `stop ${input.sequence} not found on trip ${trip.id}`,
      };
    }
    if (stop.status !== "PENDING") {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `stop ${stop.sequence} is ${stop.status}, cannot arrive`,
      };
    }
    const now = new Date();
    await db.tripStop.update({
      where: { id: stop.id },
      data: { status: "ARRIVED", actualArrival: now, evidenceRef: input.evidenceRef ?? stop.evidenceRef },
    });
    // Trip escalates to IN_PROGRESS at the first physical movement event.
    const tripUpdate: Record<string, unknown> = {};
    if (trip.status === "PLANNED" || trip.status === "DISPATCHED") {
      tripUpdate.status = "IN_PROGRESS";
      tripUpdate.actualStart = trip.actualStart ?? now;
    }
    let tripStatus = trip.status as string;
    if (Object.keys(tripUpdate).length > 0) {
      await db.trip.update({ where: { id: trip.id }, data: tripUpdate });
      tripStatus = "IN_PROGRESS";
    }
    logger.info("[transport-orders] stop arrival", { tripId: trip.id, sequence: stop.sequence });
    return {
      ok: true,
      tripId: trip.id,
      sequence: stop.sequence,
      stopStatus: "ARRIVED",
      tripStatus: tripStatus as TripStatus,
    };
  } catch (e: any) {
    logger.error("[transport-orders] recordStopArrival failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** Stop ARRIVED → DEPARTED (actualDeparture = now). */
export async function recordStopDeparture(input: {
  tripId: string;
  sequence: number;
}): Promise<StopResult> {
  try {
    const trip = await db.trip.findUnique({ where: { id: input.tripId } }).catch(() => null);
    if (!trip) return { ok: false, code: "NOT_FOUND", reason: "trip not found" };
    if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot record stop departure on a ${trip.status} trip`,
      };
    }
    const stop = await db.tripStop
      .findUnique({ where: { tripId_sequence: { tripId: trip.id, sequence: Number(input.sequence) } } })
      .catch(() => null);
    if (!stop) {
      return {
        ok: false,
        code: "NOT_FOUND",
        reason: `stop ${input.sequence} not found on trip ${trip.id}`,
      };
    }
    if (stop.status !== "ARRIVED") {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `stop ${stop.sequence} is ${stop.status}, cannot depart`,
      };
    }
    await db.tripStop.update({
      where: { id: stop.id },
      data: { status: "DEPARTED", actualDeparture: new Date() },
    });
    logger.info("[transport-orders] stop departure", { tripId: trip.id, sequence: stop.sequence });
    return {
      ok: true,
      tripId: trip.id,
      sequence: stop.sequence,
      stopStatus: "DEPARTED",
      tripStatus: trip.status as TripStatus,
    };
  } catch (e: any) {
    logger.error("[transport-orders] recordStopDeparture failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * Complete a trip: every stop must be DEPARTED or SKIPPED, otherwise
 * STOPS_INCOMPLETE. On success the trip is COMPLETED (actualEnd = now) and
 * if ALL trips of the order are now COMPLETED the order auto-completes.
 */
export async function completeTrip(input: {
  tripId: string;
  distanceKm?: number;
}): Promise<TripResult> {
  try {
    const trip = await db.trip
      .findUnique({ where: { id: input.tripId }, include: { stops: true } })
      .catch(() => null);
    if (!trip) return { ok: false, code: "NOT_FOUND", reason: "trip not found" };
    if (trip.status === "COMPLETED") {
      return { ok: false, code: "INVALID_TRANSITION", reason: "trip already completed" };
    }
    if (trip.status === "CANCELLED") {
      return { ok: false, code: "INVALID_TRANSITION", reason: "cannot complete a cancelled trip" };
    }

    const incomplete = (trip.stops || []).filter(
      (s: any) => s.status !== "DEPARTED" && s.status !== "SKIPPED"
    );
    if (incomplete.length > 0) {
      const seqs = incomplete.map((s: any) => s.sequence).sort((a: any, b: any) => a - b).join(",");
      return {
        ok: false,
        code: "STOPS_INCOMPLETE",
        reason: `stops not DEPARTED/SKIPPED: [${seqs}]`,
      };
    }

    const now = new Date();
    const updateData: Record<string, unknown> = {
      status: "COMPLETED",
      actualEnd: now,
    };
    if (input.distanceKm != null && Number.isFinite(Number(input.distanceKm))) {
      updateData.distanceKm = Number(input.distanceKm);
    }
    await db.trip.update({ where: { id: trip.id }, data: updateData });

    // Auto-cascade: order completes when ALL its trips are COMPLETED.
    let orderCompleted = false;
    let orderStatus: string | undefined;
    const siblings = await db.trip
      .findMany({ where: { transportOrderId: trip.transportOrderId }, select: { status: true } })
      .catch(() => []);
    const allDone =
      (siblings || []).length > 0 && (siblings || []).every((t: any) => t.status === "COMPLETED");
    if (allDone) {
      const order = await db.transportOrder
        .findUnique({ where: { id: trip.transportOrderId } })
        .catch(() => null);
      if (order && canTransition(order.status as TransportOrderStatus, "COMPLETED")) {
        await db.transportOrder.update({
          where: { id: order.id },
          data: { status: "COMPLETED", completedAt: now },
        });
        orderCompleted = true;
        orderStatus = "COMPLETED";
      } else if (order) {
        orderStatus = order.status;
      }
    } else {
      const order = await db.transportOrder
        .findUnique({ where: { id: trip.transportOrderId }, select: { status: true } })
        .catch(() => null);
      orderStatus = order?.status;
    }
    logger.info("[transport-orders] trip completed", {
      tripId: trip.id,
      orderCompleted,
    });
    return {
      ok: true,
      tripId: trip.id,
      transportOrderId: trip.transportOrderId,
      status: "COMPLETED",
      orderStatus,
      orderCompleted,
    };
  } catch (e: any) {
    logger.error("[transport-orders] completeTrip failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** Report an exception: exceptionCount += 1, trip → EXCEPTION, notes in metadata. */
export async function reportTripException(input: {
  tripId: string;
  notes: string;
}): Promise<TripResult> {
  try {
    if (!input.notes) {
      return { ok: false, code: "INVALID", reason: "notes required" };
    }
    const trip = await db.trip.findUnique({ where: { id: input.tripId } }).catch(() => null);
    if (!trip) return { ok: false, code: "NOT_FOUND", reason: "trip not found" };
    if (trip.status === "COMPLETED" || trip.status === "CANCELLED") {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot report an exception on a ${trip.status} trip`,
      };
    }
    await db.trip.update({
      where: { id: trip.id },
      data: {
        status: "EXCEPTION",
        exceptionCount: (trip.exceptionCount ?? 0) + 1,
        metadata: mergeMetadata(trip.metadata, {
          lastException: {
            notes: input.notes,
            at: new Date().toISOString(),
            count: (trip.exceptionCount ?? 0) + 1,
          },
        }),
      },
    });
    logger.warn("[transport-orders] trip exception", { tripId: trip.id, notes: input.notes });
    return {
      ok: true,
      tripId: trip.id,
      transportOrderId: trip.transportOrderId,
      status: "EXCEPTION",
    };
  } catch (e: any) {
    logger.error("[transport-orders] reportTripException failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ Read ============

/** Fetch an order with its trips (stops ordered by sequence). */
export async function getTransportOrder(input: {
  id: string;
}): Promise<{
  ok: boolean;
  order?: Record<string, unknown>;
  reason?: string;
  code?: string;
}> {
  try {
    if (!input.id) return { ok: false, code: "INVALID", reason: "id required" };
    const order = await db.transportOrder
      .findUnique({
        where: { id: input.id },
        include: {
          trips: {
            orderBy: { createdAt: "asc" },
            include: { stops: { orderBy: { sequence: "asc" } } },
          },
        },
      })
      .catch(() => null);
    if (!order) return { ok: false, code: "NOT_FOUND", reason: "transport order not found" };

    const parseJson = (s: unknown): unknown => {
      if (typeof s !== "string" || !s) return s ?? null;
      try {
        return JSON.parse(s);
      } catch {
        return s;
      }
    };
    return {
      ok: true,
      order: {
        id: order.id,
        orderNumber: order.orderNumber,
        ustn: order.ustn,
        mode: order.mode,
        status: order.status,
        contractingCarrierGtid: order.contractingCarrierGtid,
        performingCarrierGtid: order.performingCarrierGtid,
        providerType: order.providerType,
        providerGtid: order.providerGtid,
        originCode: order.originCode,
        originName: order.originName,
        destinationCode: order.destinationCode,
        destinationName: order.destinationName,
        requestedPickupFrom: order.requestedPickupFrom?.toISOString() ?? null,
        requestedPickupTo: order.requestedPickupTo?.toISOString() ?? null,
        cutoffAt: order.cutoffAt?.toISOString() ?? null,
        quoteId: order.quoteId,
        bookingId: order.bookingId,
        legId: order.legId,
        terms: parseJson(order.terms),
        instructions: order.instructions,
        issuedByGtid: order.issuedByGtid,
        issuedAt: order.issuedAt?.toISOString() ?? null,
        acceptedAt: order.acceptedAt?.toISOString() ?? null,
        acceptedByGtid: order.acceptedByGtid,
        completedAt: order.completedAt?.toISOString() ?? null,
        metadata: parseJson(order.metadata),
        createdAt: order.createdAt?.toISOString() ?? null,
        updatedAt: order.updatedAt?.toISOString() ?? null,
        trips: (order.trips || []).map((t: any) => ({
          id: t.id,
          status: t.status,
          vehicleRef: t.vehicleRef,
          driverGtid: t.driverGtid,
          driverId: t.driverId,
          carrierGtid: t.carrierGtid,
          plannedStart: t.plannedStart?.toISOString() ?? null,
          plannedEnd: t.plannedEnd?.toISOString() ?? null,
          actualStart: t.actualStart?.toISOString() ?? null,
          actualEnd: t.actualEnd?.toISOString() ?? null,
          originCode: t.originCode,
          destinationCode: t.destinationCode,
          distanceKm: t.distanceKm,
          exceptionCount: t.exceptionCount,
          metadata: parseJson(t.metadata),
          stops: (t.stops || []).map((s: any) => ({
            id: s.id,
            sequence: s.sequence,
            stopType: s.stopType,
            locationCode: s.locationCode,
            locationName: s.locationName,
            plannedArrival: s.plannedArrival?.toISOString() ?? null,
            plannedDeparture: s.plannedDeparture?.toISOString() ?? null,
            actualArrival: s.actualArrival?.toISOString() ?? null,
            actualDeparture: s.actualDeparture?.toISOString() ?? null,
            status: s.status,
            custodyTransferId: s.custodyTransferId,
            gateEventId: s.gateEventId,
            evidenceRef: s.evidenceRef,
            notes: s.notes,
          })),
        })),
      },
    };
  } catch (e: any) {
    logger.error("[transport-orders] getTransportOrder failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

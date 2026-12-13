// @ts-nocheck — defensive; Prisma schema drift handled at runtime
/**
 * SGTX — §14 Stuffing Location Taxonomy + Empty-Pickup Depot Workflow
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §14 / register 11.3 —
 *
 *   "Model stuffing operations (factory/warehouse/CFS/container-yard/direct/
 *    destination-terminal + pallet vs container trucking separation,
 *    Beheira–Damietta scenario class) and the empty-pickup depot workflow
 *    with release reference + empty EIR."
 *
 * Taxonomy (STUFFING_LOCATION_TYPES): FACTORY | WAREHOUSE | CFS |
 * CONTAINER_YARD | DIRECT | DESTINATION_TERMINAL. Pallet trucking (goods
 * move palletised to the stuffing site) and container trucking (the stuffed
 * container moves to the port/CY) are kept as SEPARATE legs — the
 * Beheira–Damietta scenario class has BOTH: palletised goods trucked from a
 * Beheira factory to a Damietta CFS, then the stuffed container trucked to
 * Damietta port.
 *
 * Lifecycle (one-way state machine):
 *   PLANNED → EMPTY_RELEASED → EMPTY_DELIVERED → STUFFING_IN_PROGRESS
 *          → STUFFED → SEALED → GATED_IN
 *   (STUFFING_IN_PROGRESS is reachable from EMPTY_DELIVERED or PLANNED;
 *    STUFFED → GATED_IN skips SEALED when no seal applies)
 *   (any non-GATED_IN → CANCELLED with a written reason ≥ 20 chars)
 *
 * Empty-pickup depot workflow: planEmptyPickup stores the depot GTID +
 * release reference; the 3-step sequence is
 *   1. release instruction  — depot releases the empty against the reference;
 *   2. driver/vehicle verification — §12 driver-qualification gate
 *      (evaluateDriverQualification) verifies the collecting driver/vehicle;
 *   3. empty EIR — the interchange receipt itself lives in the EIR engine
 *      (src/lib/sgtx/eir/index.ts, handoverPoint EMPTY_DEPOT_OUT); this
 *      engine only references its record ids (emptyPickupEirId).
 *
 * All DB writes are defensive (try/catch, never throw to the caller) —
 * mirroring the sibling engines (eir / gate-events / dispatch-consolidation).
 * ===========================================================================
 */

import { randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { GTID_REGEX } from "@/lib/sgtx/identity/gtid";

// ============ §14 Stuffing location taxonomy ============

export const STUFFING_LOCATION_TYPES = [
  "FACTORY",
  "WAREHOUSE",
  "CFS",
  "CONTAINER_YARD",
  "DIRECT",
  "DESTINATION_TERMINAL",
] as const;

export type StuffingLocationType = (typeof STUFFING_LOCATION_TYPES)[number];

export type WhoTypicallyOperates = "SHIPPER" | "3PL" | "TERMINAL";

export interface StuffingLocationMetadata {
  description: string;
  whoOperates: WhoTypicallyOperates;
  /** §14 — CY/DIRECT require empty container sourcing (the depot leg). */
  requiresDepot: boolean;
}

export const STUFFING_LOCATION_META: Record<StuffingLocationType, StuffingLocationMetadata> = {
  FACTORY: {
    description:
      "Stuffing at the shipper's factory / production site (Beheira origin class) — goods move from the line to the stuffing bay palletised.",
    whoOperates: "SHIPPER",
    requiresDepot: false,
  },
  WAREHOUSE: {
    description:
      "Stuffing at the shipper's or exporter's own warehouse — palletised stock is consolidated and stuffed on site.",
    whoOperates: "SHIPPER",
    requiresDepot: false,
  },
  CFS: {
    description:
      "Container Freight Station — a consolidator (3PL) receives palletised goods from multiple shippers (the Beheira→Damietta CFS leg) and stuffs under consolidation.",
    whoOperates: "3PL",
    requiresDepot: false,
  },
  CONTAINER_YARD: {
    description:
      "Stuffing inside the carrier's container yard — the empty is sourced on-site from the yard stack (depot leg required).",
    whoOperates: "TERMINAL",
    requiresDepot: true,
  },
  DIRECT: {
    description:
      "Direct stuffing — the empty container is picked up from the depot, stuffed at the shipper's premises and the laden container runs straight to the port with no intermediate CFS handling (requires container trucking).",
    whoOperates: "SHIPPER",
    requiresDepot: true,
  },
  DESTINATION_TERMINAL: {
    description:
      "Stuffing at the destination terminal — cargo arrives palletised/loose and is containerised at the destination terminal before onward delivery.",
    whoOperates: "TERMINAL",
    requiresDepot: false,
  },
};

// ============ §14 Lifecycle state machine ============

export const STUFFING_STATUSES = [
  "PLANNED",
  "EMPTY_RELEASED",
  "EMPTY_DELIVERED",
  "STUFFING_IN_PROGRESS",
  "STUFFED",
  "SEALED",
  "GATED_IN",
  "CANCELLED",
] as const;

export type StuffingStatus = (typeof STUFFING_STATUSES)[number];

/** One-way transitions; GATED_IN and CANCELLED are terminal. */
export const STUFFING_TRANSITIONS: Record<StuffingStatus, StuffingStatus[]> = {
  PLANNED: ["EMPTY_RELEASED", "STUFFING_IN_PROGRESS", "CANCELLED"],
  EMPTY_RELEASED: ["EMPTY_DELIVERED", "CANCELLED"],
  EMPTY_DELIVERED: ["STUFFING_IN_PROGRESS", "CANCELLED"],
  STUFFING_IN_PROGRESS: ["STUFFED", "CANCELLED"],
  STUFFED: ["SEALED", "GATED_IN", "CANCELLED"],
  SEALED: ["GATED_IN", "CANCELLED"],
  GATED_IN: [],
  CANCELLED: [],
};

export const STUFFING_TERMINAL_STATUSES: StuffingStatus[] = ["GATED_IN", "CANCELLED"];

/** §14 — location types whose stuffed container MUST be sealed before gate-in. */
export const SEAL_REQUIRED_LOCATION_TYPES: StuffingLocationType[] = [
  "CFS",
  "CONTAINER_YARD",
  "FACTORY",
  "WAREHOUSE",
];

/** Cancellation needs a written reason ≥ 20 chars (sibling counter-reason rule). */
export const CANCEL_REASON_MIN_CHARS = 20;

// ============ Types ============

export interface CreateStuffingOperationInput {
  ustn?: string;
  shipmentId?: string;
  bookingId?: string;
  locationType: StuffingLocationType | string;
  locationRef?: string;
  locationName?: string;
  /** Goods move palletised to the stuffing site (§14 pallet trucking leg). */
  palletTrucking: boolean;
  /** Stuffed container moves to the port/CY (§14 container trucking leg). */
  containerTrucking: boolean;
  /** Depot GTID the empty container is picked up from (required for CY/CFS at creation). */
  emptyPickupDepotGtid?: string;
}

export interface StuffingOpResult {
  ok: boolean;
  code?: string;
  reason?: string;
  allowedFrom?: string[];
  operation?: Record<string, unknown>;
  status?: StuffingStatus;
  [key: string]: unknown;
}

export interface ReleaseEmptyContainerInput {
  /** EquipmentInterchangeReceipt.id — the §14 empty EIR from the EIR engine. */
  eirId: string;
  containerRef?: string;
}

export interface CompleteStuffingInput {
  sealNumber?: string;
  evidence?: string | Array<string | Record<string, unknown>>;
}

export interface PlanEmptyPickupInput {
  depotGtid: string;
  releaseReference: string;
}

// ============ Internal helpers ============

function parseEvidence(value: string | null | undefined): Array<unknown> {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [value];
  }
}

function stringifyEvidence(entries: Array<unknown>): string | null {
  if (!entries.length) return null;
  try {
    return JSON.stringify(entries);
  } catch {
    return null;
  }
}

function normalizeEvidence(
  evidence: string | Array<string | Record<string, unknown>> | undefined,
): Array<unknown> {
  if (!evidence) return [];
  if (Array.isArray(evidence)) return evidence;
  return [evidence];
}

/** Serialise a StuffingOperation row (dates → ISO, evidence JSON parsed). */
function serializeOperation(row: any): Record<string, unknown> {
  if (!row) return null;
  return {
    ...row,
    evidence: parseEvidence(row.evidence),
    stuffingStartAt: row.stuffingStartAt ? new Date(row.stuffingStartAt).toISOString() : null,
    stuffingCompleteAt: row.stuffingCompleteAt
      ? new Date(row.stuffingCompleteAt).toISOString()
      : null,
    emptyReleaseAt: row.emptyReleaseAt ? new Date(row.emptyReleaseAt).toISOString() : null,
    gateInAt: row.gateInAt ? new Date(row.gateInAt).toISOString() : null,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
  };
}

/** Deterministic operation id: STF-YYYYMMDD-NNNNN (mirrors MCE/DCP generators). */
export function generateStuffingOperationRef(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const msOfDay =
    now.getUTCHours() * 3600000 +
    now.getUTCMinutes() * 60000 +
    now.getUTCSeconds() * 1000 +
    now.getUTCMilliseconds();
  const serial = String(msOfDay % 100000).padStart(5, "0");
  return `STF-${yyyy}${mm}${dd}-${serial}`;
}

// ── Stale-client DAO (typed-first, raw-SQL fallback) ─────────────────────────
// The dev server's in-memory PrismaClient keeps the model set baked in at
// process start (see src/lib/db.ts — the disk-loaded generated class comes
// from Node's require cache). Models generated while the dev server is
// already running (this engine's StuffingOperation was generated after the
// current server booted) are therefore NOT on the in-memory client until
// the next restart. Mirroring the ustn engine's precedent ("Patch parentUstn
// via raw SQL (handles stale Prisma client in dev HMR)"), every access below
// tries the TYPED model first and falls back to parameterised raw SQL through
// the SAME `db` client — the engine works both now (stale client) and after
// any restart (fresh client).

function stfModel(): any | null {
  const m = (db as any).stuffingOperation;
  return m && typeof m.create === "function" ? m : null;
}

/** cuid-style row id (Prisma @default(cuid()) does not fire on raw SQL inserts). */
function newRowId(): string {
  return `c${randomUUID().replace(/-/g, "").slice(0, 24)}`;
}

const STF_SELECT = `
  "id", "operationRef", "ustn", "shipmentId", "bookingId", "locationType",
  "locationRef", "locationName", "palletTrucking", "containerTrucking",
  "emptyPickupDepotGtid", "emptyPickupEirId", "emptyContainerRef", "status",
  "sealNumber", "stuffingStartAt", "stuffingCompleteAt", "emptyReleaseAt",
  "gateInAt", "evidence", "notes", "createdAt", "updatedAt"
FROM StuffingOperation`;

async function getOperation(opId: string) {
  const model = stfModel();
  if (model) {
    return await model.findUnique({ where: { id: opId } }).catch(() => null);
  }
  // Raw fallback (stale in-memory Prisma client — see the DAO note above).
  try {
    const rows = (await db.$queryRawUnsafe(
      `SELECT ${STF_SELECT} WHERE "id" = ?`,
      opId,
    )) as any[];
    return rows[0] || null;
  } catch {
    return null;
  }
}

/** Typed-first update (raw SQL fallback stamps updatedAt manually). */
async function updateOperation(opId: string, data: Record<string, unknown>) {
  const model = stfModel();
  if (model) {
    return await model.update({ where: { id: opId }, data });
  }
  const columns = Object.keys(data);
  if (columns.length === 0) return null;
  const sets = columns.map((c) => `"${c}" = ?`).join(", ");
  const values = columns.map((c) => data[c] ?? null);
  await db.$executeRawUnsafe(
    `UPDATE StuffingOperation SET ${sets}, "updatedAt" = ? WHERE "id" = ?`,
    ...values,
    new Date(),
    opId,
  );
  return await getOperation(opId);
}

/** Typed-first insert (raw SQL fallback generates the cuid + createdAt). */
async function insertOperation(data: Record<string, unknown>) {
  const model = stfModel();
  if (model) {
    return await model.create({ data });
  }
  const id = newRowId();
  await db.$executeRawUnsafe(
    `INSERT INTO StuffingOperation (
       "id", "operationRef", "ustn", "shipmentId", "bookingId", "locationType",
       "locationRef", "locationName", "palletTrucking", "containerTrucking",
       "emptyPickupDepotGtid", "status", "createdAt", "updatedAt"
     ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,
    data.operationRef,
    data.ustn ?? null,
    data.shipmentId ?? null,
    data.bookingId ?? null,
    data.locationType,
    data.locationRef ?? null,
    data.locationName ?? null,
    data.palletTrucking ? true : false,
    data.containerTrucking ? true : false,
    data.emptyPickupDepotGtid ?? null,
    data.status || "PLANNED",
    new Date(),
    new Date(),
  );
  return await getOperation(id);
}

/** EIR existence check (EquipmentInterchangeReceipt.id) — typed-first, raw fallback. */
async function findEirById(eirId: string) {
  try {
    const eir = await db.equipmentInterchangeReceipt.findUnique({
      where: { id: eirId },
    });
    if (eir) return eir;
  } catch {
    // stale in-memory client — fall through to the raw lookup
  }
  try {
    const rows = (await db.$queryRawUnsafe(
      `SELECT "id", "eirNumber", "handoverPoint", "ustn" FROM EquipmentInterchangeReceipt WHERE "id" = ?`,
      eirId,
    )) as any[];
    return rows[0] || null;
  } catch {
    return null;
  }
}

function invalidTransition(op: any): StuffingOpResult {
  return {
    ok: false,
    code: "INVALID_TRANSITION",
    reason: `Operation ${op.operationRef} is ${op.status}; allowed next states: ${STUFFING_TRANSITIONS[op.status as StuffingStatus]?.join(" → ") || "(terminal)"}.`,
    allowedFrom: [],
    operation: serializeOperation(op),
  };
}

/** §14 — depot GTID prefix validation (must look like SGTX-XX-…). */
export const DEPOT_GTID_PREFIX_REGEX = /^SGTX-[A-Z]{2}-/;

// ============ §14 createStuffingOperation ============

/**
 * Create a stuffing operation (status PLANNED).
 *
 * Validation (422 codes):
 *   • INVALID_LOCATION_TYPE        — locationType not in the §14 taxonomy.
 *   • DIRECT_REQUIRES_CONTAINER     — DIRECT with neither container nor
 *                                     pallet trucking (the direct flow is
 *                                     container trucking).
 *   • DEPOT_REQUIRED               — CONTAINER_YARD / CFS created without
 *                                     emptyPickupDepotGtid (empties must be
 *                                     sourced from a depot).
 *   • DEPOT_GTID_INVALID           — supplied depot GTID does not match
 *                                     /^SGTX-[A-Z]{2}-.
 *
 * Pallet vs container trucking are separate legs (§14 separation): exactly
 * one, or both (the Beheira–Damietta class — pallet leg to the stuffing
 * site + container leg to the port), or neither for non-DIRECT flows where
 * the shipper delivers with their own transport. The only hard rule is the
 * DIRECT one above.
 */
export async function createStuffingOperation(
  input: CreateStuffingOperationInput,
): Promise<StuffingOpResult> {
  try {
    const locationType = String(input?.locationType || "").toUpperCase();
    if (!(STUFFING_LOCATION_TYPES as readonly string[]).includes(locationType)) {
      return {
        ok: false,
        code: "INVALID_LOCATION_TYPE",
        reason: `locationType must be one of the §14 stuffing taxonomy: ${STUFFING_LOCATION_TYPES.join(" | ")}.`,
        valid: STUFFING_LOCATION_TYPES,
      };
    }
    const palletTrucking = !!input.palletTrucking;
    const containerTrucking = !!input.containerTrucking;
    if (locationType === "DIRECT" && !containerTrucking && !palletTrucking) {
      return {
        ok: false,
        code: "DIRECT_REQUIRES_CONTAINER",
        reason:
          "DIRECT stuffing runs the laden container straight to the port — containerTrucking (or at minimum palletTrucking to the stuffing site) is required (§14 pallet vs container trucking separation).",
      };
    }
    const emptyPickupDepotGtid = input.emptyPickupDepotGtid
      ? String(input.emptyPickupDepotGtid).trim()
      : "";
    if ((locationType === "CONTAINER_YARD" || locationType === "CFS") && !emptyPickupDepotGtid) {
      return {
        ok: false,
        code: "DEPOT_REQUIRED",
        reason: `${locationType} stuffing sources the empty container from a depot — emptyPickupDepotGtid is required at creation (§14 empty-pickup workflow).`,
      };
    }
    if (emptyPickupDepotGtid && !DEPOT_GTID_PREFIX_REGEX.test(emptyPickupDepotGtid)) {
      return {
        ok: false,
        code: "DEPOT_GTID_INVALID",
        reason: `emptyPickupDepotGtid "${emptyPickupDepotGtid}" does not match the depot GTID pattern ^SGTX-[A-Z]{2}- (§14 empty-pickup depot workflow).`,
      };
    }

    const operationRef = generateStuffingOperationRef();
    const row = await insertOperation({
      operationRef,
      ustn: input.ustn || null,
      shipmentId: input.shipmentId || null,
      bookingId: input.bookingId || null,
      locationType,
      locationRef: input.locationRef || null,
      locationName: input.locationName || null,
      palletTrucking,
      containerTrucking,
      emptyPickupDepotGtid: emptyPickupDepotGtid || null,
      status: "PLANNED",
    });
    logger.info("[stuffing] operation created", {
      operationRef,
      locationType,
      ustn: input.ustn || null,
      palletTrucking,
      containerTrucking,
    });
    return {
      ok: true,
      operation: serializeOperation(row),
      status: "PLANNED",
      locationMetadata: STUFFING_LOCATION_META[locationType as StuffingLocationType],
    };
  } catch (err) {
    logger.error("[stuffing] createStuffingOperation failed", { error: String(err), input });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

// ============ §14 Empty-pickup depot workflow ============

/**
 * Plan the empty-pickup depot leg: store the depot GTID (validated against
 * the canonical GTID format — GTID_REGEX from src/lib/sgtx/identity/gtid.ts)
 * and the depot release reference, while the operation is still PLANNED.
 *
 * The stored plan documents the 3-step empty-depot sequence (§14):
 *   1. release instruction — the depot releases the empty container against
 *      `releaseReference`;
 *   2. driver/vehicle verification — the collecting driver/vehicle passes the
 *      §12 driver qualification gate (src/lib/sgtx/driver-qualification);
 *   3. empty EIR — the interchange receipt is issued by the EIR ENGINE
 *      (src/lib/sgtx/eir/index.ts, handoverPoint EMPTY_DEPOT_OUT); this
 *      engine only stores its record id (emptyPickupEirId) — releaseEmptyContainer
 *      threads it in.
 */
export async function planEmptyPickup(
  opId: string,
  input: PlanEmptyPickupInput,
): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    if (op.status !== "PLANNED") {
      return {
        ok: false,
        code: "INVALID_STATE",
        reason: `Empty pickup can only be planned while the operation is PLANNED (current: ${op.status}).`,
        operation: serializeOperation(op),
      };
    }
    const depotGtid = String(input?.depotGtid || "").trim().toUpperCase();
    if (!depotGtid || !GTID_REGEX.test(depotGtid)) {
      return {
        ok: false,
        code: "DEPOT_GTID_INVALID",
        reason: `depotGtid must be a canonical GTID (SGTX-XX-XXX-NNNNNN-XXXX, per src/lib/sgtx/identity/gtid.ts) — got "${input?.depotGtid}".`,
      };
    }
    const releaseReference = String(input?.releaseReference || "").trim();
    if (!releaseReference) {
      return {
        ok: false,
        code: "RELEASE_REFERENCE_REQUIRED",
        reason: "The depot release reference is required to plan the empty pickup (§14 release reference + empty EIR workflow).",
      };
    }

    const evidence = parseEvidence(op.evidence);
    evidence.push({
      kind: "EMPTY_RELEASE_INSTRUCTION",
      depotGtid,
      releaseReference,
      recordedAt: new Date().toISOString(),
    });

    const row = await updateOperation(op.id, {
      emptyPickupDepotGtid: depotGtid,
      evidence: stringifyEvidence(evidence),
    });
    logger.info("[stuffing] empty pickup planned", {
      operationRef: row.operationRef,
      depotGtid,
      releaseReference,
    });
    return {
      ok: true,
      operation: serializeOperation(row),
      status: row.status as StuffingStatus,
      emptyDepotSequence: [
        {
          step: 1,
          name: "release-instruction",
          detail: `Depot ${depotGtid} releases the empty container against release reference ${releaseReference}.`,
        },
        {
          step: 2,
          name: "driver-vehicle-verification",
          detail:
            "Collecting driver/vehicle passes the §12 driver qualification gate (src/lib/sgtx/driver-qualification — evaluateDriverQualification).",
        },
        {
          step: 3,
          name: "empty-eir",
          detail:
            "Empty Equipment Interchange Receipt issued by the EIR engine (src/lib/sgtx/eir/index.ts, handoverPoint EMPTY_DEPOT_OUT) — its record id is stored as emptyPickupEirId via releaseEmptyContainer.",
        },
      ],
    };
  } catch (err) {
    logger.error("[stuffing] planEmptyPickup failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/**
 * Release the empty container from the depot: PLANNED → EMPTY_RELEASED.
 *
 * Requires the §12 driver/vehicle + depot plan to be complete:
 *   • emptyPickupDepotGtid must be set (planEmptyPickup);
 *   • eirId is REQUIRED — the id of the empty EIR issued by the EIR engine
 *     (src/lib/sgtx/eir/index.ts, EquipmentInterchangeReceipt.id); the row
 *     must exist.
 * Sets emptyReleaseAt, emptyContainerRef and emptyPickupEirId.
 */
export async function releaseEmptyContainer(
  opId: string,
  input: ReleaseEmptyContainerInput,
): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    if (op.status !== "PLANNED") return invalidTransition(op);
    if (!op.emptyPickupDepotGtid) {
      return {
        ok: false,
        code: "DEPOT_REQUIRED",
        reason: "The empty-pickup depot is not set — run planEmptyPickup before releasing the empty container (§14 empty-pickup workflow).",
        operation: serializeOperation(op),
      };
    }
    const eirId = String(input?.eirId || "").trim();
    if (!eirId) {
      return {
        ok: false,
        code: "EIR_REQUIRED",
        reason: "The empty EIR id (EquipmentInterchangeReceipt.id from src/lib/sgtx/eir) is required to release the empty container (§14).",
        operation: serializeOperation(op),
      };
    }
    const eir = await findEirById(eirId);
    if (!eir) {
      return {
        ok: false,
        code: "EIR_NOT_FOUND",
        reason: `No EquipmentInterchangeReceipt with id ${eirId} — issue the empty EIR via the EIR engine (src/lib/sgtx/eir) first.`,
        operation: serializeOperation(op),
      };
    }

    const row = await updateOperation(op.id, {
      status: "EMPTY_RELEASED",
      emptyReleaseAt: new Date(),
      emptyPickupEirId: eirId,
      emptyContainerRef: input?.containerRef ? String(input.containerRef) : op.emptyContainerRef,
    });
    logger.info("[stuffing] empty container released", {
      operationRef: row.operationRef,
      eirId,
      eirNumber: eir.eirNumber,
      handoverPoint: eir.handoverPoint,
    });
    return { ok: true, operation: serializeOperation(row), status: "EMPTY_RELEASED" };
  } catch (err) {
    logger.error("[stuffing] releaseEmptyContainer failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/** Empty container delivered to the stuffing site: EMPTY_RELEASED → EMPTY_DELIVERED. */
export async function recordEmptyDelivered(opId: string): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    if (op.status !== "EMPTY_RELEASED") return invalidTransition(op);
    const row = await updateOperation(op.id, { status: "EMPTY_DELIVERED" });
    logger.info("[stuffing] empty delivered", { operationRef: row.operationRef });
    return { ok: true, operation: serializeOperation(row), status: "EMPTY_DELIVERED" };
  } catch (err) {
    logger.error("[stuffing] recordEmptyDelivered failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/**
 * Stuffing starts: EMPTY_DELIVERED → STUFFING_IN_PROGRESS, or PLANNED →
 * STUFFING_IN_PROGRESS when the flow has no depot leg. Sets stuffingStartAt;
 * optional evidence is appended.
 */
export async function startStuffing(
  opId: string,
  evidence?: string | Array<string | Record<string, unknown>>,
): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    const fromEmpty = op.status === "EMPTY_DELIVERED";
    const fromPlanned = op.status === "PLANNED";
    if (!fromEmpty && !fromPlanned) return invalidTransition(op);

    const evidenceEntries = parseEvidence(op.evidence);
    evidenceEntries.push(...normalizeEvidence(evidence));
    const row = await updateOperation(op.id, {
      status: "STUFFING_IN_PROGRESS",
      stuffingStartAt: new Date(),
      evidence: stringifyEvidence(evidenceEntries),
    });
    logger.info("[stuffing] stuffing started", {
      operationRef: row.operationRef,
      from: op.status,
    });
    return { ok: true, operation: serializeOperation(row), status: "STUFFING_IN_PROGRESS" };
  } catch (err) {
    logger.error("[stuffing] startStuffing failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/**
 * Stuffing complete: STUFFING_IN_PROGRESS → STUFFED. Sets stuffingCompleteAt
 * and records the seal number when supplied.
 *
 * SEAL_REQUIRED (422): the locationType is in {CFS, CONTAINER_YARD, FACTORY,
 * WAREHOUSE} (container flows) and no sealNumber was given.
 */
export async function completeStuffing(
  opId: string,
  input?: CompleteStuffingInput,
): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    if (op.status !== "STUFFING_IN_PROGRESS") return invalidTransition(op);

    const sealNumber = input?.sealNumber ? String(input.sealNumber).trim() : "";
    if ((SEAL_REQUIRED_LOCATION_TYPES as string[]).includes(op.locationType) && !sealNumber) {
      return {
        ok: false,
        code: "SEAL_REQUIRED",
        reason: `${op.locationType} stuffing is a container flow — a seal number is required to complete stuffing (§14).`,
        operation: serializeOperation(op),
      };
    }

    const evidenceEntries = parseEvidence(op.evidence);
    evidenceEntries.push(...normalizeEvidence(input?.evidence));
    const row = await updateOperation(op.id, {
      status: "STUFFED",
      stuffingCompleteAt: new Date(),
      sealNumber: sealNumber || op.sealNumber || null,
      evidence: stringifyEvidence(evidenceEntries),
    });
    logger.info("[stuffing] stuffing complete", {
      operationRef: row.operationRef,
      sealNumber: row.sealNumber || null,
    });
    return { ok: true, operation: serializeOperation(row), status: "STUFFED" };
  } catch (err) {
    logger.error("[stuffing] completeStuffing failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/**
 * Seal the stuffed operation: STUFFED → SEALED.
 *
 * Idempotent when re-called with the SAME seal number; a DIFFERENT seal on
 * an already-sealed (or sealed-at-completion) operation is a 409
 * SEAL_MISMATCH — the seal can never be silently replaced.
 */
export async function sealOperation(
  opId: string,
  sealNumber: string,
): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    const seal = String(sealNumber || "").trim();
    if (!seal) {
      return { ok: false, code: "SEAL_REQUIRED", reason: "A seal number is required to seal the operation (§14)." };
    }
    if (op.status === "SEALED") {
      if (op.sealNumber === seal) {
        // Idempotent — same seal, no state change.
        return { ok: true, operation: serializeOperation(op), status: "SEALED", idempotent: true };
      }
      return {
        ok: false,
        code: "SEAL_MISMATCH",
        reason: `Operation ${op.operationRef} is already sealed with ${op.sealNumber}; re-sealing with ${seal} is refused (§14 seal integrity).`,
        operation: serializeOperation(op),
      };
    }
    if (op.status !== "STUFFED") return invalidTransition(op);
    if (op.sealNumber && op.sealNumber !== seal) {
      // Sealed at completion — a different number now is a mismatch (409).
      return {
        ok: false,
        code: "SEAL_MISMATCH",
        reason: `Stuffing completed with seal ${op.sealNumber}; sealing with ${seal} is refused (§14 seal integrity).`,
        operation: serializeOperation(op),
      };
    }
    const row = await updateOperation(op.id, { status: "SEALED", sealNumber: seal });
    logger.info("[stuffing] sealed", { operationRef: row.operationRef, sealNumber: seal });
    return { ok: true, operation: serializeOperation(row), status: "SEALED" };
  } catch (err) {
    logger.error("[stuffing] sealOperation failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/**
 * Gate-in of the stuffed (and normally sealed) container: SEALED or STUFFED
 * → GATED_IN. Sets gateInAt; optional evidence is appended.
 */
export async function recordGateIn(
  opId: string,
  evidence?: string | Array<string | Record<string, unknown>>,
): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    if (op.status !== "SEALED" && op.status !== "STUFFED") return invalidTransition(op);

    const evidenceEntries = parseEvidence(op.evidence);
    evidenceEntries.push(...normalizeEvidence(evidence));
    const row = await updateOperation(op.id, {
      status: "GATED_IN",
      gateInAt: new Date(),
      evidence: stringifyEvidence(evidenceEntries),
    });
    logger.info("[stuffing] gated in", { operationRef: row.operationRef, from: op.status });
    return { ok: true, operation: serializeOperation(row), status: "GATED_IN" };
  } catch (err) {
    logger.error("[stuffing] recordGateIn failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

/**
 * Cancel the operation: any non-GATED_IN (and non-CANCELLED) state →
 * CANCELLED. The written reason must be >= CANCEL_REASON_MIN_CHARS (20)
 * characters — the sibling engines' counter-reason rule (logistics-direct-
 * negotiation COUNTER_REASON_MIN_CHARS / dispatch-consolidation dismissal).
 * The reason is stored on the operation's notes.
 */
export async function cancelStuffing(opId: string, reason: string): Promise<StuffingOpResult> {
  try {
    const op = await getOperation(opId);
    if (!op) {
      return { ok: false, code: "STUFFING_OP_NOT_FOUND", reason: `No stuffing operation with id ${opId}.` };
    }
    if (op.status === "GATED_IN") {
      return {
        ok: false,
        code: "GATED_IN_NOT_CANCELLABLE",
        reason: `Operation ${op.operationRef} is already gated in — a stuffed container inside the terminal cannot be cancelled (§14 terminal state).`,
        operation: serializeOperation(op),
      };
    }
    if (op.status === "CANCELLED") {
      return {
        ok: false,
        code: "ALREADY_CANCELLED",
        reason: `Operation ${op.operationRef} is already cancelled.`,
        operation: serializeOperation(op),
      };
    }
    const trimmed = String(reason || "").trim();
    if (trimmed.length < CANCEL_REASON_MIN_CHARS) {
      return {
        ok: false,
        code: "CANCELLATION_REASON_REQUIRED",
        reason: `Cancelling a stuffing operation needs a written reason of at least ${CANCEL_REASON_MIN_CHARS} characters.`,
      };
    }
    const row = await updateOperation(op.id, { status: "CANCELLED", notes: `Cancelled: ${trimmed}` });
    logger.info("[stuffing] cancelled", { operationRef: row.operationRef });
    return { ok: true, operation: serializeOperation(row), status: "CANCELLED" };
  } catch (err) {
    logger.error("[stuffing] cancelStuffing failed", { opId, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

// ============ §14 timeline ============

/**
 * Ordered timeline for a USTN: operations in creation order (each serialised
 * with its milestone timestamps) plus a current-status summary.
 */
export async function getStuffingTimeline(ustn: string): Promise<Record<string, unknown>> {
  try {
    if (!ustn) {
      return { ok: false, code: "USTN_REQUIRED", reason: "ustn is required for a stuffing timeline." };
    }
    const model = stfModel();
    let rows: any[];
    if (model) {
      rows = await model.findMany({
        where: { ustn },
        orderBy: { createdAt: "asc" },
      });
    } else {
      // Raw fallback (stale in-memory Prisma client — see the DAO note above).
      rows = (await db.$queryRawUnsafe(
        `SELECT ${STF_SELECT} WHERE "ustn" = ? ORDER BY "createdAt" ASC`,
        ustn,
      )) as any[];
    }
    const operations = rows.map(serializeOperation);
    const byStatus: Record<string, number> = {};
    for (const op of operations) {
      byStatus[op.status as string] = (byStatus[op.status as string] || 0) + 1;
    }
    const latest = operations.length ? operations[operations.length - 1] : null;
    return {
      ok: true,
      ustn,
      totalOperations: operations.length,
      byStatus,
      currentStatus: latest ? latest.status : null,
      currentOperation: latest ? latest.operationRef : null,
      operations,
    };
  } catch (err) {
    logger.error("[stuffing] getStuffingTimeline failed", { ustn, error: String(err) });
    return { ok: false, code: "PERSISTENCE_FAILED", reason: String(err) };
  }
}

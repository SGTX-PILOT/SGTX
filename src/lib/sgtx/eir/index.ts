// @ts-nocheck
/**
 * SGTX — §14 Equipment Interchange Receipt (EIR) Engine + §15 Gate Workflows
 * ============================================================================
 * Master Logistics Architecture Corrective Baseline §14/§15 P0 — the EIR
 * entity for the FOUR custody handover points, and the THREE gate workflows
 * that compose gate events + EIR into one chain:
 *
 *   1. EMPTY_DEPOT_OUT     — empty container released by the depot to a trucker
 *   2. EXPORT_GATE_IN      — laden container admitted into the terminal
 *   3. IMPORT_GATE_OUT     — laden container released out of the terminal
 *   (4. EMPTY_RETURN_GATE_IN — handled through the generic issueEir API)
 *
 * EIR lifecycle (state machine):
 *   ISSUED → ACKNOWLEDGED            (owner acknowledges condition/equipment)
 *   ISSUED|ACKNOWLEDGED → DISPUTED   (condition/seal disagreement)
 *   DISPUTED blocks acknowledge (409-style code EIR_DISPUTED).
 *
 * §15 workflow composition: each workflow records its §15 gate events
 * (evidence sources: TERMINAL_API / DRIVER_APP / OPERATOR / EIR) via the
 * gate-events engine, then issues the §14 EIR, and links the accepted event
 * ↔ EIR both ways. CustodyTransfer rows are NOT written here — the custody
 * engine owns them; this engine returns eirId + gate event ids for linkage.
 *
 * §27 idempotency (root-cause fix): every workflow derives a DETERMINISTIC
 * runId from its inputs, embedded in each event's idempotencyKey —
 * re-running the workflow with the same inputs does NOT duplicate events,
 * and does not issue a second EIR (existing EIR is returned instead).
 *
 * All DB writes are defensive (try/catch, never throw to caller).
 * ============================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { recordGateEvent } from "@/lib/sgtx/gate-events";

// ============ Constants ============

/** §14 — the four custody handover points where an EIR applies. */
export const HANDOVER_POINTS = [
  "EMPTY_DEPOT_OUT",
  "EXPORT_GATE_IN",
  "IMPORT_GATE_OUT",
  "EMPTY_RETURN_GATE_IN",
] as const;

export type HandoverPoint = (typeof HANDOVER_POINTS)[number];

/** §14 — equipment condition at interchange. */
export const EIR_CONDITIONS = ["GOOD", "DAMAGED", "DIRTY", "UNKNOWN"] as const;
export type EirCondition = (typeof EIR_CONDITIONS)[number];

/** §14 — seal condition at interchange. */
export const SEAL_CONDITIONS = ["INTACT", "BROKEN", "MISSING"] as const;
export type SealCondition = (typeof SEAL_CONDITIONS)[number];

/** §14 — EIR lifecycle status. */
export const EIR_STATUSES = ["ISSUED", "ACKNOWLEDGED", "DISPUTED"] as const;
export type EirStatus = (typeof EIR_STATUSES)[number];

// ============ Types ============

export interface IssueEirInput {
  handoverPoint: HandoverPoint | string;
  ustn: string;
  equipmentRef?: string;
  equipmentType?: string;
  issuingPartyGtid: string;
  receivingPartyGtid: string;
  issuingRole?: string;
  receivingRole?: string;
  condition?: EirCondition | string;
  damageNotes?: string;
  cleaningRequired?: boolean;
  photos?: Array<string | Record<string, unknown>>;
  inspectorName?: string;
  driverId?: string;
  vehicleRef?: string;
  sealNumber?: string;
  sealCondition?: SealCondition | string;
  gateEventId?: string;
  transportOrderId?: string;
  custodyTransferId?: string;
  repairCostUsd?: number;
  cleaningCostUsd?: number;
  metadata?: Record<string, unknown> | string;
}

export interface EirResult {
  ok: boolean;
  eirId?: string;
  eir?: Record<string, unknown>;
  reason?: string;
  code?: string;
}

// ============ Internal helpers ============

function parseJson(value: string | null | undefined): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

function stringifyJson(value: unknown): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value; // pre-encoded JSON
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

/** Serialise an EIR row (dates → ISO, JSON columns parsed). */
function serializeEir(r: any): Record<string, unknown> {
  return {
    id: r.id,
    eirNumber: r.eirNumber,
    handoverPoint: r.handoverPoint,
    ustn: r.ustn,
    equipmentRef: r.equipmentRef,
    equipmentType: r.equipmentType,
    issuingPartyGtid: r.issuingPartyGtid,
    receivingPartyGtid: r.receivingPartyGtid,
    issuingRole: r.issuingRole,
    receivingRole: r.receivingRole,
    condition: r.condition,
    damageNotes: r.damageNotes,
    cleaningRequired: r.cleaningRequired,
    photos: parseJson(r.photos),
    inspectorName: r.inspectorName,
    inspectionAt: r.inspectionAt?.toISOString?.() ?? r.inspectionAt,
    gateEventId: r.gateEventId,
    transportOrderId: r.transportOrderId,
    custodyTransferId: r.custodyTransferId,
    driverId: r.driverId,
    vehicleRef: r.vehicleRef,
    sealNumber: r.sealNumber,
    sealCondition: r.sealCondition,
    receiptTime: r.receiptTime?.toISOString?.() ?? r.receiptTime,
    ownerAcknowledgedAt: r.ownerAcknowledgedAt?.toISOString?.() ?? r.ownerAcknowledgedAt,
    ownerAcknowledgeGtid: r.ownerAcknowledgeGtid,
    repairCostUsd: r.repairCostUsd,
    cleaningCostUsd: r.cleaningCostUsd,
    status: r.status,
    metadata: parseJson(r.metadata),
    createdAt: r.createdAt?.toISOString?.() ?? r.createdAt,
    updatedAt: r.updatedAt?.toISOString?.() ?? r.updatedAt,
  };
}

/** Random 6-char uppercase alphanumeric suffix for eirNumber. */
function random6(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no ambiguous chars
  let s = "";
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

/**
 * Deterministic 64-bit-ish workflow run id (two FNV-1a passes, 16 hex chars).
 * Same inputs → same runId → same idempotencyKeys → §27 no duplicate events,
 * and no duplicate workflow EIR.
 */
function fnv1a(str: string, basis: number): string {
  let h = basis >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

function deriveRunId(workflow: string, input: Record<string, unknown>): string {
  // Canonicalise: only defined values, keys sorted — stable across calls.
  const keys = Object.keys(input)
    .filter((k) => input[k] !== undefined && input[k] !== null)
    .sort();
  const canonical = keys.map((k) => `${k}=${String(input[k])}`).join("|");
  const seed = `${workflow}::${canonical}`;
  return fnv1a(seed, 0x811c9dc5) + fnv1a(seed, 0x9747b28c);
}

// ============ §14 Core lifecycle ============

/**
 * Issue an EIR at one of the four custody handover points. Generates
 * `EIR-{year}-{random6}` (uniqueness retried 3×), stamps inspectionAt when an
 * inspector name is present, and returns the created record.
 */
export async function issueEir(input: IssueEirInput): Promise<EirResult> {
  try {
    if (!input?.handoverPoint) return { ok: false, code: "INVALID", reason: "handoverPoint required" };
    if (!(HANDOVER_POINTS as readonly string[]).includes(input.handoverPoint)) {
      return { ok: false, code: "UNKNOWN_HANDOVER_POINT", reason: `unknown handoverPoint: ${input.handoverPoint} (expected one of ${HANDOVER_POINTS.join("|")})` };
    }
    if (!input?.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };
    if (!input?.issuingPartyGtid || !input?.receivingPartyGtid) {
      return { ok: false, code: "INVALID", reason: "issuingPartyGtid and receivingPartyGtid required" };
    }
    if (input.condition != null && !(EIR_CONDITIONS as readonly string[]).includes(input.condition)) {
      return { ok: false, code: "UNKNOWN_CONDITION", reason: `unknown condition: ${input.condition} (expected one of ${EIR_CONDITIONS.join("|")})` };
    }
    if (input.sealCondition != null && !(SEAL_CONDITIONS as readonly string[]).includes(input.sealCondition)) {
      return { ok: false, code: "UNKNOWN_SEAL_CONDITION", reason: `unknown sealCondition: ${input.sealCondition} (expected one of ${SEAL_CONDITIONS.join("|")})` };
    }
    const year = new Date().getFullYear();
    let lastError: any = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      const eirNumber = `EIR-${year}-${random6()}`;
      try {
        const now = new Date();
        const created = await db.equipmentInterchangeReceipt.create({
          data: {
            eirNumber,
            handoverPoint: input.handoverPoint,
            ustn: input.ustn,
            equipmentRef: input.equipmentRef ?? null,
            equipmentType: input.equipmentType ?? null,
            issuingPartyGtid: input.issuingPartyGtid,
            receivingPartyGtid: input.receivingPartyGtid,
            issuingRole: input.issuingRole ?? null,
            receivingRole: input.receivingRole ?? null,
            condition: input.condition ?? "GOOD",
            damageNotes: input.damageNotes ?? null,
            cleaningRequired: input.cleaningRequired ?? false,
            photos: Array.isArray(input.photos) ? JSON.stringify(input.photos) : stringifyJson(input.photos),
            inspectorName: input.inspectorName ?? null,
            inspectionAt: input.inspectorName ? now : null,
            gateEventId: input.gateEventId ?? null,
            transportOrderId: input.transportOrderId ?? null,
            custodyTransferId: input.custodyTransferId ?? null,
            driverId: input.driverId ?? null,
            vehicleRef: input.vehicleRef ?? null,
            sealNumber: input.sealNumber ?? null,
            sealCondition: input.sealCondition ?? null,
            status: "ISSUED",
            metadata: stringifyJson(input.metadata),
          },
        });
        logger.info("[eir] issued", { eirId: created.id, eirNumber, handoverPoint: input.handoverPoint, ustn: input.ustn });
        return { ok: true, eirId: created.id, eir: serializeEir(created) };
      } catch (e: any) {
        lastError = e;
        if (e?.code === "P2002" && String(e?.message || "").includes("eirNumber")) {
          continue; // eirNumber collision — retry with a fresh random suffix
        }
        throw e;
      }
    }
    throw new Error(`eirNumber uniqueness exhausted after 3 attempts: ${lastError?.message || "unknown"}`);
  } catch (e: any) {
    logger.error("[eir] issueEir failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** ISSUED → ACKNOWLEDGED (owner stamp). Disputed EIRs are blocked (§14). */
export async function acknowledgeEir(input: { id?: string; ownerAcknowledgeGtid?: string }): Promise<EirResult> {
  try {
    if (!input?.id) return { ok: false, code: "INVALID", reason: "id required" };
    if (!input?.ownerAcknowledgeGtid) return { ok: false, code: "INVALID", reason: "ownerAcknowledgeGtid required" };
    const eir = await db.equipmentInterchangeReceipt.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!eir) return { ok: false, code: "EIR_NOT_FOUND", reason: `EIR not found: ${input.id}` };

    if (eir.status === "DISPUTED") {
      // §14: a disputed EIR cannot be acknowledged until the dispute resolves.
      return { ok: false, code: "EIR_DISPUTED", reason: "EIR is disputed — acknowledge blocked" };
    }
    if (eir.status === "ACKNOWLEDGED") {
      return { ok: false, code: "INVALID_STATE", reason: "EIR already acknowledged" };
    }

    const now = new Date();
    const updated = await db.equipmentInterchangeReceipt.update({
      where: { id: eir.id },
      data: {
        status: "ACKNOWLEDGED",
        ownerAcknowledgedAt: now,
        ownerAcknowledgeGtid: input.ownerAcknowledgeGtid,
      },
    });
    logger.info("[eir] acknowledged", { eirId: eir.id, ownerAcknowledgeGtid: input.ownerAcknowledgeGtid });
    return { ok: true, eirId: updated.id, eir: serializeEir(updated) };
  } catch (e: any) {
    logger.error("[eir] acknowledgeEir failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** ISSUED|ACKNOWLEDGED → DISPUTED (reason stored in metadata JSON). */
export async function disputeEir(input: { id?: string; reason?: string }): Promise<EirResult> {
  try {
    if (!input?.id) return { ok: false, code: "INVALID", reason: "id required" };
    if (!input?.reason) return { ok: false, code: "INVALID", reason: "reason required" };
    const eir = await db.equipmentInterchangeReceipt.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!eir) return { ok: false, code: "EIR_NOT_FOUND", reason: `EIR not found: ${input.id}` };

    if (eir.status === "DISPUTED") {
      return { ok: false, code: "INVALID_STATE", reason: "EIR already disputed" };
    }

    // Merge the dispute into the existing metadata JSON.
    let meta: Record<string, unknown> = {};
    if (eir.metadata) {
      const parsed = parseJson(eir.metadata);
      if (parsed && typeof parsed === "object") meta = parsed as Record<string, unknown>;
    }
    meta.disputeReason = input.reason;
    meta.disputedAt = new Date().toISOString();

    const updated = await db.equipmentInterchangeReceipt.update({
      where: { id: eir.id },
      data: { status: "DISPUTED", metadata: JSON.stringify(meta) },
    });
    logger.info("[eir] disputed", { eirId: eir.id, reason: input.reason });
    return { ok: true, eirId: updated.id, eir: serializeEir(updated) };
  } catch (e: any) {
    logger.error("[eir] disputeEir failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** Fetch a single EIR by id. */
export async function getEir(input: { id?: string }): Promise<EirResult> {
  try {
    if (!input?.id) return { ok: false, code: "INVALID", reason: "id required" };
    const eir = await db.equipmentInterchangeReceipt.findUnique({ where: { id: input.id } }).catch(() => null);
    if (!eir) return { ok: false, code: "EIR_NOT_FOUND", reason: `EIR not found: ${input.id}` };
    return { ok: true, eirId: eir.id, eir: serializeEir(eir) };
  } catch (e: any) {
    logger.error("[eir] getEir failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/** List EIRs (filter by ustn / equipmentRef / handoverPoint). */
export async function listEirs(input: { ustn?: string; equipmentRef?: string; handoverPoint?: string }): Promise<{
  ok: boolean;
  eirs?: Array<Record<string, unknown>>;
  count?: number;
  reason?: string;
  code?: string;
}> {
  try {
    const where: Record<string, unknown> = {};
    if (input?.ustn) where.ustn = input.ustn;
    if (input?.equipmentRef) where.equipmentRef = input.equipmentRef;
    if (input?.handoverPoint) {
      if (!(HANDOVER_POINTS as readonly string[]).includes(input.handoverPoint)) {
        return { ok: false, code: "UNKNOWN_HANDOVER_POINT", reason: `unknown handoverPoint: ${input.handoverPoint} (expected one of ${HANDOVER_POINTS.join("|")})` };
      }
      where.handoverPoint = input.handoverPoint;
    }
    if (Object.keys(where).length === 0) {
      return { ok: false, code: "INVALID", reason: "at least one filter required (ustn, equipmentRef or handoverPoint)" };
    }
    const eirs = await db.equipmentInterchangeReceipt.findMany({
      where,
      orderBy: { receiptTime: "desc" },
      take: 100,
    });
    return { ok: true, count: eirs.length, eirs: eirs.map((r: any) => serializeEir(r)) };
  } catch (e: any) {
    logger.error("[eir] listEirs failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ §15 Workflow composites ============

/**
 * Shared workflow runner — records the §15 event chain with deterministic
 * idempotency keys (`{workflow}:{runId}:{eventType}`), then issues the §14
 * EIR, links the accepted event ↔ EIR, and returns the full chain.
 *
 * Re-running with the same inputs: every event resolves to DUPLICATE and the
 * existing EIR is returned — no new physical rows (§27 semantics).
 */
async function runGateWorkflow(params: {
  workflow: string;
  handoverPoint: HandoverPoint;
  runInputs: Record<string, unknown>;
  ustn: string;
  equipmentRef?: string;
  facilityGtid: string;
  actorGtid: string;
  driverId?: string;
  vehicleRef?: string;
  eventChain: Array<{ eventType: string; evidenceSource: string; operatorRequired: boolean }>;
  eirInput: Record<string, unknown>;
}): Promise<{
  ok: boolean;
  runId?: string;
  workflow?: string;
  handoverPoint?: string;
  events?: Array<Record<string, unknown>>;
  eir?: Record<string, unknown>;
  eirId?: string;
  reason?: string;
  code?: string;
}> {
  try {
    const runId = deriveRunId(params.workflow, params.runInputs);
    const now = new Date();
    const events: Array<Record<string, unknown>> = [];

    // — 1) §15 gate event chain (each with its own deterministic key) —
    for (const step of params.eventChain) {
      const res = await recordGateEvent({
        ustn: params.ustn,
        gateLocation: params.facilityGtid,
        eventType: step.eventType,
        evidenceSource: step.evidenceSource,
        sourceSystem: `SGTX_GATE_WORKFLOW:${params.workflow}`,
        operatorGtid: step.operatorRequired ? params.actorGtid : undefined,
        equipmentRef: params.equipmentRef,
        driverId: params.driverId,
        vehicleRef: params.vehicleRef,
        eventTime: now,
        idempotencyKey: `${params.workflow}:${runId}:${step.eventType}`,
        metadata: { workflow: params.workflow, runId },
      });
      if (!res.ok) {
        return {
          ok: false,
          code: res.code || "GATE_EVENT_REJECTED",
          reason: `gate event ${step.eventType} rejected: ${res.reason}`,
          workflow: params.workflow,
          runId,
          events,
        };
      }
      events.push({
        eventType: step.eventType,
        status: res.status,
        eventId: res.eventId,
        duplicateOfId: res.duplicateOfId,
        event: res.event,
      });
    }

    // — 2) §14 EIR (idempotent: reuse the EIR from this runId if re-run) —
    const existingEir = await db.equipmentInterchangeReceipt
      .findFirst({
        where: {
          ustn: params.ustn,
          handoverPoint: params.handoverPoint,
          ...(params.equipmentRef ? { equipmentRef: params.equipmentRef } : {}),
          metadata: { contains: `"workflowRunId":"${runId}"` },
        },
      })
      .catch(() => null);
    if (existingEir) {
      logger.info("[eir] workflow re-run — existing EIR reused (§27)", {
        workflow: params.workflow,
        runId,
        eirId: existingEir.id,
      });
      return {
        ok: true,
        workflow: params.workflow,
        runId,
        handoverPoint: params.handoverPoint,
        events,
        eirId: existingEir.id,
        eir: serializeEir(existingEir),
      };
    }

    const acceptedEvent = events.filter((e) => e.status === "ACCEPTED" || e.status === "DUPLICATE").pop();
    const acceptedEventId = (acceptedEvent?.eventId as string) || null;
    const issueRes = await issueEir({
      ...(params.eirInput as IssueEirInput),
      handoverPoint: params.handoverPoint,
      ustn: params.ustn,
      gateEventId: acceptedEventId,
    } as IssueEirInput);
    if (!issueRes.ok) {
      return {
        ok: false,
        code: issueRes.code || "EIR_ISSUE_FAILED",
        reason: issueRes.reason,
        workflow: params.workflow,
        runId,
        events,
      };
    }

    // — 3) Back-link: the accepted gate event points at the EIR —
    if (acceptedEventId && issueRes.eirId) {
      await db.gateEvent
        .update({ where: { id: acceptedEventId }, data: { eirId: issueRes.eirId } })
        .catch((e: any) => {
          logger.error("[eir] workflow back-link failed (non-fatal)", { error: e?.message });
          return null;
        });
    }

    logger.info("[eir] workflow completed", {
      workflow: params.workflow,
      runId,
      eirId: issueRes.eirId,
      events: events.length,
    });
    return {
      ok: true,
      workflow: params.workflow,
      runId,
      handoverPoint: params.handoverPoint,
      events,
      eirId: issueRes.eirId,
      eir: issueRes.eir,
    };
  } catch (e: any) {
    logger.error("[eir] runGateWorkflow failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * §15 Workflow 1 — EMPTY DEPOT OUT.
 * Empty container released by the depot to the trucking party.
 * Chain: APPROACHING_GATE → ARRIVED_AT_GATE → GATE_CHECK_IN → GATE_OUT_ACCEPTED
 * Evidence: TERMINAL_API / DRIVER_APP / OPERATOR / EIR.
 * EIR: EMPTY_DEPOT_OUT, issuing = depot, receiving = driver-party placeholder (actorGtid).
 */
export async function runEmptyDepotOutWorkflow(input: {
  ustn?: string;
  equipmentRef?: string;
  depotGtid?: string;
  driverId?: string;
  vehicleRef?: string;
  condition?: string;
  damageNotes?: string;
  actorGtid?: string;
}): Promise<Record<string, unknown>> {
  try {
    if (!input?.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };
    if (!input?.equipmentRef) return { ok: false, code: "INVALID", reason: "equipmentRef required" };
    if (!input?.depotGtid) return { ok: false, code: "INVALID", reason: "depotGtid required" };
    if (!input?.actorGtid) return { ok: false, code: "INVALID", reason: "actorGtid required" };

    const runId = deriveRunId("EMPTY_DEPOT_OUT", {
      ustn: input.ustn,
      equipmentRef: input.equipmentRef,
      depotGtid: input.depotGtid,
      driverId: input.driverId,
      vehicleRef: input.vehicleRef,
      condition: input.condition,
      damageNotes: input.damageNotes,
    });
    return await runGateWorkflow({
      workflow: "EMPTY_DEPOT_OUT",
      handoverPoint: "EMPTY_DEPOT_OUT",
      runInputs: {
        ustn: input.ustn,
        equipmentRef: input.equipmentRef,
        depotGtid: input.depotGtid,
        driverId: input.driverId,
        vehicleRef: input.vehicleRef,
        condition: input.condition,
        damageNotes: input.damageNotes,
      },
      ustn: input.ustn,
      equipmentRef: input.equipmentRef,
      facilityGtid: input.depotGtid,
      actorGtid: input.actorGtid,
      driverId: input.driverId,
      vehicleRef: input.vehicleRef,
      eventChain: [
        { eventType: "APPROACHING_GATE", evidenceSource: "TERMINAL_API", operatorRequired: false },
        { eventType: "ARRIVED_AT_GATE", evidenceSource: "DRIVER_APP", operatorRequired: false },
        { eventType: "GATE_CHECK_IN", evidenceSource: "OPERATOR", operatorRequired: true },
        { eventType: "GATE_OUT_ACCEPTED", evidenceSource: "EIR", operatorRequired: false },
      ],
      eirInput: {
        equipmentRef: input.equipmentRef,
        issuingPartyGtid: input.depotGtid,
        receivingPartyGtid: input.actorGtid, // driver party placeholder
        issuingRole: "DEPOT",
        receivingRole: "DRIVER",
        condition: input.condition,
        damageNotes: input.damageNotes,
        driverId: input.driverId,
        vehicleRef: input.vehicleRef,
        metadata: { workflow: "EMPTY_DEPOT_OUT", workflowRunId: runId },
      },
    });
  } catch (e: any) {
    logger.error("[eir] runEmptyDepotOutWorkflow failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * §15 Workflow 2 — EXPORT GATE IN.
 * Laden container admitted into the terminal (seal verified at gate).
 * Chain: GEOFENCE_ENTERED → ARRIVED_AT_GATE → GATE_CHECK_IN → GATE_IN_ACCEPTED
 * Evidence: TERMINAL_API / DRIVER_APP / OPERATOR / EIR.
 * EIR: EXPORT_GATE_IN with seal fields; issuing = terminal, receiving = actorGtid placeholder.
 */
export async function runExportGateInWorkflow(input: {
  ustn?: string;
  equipmentRef?: string;
  terminalGtid?: string;
  bookingRef?: string;
  sealNumber?: string;
  sealCondition?: string;
  driverId?: string;
  vehicleRef?: string;
  actorGtid?: string;
}): Promise<Record<string, unknown>> {
  try {
    if (!input?.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };
    if (!input?.equipmentRef) return { ok: false, code: "INVALID", reason: "equipmentRef required" };
    if (!input?.terminalGtid) return { ok: false, code: "INVALID", reason: "terminalGtid required" };
    if (!input?.actorGtid) return { ok: false, code: "INVALID", reason: "actorGtid required" };

    const runId = deriveRunId("EXPORT_GATE_IN", {
      ustn: input.ustn,
      equipmentRef: input.equipmentRef,
      terminalGtid: input.terminalGtid,
      bookingRef: input.bookingRef,
      sealNumber: input.sealNumber,
      driverId: input.driverId,
      vehicleRef: input.vehicleRef,
    });
    return await runGateWorkflow({
      workflow: "EXPORT_GATE_IN",
      handoverPoint: "EXPORT_GATE_IN",
      runInputs: {
        ustn: input.ustn,
        equipmentRef: input.equipmentRef,
        terminalGtid: input.terminalGtid,
        bookingRef: input.bookingRef,
        sealNumber: input.sealNumber,
        driverId: input.driverId,
        vehicleRef: input.vehicleRef,
      },
      ustn: input.ustn,
      equipmentRef: input.equipmentRef,
      facilityGtid: input.terminalGtid,
      actorGtid: input.actorGtid,
      driverId: input.driverId,
      vehicleRef: input.vehicleRef,
      eventChain: [
        { eventType: "GEOFENCE_ENTERED", evidenceSource: "TERMINAL_API", operatorRequired: false },
        { eventType: "ARRIVED_AT_GATE", evidenceSource: "DRIVER_APP", operatorRequired: false },
        { eventType: "GATE_CHECK_IN", evidenceSource: "OPERATOR", operatorRequired: true },
        { eventType: "GATE_IN_ACCEPTED", evidenceSource: "EIR", operatorRequired: false },
      ],
      eirInput: {
        equipmentRef: input.equipmentRef,
        issuingPartyGtid: input.terminalGtid,
        receivingPartyGtid: input.actorGtid, // delivering trucker-party placeholder
        issuingRole: "TERMINAL_OPERATOR",
        receivingRole: "TRUCKER",
        sealNumber: input.sealNumber,
        sealCondition: input.sealCondition,
        driverId: input.driverId,
        vehicleRef: input.vehicleRef,
        metadata: { workflow: "EXPORT_GATE_IN", workflowRunId: runId, bookingRef: input.bookingRef ?? null },
      },
    });
  } catch (e: any) {
    logger.error("[eir] runExportGateInWorkflow failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * §15 Workflow 3 — IMPORT GATE OUT.
 * Laden container released out of the terminal to the consignee side
 * (customs release verified), custody handover confirmed at the gate.
 * Chain: ARRIVED_AT_GATE → GATE_CHECK_IN → GATE_OUT_ACCEPTED → CUSTODY_TRANSFER_CONFIRMED
 * Evidence: DRIVER_APP / OPERATOR / EIR / EIR.
 * EIR: IMPORT_GATE_OUT; metadata carries {doReference, customsStatus}.
 */
export async function runImportGateOutWorkflow(input: {
  ustn?: string;
  equipmentRef?: string;
  terminalGtid?: string;
  doReference?: string;
  customsStatus?: string;
  driverId?: string;
  vehicleRef?: string;
  actorGtid?: string;
}): Promise<Record<string, unknown>> {
  try {
    if (!input?.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };
    if (!input?.equipmentRef) return { ok: false, code: "INVALID", reason: "equipmentRef required" };
    if (!input?.terminalGtid) return { ok: false, code: "INVALID", reason: "terminalGtid required" };
    if (!input?.actorGtid) return { ok: false, code: "INVALID", reason: "actorGtid required" };

    const runId = deriveRunId("IMPORT_GATE_OUT", {
      ustn: input.ustn,
      equipmentRef: input.equipmentRef,
      terminalGtid: input.terminalGtid,
      doReference: input.doReference,
      customsStatus: input.customsStatus,
      driverId: input.driverId,
      vehicleRef: input.vehicleRef,
    });
    const base = await runGateWorkflow({
      workflow: "IMPORT_GATE_OUT",
      handoverPoint: "IMPORT_GATE_OUT",
      runInputs: {
        ustn: input.ustn,
        equipmentRef: input.equipmentRef,
        terminalGtid: input.terminalGtid,
        doReference: input.doReference,
        customsStatus: input.customsStatus,
        driverId: input.driverId,
        vehicleRef: input.vehicleRef,
      },
      ustn: input.ustn,
      equipmentRef: input.equipmentRef,
      facilityGtid: input.terminalGtid,
      actorGtid: input.actorGtid,
      driverId: input.driverId,
      vehicleRef: input.vehicleRef,
      eventChain: [
        { eventType: "ARRIVED_AT_GATE", evidenceSource: "DRIVER_APP", operatorRequired: false },
        { eventType: "GATE_CHECK_IN", evidenceSource: "OPERATOR", operatorRequired: true },
        { eventType: "GATE_OUT_ACCEPTED", evidenceSource: "EIR", operatorRequired: false },
      ],
      eirInput: {
        equipmentRef: input.equipmentRef,
        issuingPartyGtid: input.terminalGtid,
        receivingPartyGtid: input.actorGtid, // consignee/trucker-party placeholder
        issuingRole: "TERMINAL_OPERATOR",
        receivingRole: "CONSIGNEE",
        driverId: input.driverId,
        vehicleRef: input.vehicleRef,
        metadata: {
          workflow: "IMPORT_GATE_OUT",
          workflowRunId: runId,
          doReference: input.doReference ?? null,
          customsStatus: input.customsStatus ?? null,
        },
      },
    });

    // — CUSTODY_TRANSFER_CONFIRMED after the EIR exists (carries eirId) —
    if (base.ok && base.eirId) {
      const cust = await recordGateEvent({
        ustn: input.ustn,
        gateLocation: input.terminalGtid,
        eventType: "CUSTODY_TRANSFER_CONFIRMED",
        evidenceSource: "EIR",
        sourceSystem: "SGTX_GATE_WORKFLOW:IMPORT_GATE_OUT",
        equipmentRef: input.equipmentRef,
        driverId: input.driverId,
        vehicleRef: input.vehicleRef,
        eirId: base.eirId,
        eventTime: new Date(),
        idempotencyKey: `IMPORT_GATE_OUT:${base.runId}:CUSTODY_TRANSFER_CONFIRMED`,
        metadata: { workflow: "IMPORT_GATE_OUT", runId: base.runId },
      });
      if (cust.ok) {
        (base.events as Array<Record<string, unknown>>).push({
          eventType: "CUSTODY_TRANSFER_CONFIRMED",
          status: cust.status,
          eventId: cust.eventId,
          duplicateOfId: cust.duplicateOfId,
          event: cust.event,
        });
      } else {
        return {
          ok: false,
          code: cust.code || "GATE_EVENT_REJECTED",
          reason: `gate event CUSTODY_TRANSFER_CONFIRMED rejected: ${cust.reason}`,
          workflow: base.workflow,
          runId: base.runId,
          events: base.events,
          eirId: base.eirId,
          eir: base.eir,
        };
      }
    }
    return base;
  } catch (e: any) {
    logger.error("[eir] runImportGateOutWorkflow failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

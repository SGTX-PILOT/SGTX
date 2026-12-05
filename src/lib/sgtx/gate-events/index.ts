// @ts-nocheck
/**
 * SGTX — §15 Gate Events Engine (7 event types + evidence source provenance)
 * ============================================================================
 * Master Logistics Architecture Corrective Baseline §15 — the seven distinct
 * gate events, each carrying an evidence source + explicit provenance rules
 * for the manual fallback path.
 *
 * Event types (exactly seven — physical milestones at a gate):
 *   APPROACHING_GATE → GEOFENCE_ENTERED → ARRIVED_AT_GATE → GATE_CHECK_IN
 *   → GATE_IN_ACCEPTED | GATE_OUT_ACCEPTED → CUSTODY_TRANSFER_CONFIRMED
 *
 * Evidence sources (exactly eight):
 *   TERMINAL_API | EIR | CARRIER | APPOINTMENT | DRIVER_APP | TELEMATICS
 *   | OPERATOR | MANUAL
 *
 * §15 provenance rules (enforced below):
 *   - evidenceSource OPERATOR or MANUAL → operatorGtid REQUIRED (an
 *     authorised operator must be attributable).
 *   - evidenceSource MANUAL → limitations JSON REQUIRED (manual fallback
 *     records carry explicit provenance limitations — no silent manual data).
 *
 * §27 gate-move dedup ROOT CAUSE — repeated terminal messages must NOT create
 * repeated physical gate events. Solved via BUSINESS-IDENTITY idempotency:
 *   - every event gets an idempotencyKey (caller-provided or derived
 *     deterministically from the business identity of the message).
 *   - a repeat with the same key returns {ok:true, status:"DUPLICATE",
 *     duplicateOfId} — the caller's repeat is ACKNOWLEDGED, not re-recorded.
 *     No second physical row is ever written.
 *
 * All DB writes are defensive (try/catch, never throw to caller).
 * ============================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Constants ============

/** §15 — the seven distinct gate event types. */
export const GATE_EVENT_TYPES = [
  "APPROACHING_GATE",
  "GEOFENCE_ENTERED",
  "ARRIVED_AT_GATE",
  "GATE_CHECK_IN",
  "GATE_IN_ACCEPTED",
  "GATE_OUT_ACCEPTED",
  "CUSTODY_TRANSFER_CONFIRMED",
] as const;

export type GateEventType = (typeof GATE_EVENT_TYPES)[number];

/** §15 — the eight evidence sources. */
export const EVIDENCE_SOURCES = [
  "TERMINAL_API",
  "EIR",
  "CARRIER",
  "APPOINTMENT",
  "DRIVER_APP",
  "TELEMATICS",
  "OPERATOR",
  "MANUAL",
] as const;

export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number];

/** Event-type catalogue descriptions (for getGateEventCatalog / the UI). */
export const GATE_EVENT_TYPE_DESCRIPTIONS: Record<GateEventType, string> = {
  APPROACHING_GATE: "Truck/equipment is en route to the gate (ETA broadcast, no physical arrival yet).",
  GEOFENCE_ENTERED: "Equipment crossed the terminal/depot geofence boundary (electronic detection).",
  ARRIVED_AT_GATE: "Equipment physically arrived at the gate lane and is queuing for check-in.",
  GATE_CHECK_IN: "Gate clerk / OCR / kiosk identity check of driver, truck and equipment (documents verified).",
  GATE_IN_ACCEPTED: "Terminal ACCEPTED the equipment INSIDE the gate (gate-in completed, yard move instructed).",
  GATE_OUT_ACCEPTED: "Terminal ACCEPTED the equipment OUT through the gate (release/laden pickup confirmed).",
  CUSTODY_TRANSFER_CONFIRMED: "Custody handover between parties confirmed at the gate (links to the EIR).",
};

/** Evidence-source catalogue: provenance rules per source. */
export const EVIDENCE_SOURCE_RULES: Record<
  EvidenceSource,
  { description: string; requiresOperatorGtid: boolean; requiresLimitations: boolean; automated: boolean }
> = {
  TERMINAL_API: { description: "Terminal/depot operating system API (primary, highest trust).", requiresOperatorGtid: false, requiresLimitations: false, automated: true },
  EIR: { description: "Equipment Interchange Receipt — inspection-based evidence (§14).", requiresOperatorGtid: false, requiresLimitations: false, automated: false },
  CARRIER: { description: "Carrier/TMS system feed (carrier-reported milestone).", requiresOperatorGtid: false, requiresLimitations: false, automated: true },
  APPOINTMENT: { description: "Gate appointment system (booked slot evidence).", requiresOperatorGtid: false, requiresLimitations: false, automated: true },
  DRIVER_APP: { description: "Driver mobile app self-report (driver-attested position/arrival).", requiresOperatorGtid: false, requiresLimitations: false, automated: false },
  TELEMATICS: { description: "Truck telematics/GPS IoT stream (continuous position evidence).", requiresOperatorGtid: false, requiresLimitations: false, automated: true },
  OPERATOR: { description: "Authorised human operator entry — operatorGtid REQUIRED.", requiresOperatorGtid: true, requiresLimitations: false, automated: false },
  MANUAL: { description: "Manual fallback entry — operatorGtid + limitations JSON REQUIRED (§15 explicit provenance).", requiresOperatorGtid: true, requiresLimitations: true, automated: false },
};

// ============ Types ============

export interface RecordGateEventInput {
  ustn: string;
  gateLocation?: string;
  eventType: GateEventType | string;
  evidenceSource: EvidenceSource | string;
  sourceSystem?: string;
  messageRef?: string;
  operatorGtid?: string;
  /** Record<string,unknown> (stringified on write) or pre-encoded JSON string. */
  limitations?: Record<string, unknown> | string;
  equipmentRef?: string;
  driverId?: string;
  vehicleRef?: string;
  appointmentRef?: string;
  eirId?: string;
  custodyTransferId?: string;
  /** ISO string or Date — business time. Defaults to now. */
  eventTime?: string | Date;
  /** §27 business identity. Derived deterministically when omitted. */
  idempotencyKey?: string;
  metadata?: Record<string, unknown> | string;
}

export interface GateEventResult {
  ok: boolean;
  /** ACCEPTED | DUPLICATE (dedup is a SUCCESS path — §27 semantics). */
  status?: "ACCEPTED" | "DUPLICATE";
  eventId?: string;
  duplicateOfId?: string;
  event?: Record<string, unknown>;
  reason?: string;
  code?: string;
}

// ============ Internal helpers ============

/** Deterministically derive the §27 business-identity idempotency key. */
function deriveIdempotencyKey(input: {
  ustn: string;
  eventType: string;
  evidenceSource: string;
  gateLocation?: string;
  equipmentRef?: string;
  messageRef?: string;
  sourceSystem?: string;
  eventTimeISO: string;
}): string {
  return [
    input.ustn,
    input.eventType,
    input.evidenceSource,
    input.gateLocation || "-",
    input.equipmentRef || "-",
    input.messageRef || input.sourceSystem || "-",
    input.eventTimeISO,
  ].join(":");
}

function stringifyJson(value: Record<string, unknown> | string | undefined | null): string | null {
  if (value == null) return null;
  if (typeof value === "string") return value; // assume pre-encoded JSON
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

function parseJson(value: string | null | undefined): unknown {
  if (!value) return null;
  try {
    return JSON.parse(value);
  } catch {
    return value;
  }
}

/** Serialise a GateEvent row (dates → ISO, JSON columns parsed). */
function serializeGateEvent(e: any): Record<string, unknown> {
  return {
    id: e.id,
    ustn: e.ustn,
    gateLocation: e.gateLocation,
    eventType: e.eventType,
    evidenceSource: e.evidenceSource,
    sourceSystem: e.sourceSystem,
    messageRef: e.messageRef,
    operatorGtid: e.operatorGtid,
    limitations: parseJson(e.limitations),
    equipmentRef: e.equipmentRef,
    driverId: e.driverId,
    vehicleRef: e.vehicleRef,
    appointmentRef: e.appointmentRef,
    eirId: e.eirId,
    custodyTransferId: e.custodyTransferId,
    eventTime: e.eventTime?.toISOString?.() ?? e.eventTime,
    recordedAt: e.recordedAt?.toISOString?.() ?? e.recordedAt,
    idempotencyKey: e.idempotencyKey,
    status: e.status,
    duplicateOfId: e.duplicateOfId,
    metadata: parseJson(e.metadata),
  };
}

/** §15 provenance summary attached to timeline entries. */
function provenanceSummary(e: any): Record<string, unknown> {
  const rules = EVIDENCE_SOURCE_RULES[e.evidenceSource as EvidenceSource];
  return {
    evidenceSource: e.evidenceSource,
    sourceSystem: e.sourceSystem ?? null,
    messageRef: e.messageRef ?? null,
    operatorGtid: e.operatorGtid ?? null,
    limitations: parseJson(e.limitations),
    provenanceClass: rules?.automated ? "AUTOMATED_SYSTEM" : e.evidenceSource === "MANUAL" ? "MANUAL_FALLBACK" : "HUMAN_ATTENDED",
    limitationsPresent: !!e.limitations,
  };
}

// ============ Engine functions ============

/**
 * Record a single gate event (one of the §15 seven) with evidence source and
 * provenance. Idempotent on business identity (§27): a repeat of the same
 * terminal message is ACKNOWLEDGED as DUPLICATE — never re-recorded as a
 * second physical event.
 */
export async function recordGateEvent(input: RecordGateEventInput): Promise<GateEventResult> {
  try {
    if (!input?.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };
    if (!input?.eventType) return { ok: false, code: "INVALID", reason: "eventType required" };
    if (!input?.evidenceSource) return { ok: false, code: "INVALID", reason: "evidenceSource required" };

    // — Enum validation (exact strings from the baseline) —
    if (!(GATE_EVENT_TYPES as readonly string[]).includes(input.eventType)) {
      return { ok: false, code: "UNKNOWN_EVENT_TYPE", reason: `unknown eventType: ${input.eventType} (expected one of ${GATE_EVENT_TYPES.join("|")})` };
    }
    if (!(EVIDENCE_SOURCES as readonly string[]).includes(input.evidenceSource)) {
      return { ok: false, code: "UNKNOWN_EVIDENCE_SOURCE", reason: `unknown evidenceSource: ${input.evidenceSource} (expected one of ${EVIDENCE_SOURCES.join("|")})` };
    }

    // — §15 manual-fallback provenance rules —
    const isOperatorSourced = input.evidenceSource === "OPERATOR" || input.evidenceSource === "MANUAL";
    if (isOperatorSourced && !input.operatorGtid) {
      return { ok: false, code: "OPERATOR_GTID_REQUIRED", reason: `evidenceSource ${input.evidenceSource} requires operatorGtid (authorised operator attribution)` };
    }
    if (input.evidenceSource === "MANUAL" && !input.limitations) {
      return { ok: false, code: "LIMITATIONS_REQUIRED", reason: "manual fallback (evidenceSource MANUAL) requires limitations JSON — explicit provenance limitations" };
    }

    // — Business time (defaults to now) —
    const now = new Date();
    let eventTime = now;
    if (input.eventTime != null) {
      const parsed = new Date(input.eventTime as any);
      if (isNaN(parsed.getTime())) {
        return { ok: false, code: "INVALID_EVENT_TIME", reason: `invalid eventTime: ${String(input.eventTime)}` };
      }
      eventTime = parsed;
    }
    const eventTimeISO = eventTime.toISOString();

    // — §27 business-identity idempotency key —
    const idempotencyKey =
      input.idempotencyKey ||
      deriveIdempotencyKey({
        ustn: input.ustn,
        eventType: input.eventType,
        evidenceSource: input.evidenceSource,
        gateLocation: input.gateLocation,
        equipmentRef: input.equipmentRef,
        messageRef: input.messageRef,
        sourceSystem: input.sourceSystem,
        eventTimeISO,
      });
    if (typeof idempotencyKey !== "string" || idempotencyKey.length === 0) {
      return { ok: false, code: "INVALID", reason: "idempotencyKey must be a non-empty string when provided" };
    }

    // — Dedup: an existing event with the same business identity —
    const existing = await db.gateEvent.findUnique({ where: { idempotencyKey } }).catch(() => null);
    if (existing) {
      logger.info("[gate-events] duplicate suppressed (§27 business identity)", {
        idempotencyKey,
        originalId: existing.id,
        eventType: existing.eventType,
        ustn: existing.ustn,
      });
      return {
        ok: true,
        status: "DUPLICATE",
        duplicateOfId: existing.id,
        eventId: existing.id,
        event: serializeGateEvent(existing),
      };
    }

    // — Create the physical event (status ACCEPTED) —
    let created: any = null;
    try {
      created = await db.gateEvent.create({
        data: {
          ustn: input.ustn,
          gateLocation: input.gateLocation ?? null,
          eventType: input.eventType,
          evidenceSource: input.evidenceSource,
          sourceSystem: input.sourceSystem ?? null,
          messageRef: input.messageRef ?? null,
          operatorGtid: input.operatorGtid ?? null,
          limitations: stringifyJson(input.limitations),
          equipmentRef: input.equipmentRef ?? null,
          driverId: input.driverId ?? null,
          vehicleRef: input.vehicleRef ?? null,
          appointmentRef: input.appointmentRef ?? null,
          eirId: input.eirId ?? null,
          custodyTransferId: input.custodyTransferId ?? null,
          eventTime,
          idempotencyKey,
          status: "ACCEPTED",
          metadata: stringifyJson(input.metadata),
        },
      });
    } catch (e: any) {
      // Race: another writer inserted the same key between our find and create.
      // The unique constraint protected us — treat as duplicate (never a second row).
      if (e?.code === "P2002") {
        const raced = await db.gateEvent.findUnique({ where: { idempotencyKey } }).catch(() => null);
        if (raced) {
          logger.info("[gate-events] duplicate suppressed after unique race (§27)", { idempotencyKey, originalId: raced.id });
          return {
            ok: true,
            status: "DUPLICATE",
            duplicateOfId: raced.id,
            eventId: raced.id,
            event: serializeGateEvent(raced),
          };
        }
      }
      throw e;
    }

    logger.info("[gate-events] recorded", {
      eventId: created.id,
      ustn: input.ustn,
      eventType: input.eventType,
      evidenceSource: input.evidenceSource,
    });
    return { ok: true, status: "ACCEPTED", eventId: created.id, event: serializeGateEvent(created) };
  } catch (e: any) {
    logger.error("[gate-events] recordGateEvent failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * Gate event timeline for a shipment (optionally narrowed to one equipment
 * unit), ordered by business time asc — each entry carries its §15
 * provenance summary.
 */
export async function getGateEventTimeline(input: { ustn?: string; equipmentRef?: string }): Promise<{
  ok: boolean;
  events?: Array<Record<string, unknown>>;
  count?: number;
  reason?: string;
  code?: string;
}> {
  try {
    if (!input?.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };
    const where: Record<string, unknown> = { ustn: input.ustn };
    if (input.equipmentRef) where.equipmentRef = input.equipmentRef;
    const events = await db.gateEvent.findMany({
      where,
      orderBy: [{ eventTime: "asc" }, { recordedAt: "asc" }],
      take: 500,
    });
    return {
      ok: true,
      count: events.length,
      events: events.map((e: any) => ({
        ...serializeGateEvent(e),
        provenance: provenanceSummary(e),
      })),
    };
  } catch (e: any) {
    logger.error("[gate-events] getGateEventTimeline failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * §15 catalogue — the 7 event types, 8 evidence sources, and the provenance /
 * idempotency rules that govern recording. Pure reference data (no DB hit).
 */
export async function getGateEventCatalog(): Promise<{
  ok: boolean;
  /** Present when ok is false (the failure reason). */
  reason?: string;
  eventTypes?: Array<Record<string, unknown>>;
  evidenceSources?: Array<Record<string, unknown>>;
  provenanceRules?: Array<Record<string, unknown>>;
  idempotencyKeyFormat?: string;
  sections?: string[];
}> {
  try {
    const eventTypes = GATE_EVENT_TYPES.map((t: GateEventType) => ({
      type: t,
      description: GATE_EVENT_TYPE_DESCRIPTIONS[t],
    }));
    const evidenceSources = EVIDENCE_SOURCES.map((s: EvidenceSource) => ({
      source: s,
      ...EVIDENCE_SOURCE_RULES[s],
    }));
    const provenanceRules = [
      {
        rule: "OPERATOR_GTID_REQUIRED",
        appliesTo: ["OPERATOR", "MANUAL"],
        description: "Events evidenced by OPERATOR or MANUAL require an authorised operatorGtid — human entries must be attributable.",
      },
      {
        rule: "LIMITATIONS_REQUIRED",
        appliesTo: ["MANUAL"],
        description: "Manual fallback events require a limitations JSON object stating explicit provenance limitations.",
      },
      {
        rule: "UNKNOWN_EVENT_TYPE",
        appliesTo: ["all"],
        description: "Event types outside the seven canonical types are rejected at record time.",
      },
      {
        rule: "UNKNOWN_EVIDENCE_SOURCE",
        appliesTo: ["all"],
        description: "Evidence sources outside the eight canonical sources are rejected at record time.",
      },
      {
        rule: "DETERMINISTIC_IDEMPOTENCY_KEY",
        appliesTo: ["all"],
        description:
          "When the caller omits idempotencyKey, it is derived from the business identity: ustn:eventType:evidenceSource:gateLocation:equipmentRef:messageRef|sourceSystem:eventTimeISO.",
      },
      {
        rule: "DUPLICATE_ACKNOWLEDGED_NOT_RECORDED",
        appliesTo: ["all"],
        description:
          "§27 gate-move dedup root cause: a repeat terminal message with the same idempotencyKey returns {ok:true, status:DUPLICATE, duplicateOfId} — NO second physical gate event is created.",
      },
    ];
    return {
      ok: true,
      eventTypes,
      evidenceSources,
      provenanceRules,
      idempotencyKeyFormat: "{ustn}:{eventType}:{evidenceSource}:{gateLocation|-}:{equipmentRef|-}:{messageRef|sourceSystem|-}:{eventTimeISO}",
      sections: ["§15 gate events", "§14 EIR linkage (eirId)", "§27 idempotent business identity"],
    };
  } catch (e: any) {
    logger.error("[gate-events] getGateEventCatalog failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}

// @ts-nocheck
/**
 * SGTX — §17.2 Vessel Schedule Disruption Engine
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §17.2 — vessel schedule
 * disruptions, cutoff snapshots and the affected-cargo reassessment flow.
 * Prior to this engine, vessel disruption concepts (ROLLOVER / BLANK_SAILING /
 * OFFLOAD / PORT_OMISSION / VESSEL_SUBSTITUTION / FAILED_TRANSSHIPMENT) had
 * ZERO codebase presence.
 *
 * Lifecycle (state machine):
 *   DECLARED → ACKNOWLEDGED → REPLANNED → CLOSED
 *      ↓            ↓             ↓
 *      └────────────┴──────────────┘ (every non-terminal state may also jump
 *                                    directly to CLOSED)
 *   DECLARED → REPLANNED directly is allowed for operators who replan before
 *   acknowledging. CLOSED is terminal.
 *
 * Every declaration:
 *   1. Validates the disruption type against the baseline vocabulary.
 *   2. Requires a vessel identifier (IMO / vessel name / schedule reference).
 *   3. Enforces the type-specific semantic rules of the baseline:
 *      - ROLLOVER and VESSEL_SUBSTITUTION REQUIRE the replacement vessel
 *        (newVesselImo or newVesselName; newVoyage recommended). ROLLOVER
 *        additionally requires newDepartureAt — the cargo rolls to the next
 *        sailing, so the new departure must be on record.
 *      - BLANK_SAILING must carry NO replacement vessel — a blanked sailing
 *        has no substitute by definition.
 *      - PORT_OMISSION requires portCode (the port being dropped).
 *      - FAILED_TRANSSHIPMENT requires portCode (the transshipment port that
 *        failed to connect).
 *   4. Snapshots the impacted cutoff clocks (booking / SI / VGM / CY) as
 *      given at declaration time — the frozen reference the downstream
 *      reassessment replans against.
 *   5. Snapshots the affected USTNs (JSON array) and the affected booking
 *      count (defaults to the USTN count).
 *
 * Reassessment: assessDisruptionImpact is the READ-ONLY downstream helper —
 * it counts affected cargo and cross-references RUNNING LogisticsSlaClock
 * rows tied to the affected USTNs (cross-domain read only, never a write)
 * to produce recommended actions feeding the replan step.
 *
 * All DB writes are defensive (try/catch, never throw to caller).
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Constants ============

export const DISRUPTION_TYPES = [
  "ROLLOVER",
  "BLANK_SAILING",
  "OFFLOAD",
  "PORT_OMISSION",
  "VESSEL_SUBSTITUTION",
  "FAILED_TRANSSHIPMENT",
] as const;

export type DisruptionType = (typeof DISRUPTION_TYPES)[number];

export type DisruptionStatus = "DECLARED" | "ACKNOWLEDGED" | "REPLANNED" | "CLOSED";

/** Valid lifecycle transitions. Keys = current status, values = allowed next. */
const TRANSITIONS: Record<DisruptionStatus, DisruptionStatus[]> = {
  DECLARED: ["ACKNOWLEDGED", "REPLANNED", "CLOSED"], // REPLANNED = operators who replan before ack
  ACKNOWLEDGED: ["REPLANNED", "CLOSED"],
  REPLANNED: ["CLOSED"],
  CLOSED: [], // terminal
};

function canTransition(from: DisruptionStatus, to: DisruptionStatus): boolean {
  return (TRANSITIONS[from] || []).includes(to);
}

// ============ Types ============

export interface DeclareDisruptionInput {
  disruptionType: string; // one of DISRUPTION_TYPES
  vesselImo?: string;
  vesselName?: string;
  voyage?: string;
  scheduleId?: string; // DcsaCommercialSchedule reference
  portCode?: string;
  affectedUstns?: string[]; // stringified to JSON on the record
  affectedBookingCount?: number; // defaults to affectedUstns.length
  // Rollover / substitution target
  newVesselImo?: string;
  newVesselName?: string;
  newVoyage?: string;
  newDepartureAt?: string; // ISO
  // Cutoff snapshot at declaration time (which clocks were impacted)
  bookingCutoffAt?: string; // ISO
  siCutoffAt?: string; // ISO
  vgmCutoffAt?: string; // ISO
  cyCutoffAt?: string; // ISO
  declaredByGtid: string;
  metadata?: Record<string, unknown>;
}

export interface DownstreamReassessmentInput {
  commitmentsImpactUsd?: number;
  rebookingPlan?: string;
  costImpactUsd?: number;
  notes?: string;
  [key: string]: unknown;
}

export interface DisruptionResult {
  ok: boolean;
  disruptionId?: string;
  status?: DisruptionStatus;
  reason?: string;
  code?: string;
}

// ============ Internal: JSON helpers ============

function parseJsonArray(value?: string | null): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

function parseJsonObject(value?: string | null): Record<string, unknown> | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Coerce an optional ISO string into a Date, defensively. */
function toDate(field: string, value?: string): { date?: Date; error?: string } {
  if (value === undefined || value === null || value === "") return { date: undefined };
  const d = new Date(value);
  if (isNaN(d.getTime())) return { error: `invalid date for ${field}: ${value}` };
  return { date: d };
}

// ============ Internal: serialization ============

function serializeDisruption(rec: any): Record<string, unknown> {
  return {
    id: rec.id,
    disruptionType: rec.disruptionType,
    status: rec.status,
    vesselImo: rec.vesselImo,
    vesselName: rec.vesselName,
    voyage: rec.voyage,
    scheduleId: rec.scheduleId,
    portCode: rec.portCode,
    affectedUstns: parseJsonArray(rec.affectedUstns),
    affectedBookingCount: rec.affectedBookingCount,
    newVesselImo: rec.newVesselImo,
    newVesselName: rec.newVesselName,
    newVoyage: rec.newVoyage,
    newDepartureAt: rec.newDepartureAt ? new Date(rec.newDepartureAt).toISOString() : null,
    bookingCutoffAt: rec.bookingCutoffAt ? new Date(rec.bookingCutoffAt).toISOString() : null,
    siCutoffAt: rec.siCutoffAt ? new Date(rec.siCutoffAt).toISOString() : null,
    vgmCutoffAt: rec.vgmCutoffAt ? new Date(rec.vgmCutoffAt).toISOString() : null,
    cyCutoffAt: rec.cyCutoffAt ? new Date(rec.cyCutoffAt).toISOString() : null,
    downstreamReassessment: parseJsonObject(rec.downstreamReassessment),
    declaredByGtid: rec.declaredByGtid,
    declaredAt: rec.declaredAt ? new Date(rec.declaredAt).toISOString() : null,
    acknowledgedAt: rec.acknowledgedAt ? new Date(rec.acknowledgedAt).toISOString() : null,
    replannedAt: rec.replannedAt ? new Date(rec.replannedAt).toISOString() : null,
    replannedByGtid: rec.replannedByGtid,
    closedAt: rec.closedAt ? new Date(rec.closedAt).toISOString() : null,
    metadata: parseJsonObject(rec.metadata),
    createdAt: rec.createdAt ? new Date(rec.createdAt).toISOString() : null,
    updatedAt: rec.updatedAt ? new Date(rec.updatedAt).toISOString() : null,
  };
}

// ============ Internal: type-specific semantic validation ============

/**
 * Baseline semantic rules per disruption type. Returns {ok:false,code,reason}
 * on violation, or {ok:true} — plus non-blocking warnings (logger) for
 * recommended (not required) fields such as newVoyage.
 */
function validateTypeSemantics(
  input: DeclareDisruptionInput
): { ok: boolean; reason?: string; code?: string } {
  const hasReplacementVessel = !!(input.newVesselImo || input.newVesselName);

  switch (input.disruptionType) {
    case "ROLLOVER":
      // Cargo moves to the next sailing — the replacement vessel and its
      // departure are both mandatory.
      if (!hasReplacementVessel) {
        return {
          ok: false,
          code: "NEW_VESSEL_REQUIRED",
          reason: "ROLLOVER requires the replacement vessel (newVesselImo or newVesselName)",
        };
      }
      if (!input.newDepartureAt) {
        return {
          ok: false,
          code: "NEW_DEPARTURE_REQUIRED",
          reason: "ROLLOVER requires newDepartureAt — the cargo rolls to the next sailing",
        };
      }
      if (!input.newVoyage) {
        logger.warn("[vessel-disruption] ROLLOVER declared without newVoyage (recommended)", {});
      }
      return { ok: true };

    case "VESSEL_SUBSTITUTION":
      // A substitution by definition names the substitute.
      if (!hasReplacementVessel) {
        return {
          ok: false,
          code: "NEW_VESSEL_REQUIRED",
          reason:
            "VESSEL_SUBSTITUTION requires the replacement vessel (newVesselImo or newVesselName)",
        };
      }
      if (!input.newVoyage) {
        logger.warn(
          "[vessel-disruption] VESSEL_SUBSTITUTION declared without newVoyage (recommended)",
          {}
        );
      }
      return { ok: true };

    case "BLANK_SAILING":
      // A blanked sailing has NO substitute by definition.
      if (hasReplacementVessel) {
        return {
          ok: false,
          code: "NEW_VESSEL_FORBIDDEN",
          reason: "BLANK_SAILING must not carry a replacement vessel — the sailing is blanked",
        };
      }
      return { ok: true };

    case "PORT_OMISSION":
      if (!input.portCode) {
        return {
          ok: false,
          code: "PORT_CODE_REQUIRED",
          reason: "PORT_OMISSION requires portCode (the port being omitted)",
        };
      }
      return { ok: true };

    case "FAILED_TRANSSHIPMENT":
      if (!input.portCode) {
        return {
          ok: false,
          code: "PORT_CODE_REQUIRED",
          reason:
            "FAILED_TRANSSHIPMENT requires portCode (the transshipment port that failed to connect)",
        };
      }
      return { ok: true };

    case "OFFLOAD":
      // Cargo offloaded at a port — affectedUstns strongly recommended but
      // not a hard baseline requirement.
      return { ok: true };

    default:
      return {
        ok: false,
        code: "UNKNOWN_DISRUPTION_TYPE",
        reason: `unknown disruptionType: ${input.disruptionType}`,
      };
  }
}

// ============ Engine functions ============

export async function declareDisruption(input: DeclareDisruptionInput): Promise<DisruptionResult> {
  try {
    if (!input.disruptionType) {
      return { ok: false, code: "UNKNOWN_DISRUPTION_TYPE", reason: "disruptionType required" };
    }
    if (!(DISRUPTION_TYPES as readonly string[]).includes(input.disruptionType)) {
      return {
        ok: false,
        code: "UNKNOWN_DISRUPTION_TYPE",
        reason: `unknown disruptionType: ${input.disruptionType} (expected one of ${DISRUPTION_TYPES.join("|")})`,
      };
    }
    if (!input.declaredByGtid) {
      return { ok: false, code: "DECLARER_REQUIRED", reason: "declaredByGtid required" };
    }

    // At least one vessel identifier.
    if (!input.vesselImo && !input.vesselName && !input.scheduleId) {
      return {
        ok: false,
        code: "VESSEL_ID_REQUIRED",
        reason: "vesselImo, vesselName or scheduleId required to identify the disrupted vessel",
      };
    }

    // Type-specific semantic rules (ROLLOVER/Substitution/Blank/Omission/TS).
    const semantic = validateTypeSemantics(input);
    if (!semantic.ok) return { ok: false, code: semantic.code, reason: semantic.reason };

    // Cutoff snapshot — stored as given (the clocks impacted by this disruption).
    const dateFields: Array<[string, string | undefined]> = [
      ["newDepartureAt", input.newDepartureAt],
      ["bookingCutoffAt", input.bookingCutoffAt],
      ["siCutoffAt", input.siCutoffAt],
      ["vgmCutoffAt", input.vgmCutoffAt],
      ["cyCutoffAt", input.cyCutoffAt],
    ];
    const dates: Record<string, Date> = {};
    for (const [field, raw] of dateFields) {
      const { date, error } = toDate(field, raw);
      if (error) return { ok: false, code: "INVALID_DATE", reason: error };
      if (date) dates[field] = date;
    }

    // Affected cargo snapshot.
    const affectedUstns = Array.isArray(input.affectedUstns)
      ? input.affectedUstns.map((u) => String(u)).filter((u) => u !== "")
      : [];
    const affectedBookingCount =
      input.affectedBookingCount != null
        ? Number(input.affectedBookingCount)
        : affectedUstns.length;
    if (isNaN(affectedBookingCount) || affectedBookingCount < 0) {
      return {
        ok: false,
        code: "INVALID_COUNT",
        reason: "affectedBookingCount must be a number >= 0",
      };
    }

    const created = await db.vesselScheduleDisruption.create({
      data: {
        disruptionType: input.disruptionType,
        vesselImo: input.vesselImo ?? null,
        vesselName: input.vesselName ?? null,
        voyage: input.voyage ?? null,
        scheduleId: input.scheduleId ?? null,
        portCode: input.portCode ?? null,
        affectedUstns: affectedUstns.length > 0 ? JSON.stringify(affectedUstns) : null,
        affectedBookingCount,
        newVesselImo: input.newVesselImo ?? null,
        newVesselName: input.newVesselName ?? null,
        newVoyage: input.newVoyage ?? null,
        newDepartureAt: dates.newDepartureAt ?? null,
        bookingCutoffAt: dates.bookingCutoffAt ?? null,
        siCutoffAt: dates.siCutoffAt ?? null,
        vgmCutoffAt: dates.vgmCutoffAt ?? null,
        cyCutoffAt: dates.cyCutoffAt ?? null,
        declaredByGtid: input.declaredByGtid,
        status: "DECLARED",
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
    logger.info("[vessel-disruption] declared", {
      disruptionId: created.id,
      disruptionType: created.disruptionType,
      vesselImo: created.vesselImo,
      portCode: created.portCode,
      affectedBookingCount,
    });
    return { ok: true, disruptionId: created.id, status: "DECLARED" };
  } catch (e: any) {
    logger.error("[vessel-disruption] declareDisruption failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function acknowledgeDisruption(input: {
  id: string;
  actorGtid: string;
}): Promise<DisruptionResult> {
  try {
    if (!input.id) return { ok: false, code: "ID_REQUIRED", reason: "id required" };
    if (!input.actorGtid) {
      return { ok: false, code: "ACTOR_REQUIRED", reason: "actorGtid required" };
    }
    const rec = await db.vesselScheduleDisruption
      .findUnique({ where: { id: input.id } })
      .catch(() => null);
    if (!rec) return { ok: false, code: "NOT_FOUND", reason: "disruption not found" };

    const cur = rec.status as DisruptionStatus;
    if (!canTransition(cur, "ACKNOWLEDGED")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot acknowledge from ${cur}`,
      };
    }

    const now = new Date();
    // Actor goes into the metadata JSON {acknowledgedBy}.
    const meta = parseJsonObject(rec.metadata) ?? {};
    meta.acknowledgedBy = input.actorGtid;
    meta.acknowledgedAt = now.toISOString();

    await db.vesselScheduleDisruption.update({
      where: { id: rec.id },
      data: { status: "ACKNOWLEDGED", acknowledgedAt: now, metadata: JSON.stringify(meta) },
    });
    logger.info("[vessel-disruption] acknowledged", {
      disruptionId: rec.id,
      actorGtid: input.actorGtid,
    });
    return { ok: true, disruptionId: rec.id, status: "ACKNOWLEDGED" };
  } catch (e: any) {
    logger.error("[vessel-disruption] acknowledgeDisruption failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function replanDisruption(input: {
  id: string;
  replannedByGtid: string;
  downstreamReassessment?: DownstreamReassessmentInput;
}): Promise<DisruptionResult> {
  try {
    if (!input.id) return { ok: false, code: "ID_REQUIRED", reason: "id required" };
    if (!input.replannedByGtid) {
      return { ok: false, code: "ACTOR_REQUIRED", reason: "replannedByGtid required" };
    }
    const rec = await db.vesselScheduleDisruption
      .findUnique({ where: { id: input.id } })
      .catch(() => null);
    if (!rec) return { ok: false, code: "NOT_FOUND", reason: "disruption not found" };

    // Replan must carry the downstream commitment/cost reassessment the
    // baseline demands — at least a notes or rebookingPlan string.
    const reassessment = input.downstreamReassessment;
    const hasNotes =
      !!reassessment &&
      typeof reassessment === "object" &&
      (String(reassessment.notes ?? "").trim() !== "" ||
        String(reassessment.rebookingPlan ?? "").trim() !== "");
    if (!hasNotes) {
      return {
        ok: false,
        code: "REASSESSMENT_REQUIRED",
        reason:
          "downstreamReassessment required with at least a notes or rebookingPlan string (commitment/cost impact)",
      };
    }

    const cur = rec.status as DisruptionStatus;
    if (!canTransition(cur, "REPLANNED")) {
      return {
        ok: false,
        code: "INVALID_TRANSITION",
        reason: `cannot replan from ${cur}`,
      };
    }

    const now = new Date();
    await db.vesselScheduleDisruption.update({
      where: { id: rec.id },
      data: {
        status: "REPLANNED",
        replannedAt: now,
        replannedByGtid: input.replannedByGtid,
        downstreamReassessment: JSON.stringify(reassessment),
      },
    });
    logger.info("[vessel-disruption] replanned", {
      disruptionId: rec.id,
      replannedByGtid: input.replannedByGtid,
      from: cur,
    });
    return { ok: true, disruptionId: rec.id, status: "REPLANNED" };
  } catch (e: any) {
    logger.error("[vessel-disruption] replanDisruption failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function closeDisruption(input: { id: string }): Promise<DisruptionResult> {
  try {
    if (!input.id) return { ok: false, code: "ID_REQUIRED", reason: "id required" };
    const rec = await db.vesselScheduleDisruption
      .findUnique({ where: { id: input.id } })
      .catch(() => null);
    if (!rec) return { ok: false, code: "NOT_FOUND", reason: "disruption not found" };

    const cur = rec.status as DisruptionStatus;
    if (!canTransition(cur, "CLOSED")) {
      return { ok: false, code: "INVALID_TRANSITION", reason: `cannot close from ${cur}` };
    }

    const now = new Date();
    await db.vesselScheduleDisruption.update({
      where: { id: rec.id },
      data: { status: "CLOSED", closedAt: now },
    });
    logger.info("[vessel-disruption] closed", { disruptionId: rec.id, from: cur });
    return { ok: true, disruptionId: rec.id, status: "CLOSED" };
  } catch (e: any) {
    logger.error("[vessel-disruption] closeDisruption failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function getDisruption(input: { id: string }): Promise<{
  ok: boolean;
  disruption?: Record<string, unknown>;
  reason?: string;
  code?: string;
}> {
  try {
    if (!input.id) return { ok: false, code: "ID_REQUIRED", reason: "id required" };
    const rec = await db.vesselScheduleDisruption
      .findUnique({ where: { id: input.id } })
      .catch(() => null);
    if (!rec) return { ok: false, code: "NOT_FOUND", reason: "disruption not found" };
    return { ok: true, disruption: serializeDisruption(rec) };
  } catch (e: any) {
    logger.error("[vessel-disruption] getDisruption failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

export async function listDisruptions(input: {
  status?: string;
  vesselImo?: string;
  portCode?: string;
  disruptionType?: string;
}): Promise<{
  ok: boolean;
  disruptions?: Array<Record<string, unknown>>;
  count?: number;
  reason?: string;
  code?: string;
}> {
  try {
    const where: Record<string, unknown> = {};
    if (input.status) {
      const validStatuses: DisruptionStatus[] = [
        "DECLARED",
        "ACKNOWLEDGED",
        "REPLANNED",
        "CLOSED",
      ];
      if (!validStatuses.includes(input.status as DisruptionStatus)) {
        return {
          ok: false,
          code: "UNKNOWN_STATUS",
          reason: `unknown status: ${input.status} (expected DECLARED|ACKNOWLEDGED|REPLANNED|CLOSED)`,
        };
      }
      where.status = input.status;
    }
    if (input.disruptionType) {
      if (!(DISRUPTION_TYPES as readonly string[]).includes(input.disruptionType)) {
        return {
          ok: false,
          code: "UNKNOWN_DISRUPTION_TYPE",
          reason: `unknown disruptionType: ${input.disruptionType}`,
        };
      }
      where.disruptionType = input.disruptionType;
    }
    if (input.vesselImo) where.vesselImo = input.vesselImo;
    if (input.portCode) where.portCode = input.portCode;

    const recs = await db.vesselScheduleDisruption.findMany({
      where,
      orderBy: { declaredAt: "desc" }, // newest first
    });
    return {
      ok: true,
      disruptions: recs.map((r: any) => serializeDisruption(r)),
      count: recs.length,
    };
  } catch (e: any) {
    logger.error("[vessel-disruption] listDisruptions failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// ============ Internal: recommended actions per disruption type ============

function recommendedActionsFor(
  rec: any,
  affectedUstns: string[],
  runningClockCount: number
): string[] {
  const vessel = rec.vesselName || rec.vesselImo || rec.scheduleId || "the vessel";
  const voyage = rec.voyage ? ` voyage ${rec.voyage}` : "";
  const newVessel = rec.newVesselName || rec.newVesselImo || "the replacement vessel";
  const newDeparture = rec.newDepartureAt ? new Date(rec.newDepartureAt).toISOString() : null;
  const port = rec.portCode || "the affected port";

  const actions: string[] = [];
  switch (rec.disruptionType) {
    case "ROLLOVER":
      actions.push(
        `Re-book affected cargo (${affectedUstns.length} USTNs) onto ${newVessel}${rec.newVoyage ? ` voyage ${rec.newVoyage}` : ""} departing ${newDeparture}.`
      );
      actions.push(
        "Re-issue booking confirmations and re-circulate revised SI/VGM/CY cutoffs to all shippers on the rolled cargo."
      );
      actions.push(
        "Assess demurrage/detention exposure for containers held at port past the original cutoffs."
      );
      break;
    case "BLANK_SAILING":
      actions.push(
        `Secure an alternate sailing for the ${affectedUstns.length} affected USTNs — ${vessel}${voyage} is blanked and carries no substitute.`
      );
      actions.push(
        "Reassess contractual commitments and rolled-cargo penalties with each affected shipper."
      );
      actions.push(
        "Notify all affected shippers immediately and log commitment impact for the downstream reassessment."
      );
      break;
    case "OFFLOAD":
      actions.push(
        `Arrange port storage or onward carriage for the USTNs offloaded at ${port} from ${vessel}${voyage}.`
      );
      actions.push(
        "Reassess delivery commitments and notify consignees of the revised delivery plan."
      );
      actions.push("Check cargo condition/damage at the offload point before onward carriage.");
      break;
    case "PORT_OMISSION":
      actions.push(
        `Divert cargo bound for ${port} to the nearest alternate port or arrange a feeder connection from the next port of call.`
      );
      actions.push(
        "Revise the inland transport plan from the alternate discharge port and update ETAs to consignees."
      );
      actions.push("Re-check customs/clearance requirements at the alternate discharge port.");
      break;
    case "VESSEL_SUBSTITUTION":
      actions.push(
        `Update all booking references from ${vessel}${voyage} to ${newVessel}${rec.newVoyage ? ` voyage ${rec.newVoyage}` : ""} and confirm space/equipment on the substitute.`
      );
      actions.push(
        "Communicate the new cutoffs (booking/SI/VGM/CY) to all shippers on the substituted cargo."
      );
      break;
    case "FAILED_TRANSSHIPMENT":
      actions.push(
        `Book a recovery sailing out of ${port} for the transshipment cargo that failed to connect.`
      );
      actions.push(
        "Assess transshipment-port dwell/demurrage exposure and track the cargo at the terminal."
      );
      actions.push("Update downstream ETAs and notify consignees of the revised connection.");
      break;
    default:
      actions.push("Reassess downstream commitments for the affected cargo.");
  }
  if (runningClockCount > 0) {
    actions.push(
      `Review the ${runningClockCount} RUNNING SLA clock(s) tied to the affected USTNs and recalendarize them as part of the replan.`
    );
  }
  if (rec.status === "CLOSED") {
    actions.push("Disruption is CLOSED — actions are historical reference only.");
  }
  return actions;
}

/**
 * READ-ONLY computed impact summary — the "downstream reassessment" helper.
 * Counts affected USTNs, cross-references RUNNING LogisticsSlaClock rows for
 * those USTNs (cross-domain read only — NEVER writes), and returns
 * recommended actions per disruption type.
 */
export async function assessDisruptionImpact(input: { id: string }): Promise<{
  ok: boolean;
  disruptionId?: string;
  disruptionType?: string;
  status?: DisruptionStatus;
  affectedUstnCount?: number;
  affectedBookingCount?: number;
  runningClocks?: Array<{ ustn: string; clockType: string; deadlineAt: string | null }>;
  recommendedActions?: string[];
  reason?: string;
  code?: string;
}> {
  try {
    if (!input.id) return { ok: false, code: "ID_REQUIRED", reason: "id required" };
    const rec = await db.vesselScheduleDisruption
      .findUnique({ where: { id: input.id } })
      .catch(() => null);
    if (!rec) return { ok: false, code: "NOT_FOUND", reason: "disruption not found" };

    const affectedUstns = parseJsonArray(rec.affectedUstns);

    // Cross-domain read: which SLA clocks referencing the affected USTNs are
    // still RUNNING. Defensive — a clock-store failure degrades to an empty
    // list rather than failing the assessment.
    let clocks: any[] = [];
    if (affectedUstns.length > 0) {
      clocks = await db.logisticsSlaClock
        .findMany({
          where: { ustn: { in: affectedUstns }, status: "RUNNING" },
          orderBy: { deadlineAt: "asc" }, // most urgent first
        })
        .catch((e: any) => {
          logger.error("[vessel-disruption] SLA clock cross-read failed (non-fatal)", {
            error: e?.message,
          });
          return [];
        });
    }

    const runningClocks = clocks.map((c: any) => ({
      ustn: c.ustn,
      clockType: c.clockType,
      deadlineAt: c.deadlineAt ? new Date(c.deadlineAt).toISOString() : null,
    }));

    return {
      ok: true,
      disruptionId: rec.id,
      disruptionType: rec.disruptionType as DisruptionType,
      status: rec.status as DisruptionStatus,
      affectedUstnCount: affectedUstns.length,
      affectedBookingCount: rec.affectedBookingCount,
      runningClocks,
      recommendedActions: recommendedActionsFor(rec, affectedUstns, runningClocks.length),
    };
  } catch (e: any) {
    logger.error("[vessel-disruption] assessDisruptionImpact failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

// @ts-nocheck
/**
 * SGTX — §32 Logistics SLA Clocks Engine
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §32 — 13 independent
 * logistics clocks. Prior to this engine, only payment-settlement SLAs existed
 * (payment-sla/index.ts, 5 types covering MANIFEST_GENERATION → USD_SETTLEMENT).
 * The baseline forbids substituting generic severity-hour tables for these
 * operational clocks: each tracks a distinct logistics milestone with its own
 * start/stop event, responsible party, calendar/timezone, and escalation.
 *
 * The 13 clocks (LOGISTICS_SLA_TYPES):
 *   1.  QUOTE_RESPONSE  — seller must respond to a buyer's RFQ
 *   2.  BOOKING         — carrier confirms booking after request
 *   3.  EMPTY_PICKUP    — empty container dispatched from depot
 *   4.  LOADING         — cargo stuffing / loading at origin
 *   5.  GATE_IN         — container gated-in at terminal
 *   6.  DEPARTURE       — vessel/vehicle departs origin
 *   7.  BORDER          — border crossing / customs transit
 *   8.  HANDOVER        — provider-to-provider custody transfer (§7)
 *   9.  ARRIVAL         — arrival at destination terminal
 *   10. CUSTOMS         — customs clearance at destination
 *   11. DELIVERY        — POD / final delivery to consignee
 *   12. EMPTY_RETURN    — empty container returned to depot
 *   13. PAYMENT         — payment for the logistics leg (distinct from
 *                         payment-sla's bank-leg SLAs — this is the
 *                         commercial payment window per the logistics contract)
 *
 * Lifecycle: RUNNING → STOPPED (on time) | BREACHED (past deadline) | WAIVED
 *   (governor-approved exception, append-only). checkBreaches() is the sweep
 *   that flips RUNNING clocks past their deadlineAt to BREACHED.
 *
 * Calendar/timezone: the deadline is stored as an absolute instant (deadlineAt)
 * computed from startedAt + the clock-type's default target. Holiday-aware
 * deadline extension is a follow-up (tracked in metadata.calendarRef); the
 * engine stores the timezone and escalation threshold so a future calendar
 * service can adjust without schema changes.
 *
 * All DB writes are defensive (try/catch, never throw to caller).
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ §32 Clock type catalogue ============

export type LogisticsSlaType =
  | "QUOTE_RESPONSE"
  | "BOOKING"
  | "EMPTY_PICKUP"
  | "LOADING"
  | "GATE_IN"
  | "DEPARTURE"
  | "BORDER"
  | "HANDOVER"
  | "ARRIVAL"
  | "CUSTOMS"
  | "DELIVERY"
  | "EMPTY_RETURN"
  | "PAYMENT";

export interface LogisticsSlaTarget {
  clockType: LogisticsSlaType;
  label: string;
  /** Default target duration in milliseconds (naive — not calendar-adjusted). */
  targetMs: number;
  /** Minutes before the deadline to pre-escalate (0 = escalate only on breach). */
  defaultEscalationThresholdMins: number;
  /** The party role typically responsible for completing this milestone. */
  defaultResponsibleRole: string;
}

export const LOGISTICS_SLA_TARGETS: Record<LogisticsSlaType, LogisticsSlaTarget> = {
  QUOTE_RESPONSE: {
    clockType: "QUOTE_RESPONSE",
    label: "Seller responds to buyer RFQ",
    targetMs: 24 * 60 * 60 * 1000, // 24h
    defaultEscalationThresholdMins: 240, // 4h before
    defaultResponsibleRole: "SELLER",
  },
  BOOKING: {
    clockType: "BOOKING",
    label: "Carrier confirms booking",
    targetMs: 6 * 60 * 60 * 1000, // 6h
    defaultEscalationThresholdMins: 60,
    defaultResponsibleRole: "CARRIER",
  },
  EMPTY_PICKUP: {
    clockType: "EMPTY_PICKUP",
    label: "Empty container dispatched from depot",
    targetMs: 24 * 60 * 60 * 1000, // 24h
    defaultEscalationThresholdMins: 240,
    defaultResponsibleRole: "DEPOT",
  },
  LOADING: {
    clockType: "LOADING",
    label: "Cargo stuffing / loading at origin",
    targetMs: 12 * 60 * 60 * 1000, // 12h
    defaultEscalationThresholdMins: 120,
    defaultResponsibleRole: "SHIPPER",
  },
  GATE_IN: {
    clockType: "GATE_IN",
    label: "Container gated-in at terminal",
    targetMs: 4 * 60 * 60 * 1000, // 4h
    defaultEscalationThresholdMins: 60,
    defaultResponsibleRole: "TERMINAL",
  },
  DEPARTURE: {
    clockType: "DEPARTURE",
    label: "Vessel/vehicle departs origin",
    targetMs: 48 * 60 * 60 * 1000, // 48h (schedule-dependent)
    defaultEscalationThresholdMins: 360,
    defaultResponsibleRole: "CARRIER",
  },
  BORDER: {
    clockType: "BORDER",
    label: "Border crossing / customs transit",
    targetMs: 24 * 60 * 60 * 1000, // 24h
    defaultEscalationThresholdMins: 180,
    defaultResponsibleRole: "CUSTOMS_BROKER",
  },
  HANDOVER: {
    clockType: "HANDOVER",
    label: "Provider-to-provider custody transfer (§7)",
    targetMs: 4 * 60 * 60 * 1000, // 4h
    defaultEscalationThresholdMins: 60,
    defaultResponsibleRole: "PERFORMING_CARRIER",
  },
  ARRIVAL: {
    clockType: "ARRIVAL",
    label: "Arrival at destination terminal",
    targetMs: 0, // schedule-driven — no default target (set per-clock)
    defaultEscalationThresholdMins: 0,
    defaultResponsibleRole: "CARRIER",
  },
  CUSTOMS: {
    clockType: "CUSTOMS",
    label: "Customs clearance at destination",
    targetMs: 48 * 60 * 60 * 1000, // 48h
    defaultEscalationThresholdMins: 360,
    defaultResponsibleRole: "CUSTOMS_BROKER",
  },
  DELIVERY: {
    clockType: "DELIVERY",
    label: "POD / final delivery to consignee",
    targetMs: 24 * 60 * 60 * 1000, // 24h after arrival/release
    defaultEscalationThresholdMins: 180,
    defaultResponsibleRole: "LSP",
  },
  EMPTY_RETURN: {
    clockType: "EMPTY_RETURN",
    label: "Empty container returned to depot",
    targetMs: 5 * 24 * 60 * 60 * 1000, // 5 days (free-time dependent)
    defaultEscalationThresholdMins: 720,
    defaultResponsibleRole: "CONSIGNEE",
  },
  PAYMENT: {
    clockType: "PAYMENT",
    label: "Logistics leg commercial payment",
    targetMs: 7 * 24 * 60 * 60 * 1000, // 7 days (terms-dependent)
    defaultEscalationThresholdMins: 720,
    defaultResponsibleRole: "PAYER",
  },
};

export const ALL_LOGISTICS_SLA_TYPES = Object.keys(
  LOGISTICS_SLA_TARGETS,
) as LogisticsSlaType[];

export function isValidLogisticsSlaType(t: string): t is LogisticsSlaType {
  return t in LOGISTICS_SLA_TARGETS;
}

// ============ Status ============

export type ClockStatus = "RUNNING" | "STOPPED" | "BREACHED" | "WAIVED";

// ============ Inputs / Results ============

export interface StartClockInput {
  ustn: string;
  legId?: string;
  clockType: LogisticsSlaType;
  responsiblePartyGtid?: string;
  timezone?: string;
  /** Override the default target (ms). 0 = use catalogue default. */
  targetMsOverride?: number;
  escalationThresholdMins?: number;
  metadata?: Record<string, unknown>;
}

export interface StartClockResult {
  ok: boolean;
  clockId?: string;
  deadlineAt?: string;
  status?: ClockStatus;
  reason?: string;
  code?: string;
}

export interface StopClockInput {
  clockId: string;
  actorGtid?: string;
}

export interface WaiveClockInput {
  clockId: string;
  waivedByGtid: string;
  reason: string;
}

// ============ Engine functions ============

/**
 * Start a logistics SLA clock. The clock is created RUNNING with deadlineAt =
 * now + target (naive, not calendar-adjusted). Idempotent per (ustn, legId,
 * clockType): if a RUNNING clock already exists for the same key, it is
 * returned as-is rather than duplicated.
 */
export async function startClock(input: StartClockInput): Promise<StartClockResult> {
  try {
    if (!input.ustn) return { ok: false, code: "INVALID", reason: "ustn required" };
    if (!isValidLogisticsSlaType(input.clockType)) {
      return { ok: false, code: "INVALID", reason: `unknown clockType: ${input.clockType}` };
    }
    const target = LOGISTICS_SLA_TARGETS[input.clockType];
    const targetMs = input.targetMsOverride && input.targetMsOverride > 0
      ? input.targetMsOverride
      : target.targetMs;
    const now = new Date();
    const deadline = new Date(now.getTime() + targetMs);

    // Idempotency: return existing RUNNING clock for same (ustn, legId, clockType).
    const existing = await db.logisticsSlaClock.findFirst({
      where: {
        ustn: input.ustn,
        clockType: input.clockType,
        legId: input.legId ?? null,
        status: "RUNNING",
      },
      orderBy: { startedAt: "desc" },
    }).catch(() => null);
    if (existing) {
      return {
        ok: true,
        clockId: existing.id,
        deadlineAt: existing.deadlineAt.toISOString(),
        status: "RUNNING",
      };
    }

    const clock = await db.logisticsSlaClock.create({
      data: {
        ustn: input.ustn,
        legId: input.legId ?? null,
        clockType: input.clockType,
        status: "RUNNING",
        startedAt: now,
        deadlineAt: deadline,
        responsiblePartyGtid: input.responsiblePartyGtid ?? null,
        timezone: input.timezone ?? "Africa/Cairo",
        escalationThresholdMins: input.escalationThresholdMins ?? target.defaultEscalationThresholdMins,
        metadata: input.metadata ? JSON.stringify(input.metadata) : null,
      },
    });
    logger.info("[logistics-sla] clock started", {
      clockId: clock.id,
      ustn: input.ustn,
      clockType: input.clockType,
      deadlineAt: deadline.toISOString(),
    });
    return {
      ok: true,
      clockId: clock.id,
      deadlineAt: deadline.toISOString(),
      status: "RUNNING",
    };
  } catch (e: any) {
    logger.error("[logistics-sla] startClock failed", { error: e?.message });
    return { ok: false, code: "INTERNAL", reason: e?.message || "internal error" };
  }
}

/**
 * Stop (complete) a logistics SLA clock. Sets status STOPPED + stoppedAt.
 * Refuses if the clock is not RUNNING (already stopped/breached/waived).
 */
export async function stopClock(input: StopClockInput): Promise<{ ok: boolean; reason?: string }> {
  try {
    if (!input.clockId) return { ok: false, reason: "clockId required" };
    const clock = await db.logisticsSlaClock.findUnique({ where: { id: input.clockId } });
    if (!clock) return { ok: false, reason: "clock not found" };
    if (clock.status !== "RUNNING") {
      return { ok: false, reason: `clock is ${clock.status}, cannot stop` };
    }
    await db.logisticsSlaClock.update({
      where: { id: input.clockId },
      data: { status: "STOPPED", stoppedAt: new Date() },
    });
    logger.info("[logistics-sla] clock stopped", { clockId: input.clockId, actor: input.actorGtid });
    return { ok: true };
  } catch (e: any) {
    logger.error("[logistics-sla] stopClock failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}

/**
 * Sweep all RUNNING clocks whose deadlineAt has passed and flip them to
 * BREACHED. Returns the count of newly-breached clocks. Intended to be called
 * by a periodic cron (/api/sgtx/logistics-sla/check-breaches) or on-demand.
 */
export async function checkBreaches(): Promise<{
  ok: boolean;
  checked: number;
  breached: number;
  escalated: number;
}> {
  try {
    const now = new Date();
    // Find RUNNING clocks past deadline.
    const overdue = await db.logisticsSlaClock.findMany({
      where: { status: "RUNNING", deadlineAt: { lt: now } },
      select: { id: true },
    });
    // Find RUNNING clocks past the escalation threshold (pre-breach escalation).
    const running = await db.logisticsSlaClock.findMany({
      where: { status: "RUNNING", escalatedAt: null },
      select: { id: true, deadlineAt: true, escalationThresholdMins: true },
    });
    let escalated = 0;
    for (const c of running) {
      const escalateAt = new Date(c.deadlineAt.getTime() - c.escalationThresholdMins * 60_000);
      if (escalateAt <= now && c.escalationThresholdMins > 0) {
        await db.logisticsSlaClock.update({
          where: { id: c.id },
          data: { escalatedAt: now },
        }).catch(() => {});
        escalated++;
      }
    }
    // Flip overdue → BREACHED.
    let breached = 0;
    for (const c of overdue) {
      await db.logisticsSlaClock.update({
        where: { id: c.id },
        data: { status: "BREACHED", breachedAt: now },
      }).catch(() => {});
      breached++;
    }
    if (breached > 0 || escalated > 0) {
      logger.info("[logistics-sla] checkBreaches", { breached, escalated, running: running.length });
    }
    return { ok: true, checked: running.length, breached, escalated };
  } catch (e: any) {
    logger.error("[logistics-sla] checkBreaches failed", { error: e?.message });
    return { ok: false, checked: 0, breached: 0, escalated: 0 };
  }
}

/**
 * Waive a breached clock (governor-approved exception). Append-only: the
 * breach record (breachedAt) is preserved; only status → WAIVED + waiver
 * attribution is added. Refuses on non-BREACHED clocks.
 */
export async function waiveClock(input: WaiveClockInput): Promise<{ ok: boolean; reason?: string }> {
  try {
    if (!input.clockId || !input.waivedByGtid || !input.reason) {
      return { ok: false, reason: "clockId, waivedByGtid, reason all required" };
    }
    const clock = await db.logisticsSlaClock.findUnique({ where: { id: input.clockId } });
    if (!clock) return { ok: false, reason: "clock not found" };
    if (clock.status !== "BREACHED") {
      return { ok: false, reason: `only BREACHED clocks can be waived (is ${clock.status})` };
    }
    await db.logisticsSlaClock.update({
      where: { id: input.clockId },
      data: {
        status: "WAIVED",
        waivedAt: new Date(),
        waivedByGtid: input.waivedByGtid,
        waiverReason: input.reason,
      },
    });
    logger.info("[logistics-sla] clock waived", { clockId: input.clockId, by: input.waivedByGtid });
    return { ok: true };
  } catch (e: any) {
    logger.error("[logistics-sla] waiveClock failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}

/**
 * Get all clocks for a USTN (optionally filtered by status / clockType).
 */
export async function getClocksForUstn(
  ustn: string,
  filter?: { status?: ClockStatus; clockType?: LogisticsSlaType },
): Promise<{
  ok: boolean;
  clocks?: Array<Record<string, unknown>>;
  reason?: string;
}> {
  try {
    if (!ustn) return { ok: false, reason: "ustn required" };
    const where: Record<string, unknown> = { ustn };
    if (filter?.status) where.status = filter.status;
    if (filter?.clockType) where.clockType = filter.clockType;
    const clocks = await db.logisticsSlaClock.findMany({
      where,
      orderBy: { startedAt: "desc" },
    });
    return {
      ok: true,
      clocks: clocks.map((c) => ({
        id: c.id,
        ustn: c.ustn,
        legId: c.legId,
        clockType: c.clockType,
        status: c.status,
        startedAt: c.startedAt.toISOString(),
        deadlineAt: c.deadlineAt.toISOString(),
        stoppedAt: c.stoppedAt?.toISOString() ?? null,
        breachedAt: c.breachedAt?.toISOString() ?? null,
        waivedAt: c.waivedAt?.toISOString() ?? null,
        waivedByGtid: c.waivedByGtid,
        waiverReason: c.waiverReason,
        responsiblePartyGtid: c.responsiblePartyGtid,
        timezone: c.timezone,
        escalationThresholdMins: c.escalationThresholdMins,
        escalatedAt: c.escalatedAt?.toISOString() ?? null,
        metadata: c.metadata,
      })),
    };
  } catch (e: any) {
    logger.error("[logistics-sla] getClocksForUstn failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}

/**
 * Summary stats for a USTN — counts by status + by clockType. Used by
 * control-tower dashboards and the Trade Health Score.
 */
export async function getClockSummary(ustn: string): Promise<{
  ok: boolean;
  byStatus?: Record<string, number>;
  byType?: Record<string, { running: number; breached: number; stopped: number; waived: number }>;
  reason?: string;
}> {
  try {
    if (!ustn) return { ok: false, reason: "ustn required" };
    const clocks = await db.logisticsSlaClock.findMany({
      where: { ustn },
      select: { clockType: true, status: true },
    });
    const byStatus: Record<string, number> = {};
    const byType: Record<string, { running: number; breached: number; stopped: number; waived: number }> = {};
    for (const c of clocks) {
      byStatus[c.status] = (byStatus[c.status] ?? 0) + 1;
      if (!byType[c.clockType]) {
        byType[c.clockType] = { running: 0, breached: 0, stopped: 0, waived: 0 };
      }
      const bucket = c.status.toLowerCase() as "running" | "breached" | "stopped" | "waived";
      if (bucket in byType[c.clockType]) {
        byType[c.clockType][bucket]++;
      }
    }
    return { ok: true, byStatus, byType };
  } catch (e: any) {
    logger.error("[logistics-sla] getClockSummary failed", { error: e?.message });
    return { ok: false, reason: e?.message || "internal error" };
  }
}

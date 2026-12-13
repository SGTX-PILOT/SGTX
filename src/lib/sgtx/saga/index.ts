// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Saga Compensating Actions Engine (N4, Innovation Cycle 2)
// ═══════════════════════════════════════════════════════════════════════════
//
// Research basis (docs/strategy/INNOVATION-ROADMAP-2026-11-18.md):
//   R2 mechanism "saga + event-sourcing compensating actions — e.g.
//   customs-rejected → auto rollback freight-ready + financier notify"
//   scored 8.5. The pattern the platform lacked: when a downstream stage
//   (customs, settlement, cold chain) fails, the upstream optimistic state
//   that was advanced on the assumption of success must be ROLLED BACK
//   and the exposed parties notified — as a durable, replayable, tamper-
//   evidenced workflow on the canonical event spine.
//
// Design (production patterns mirrored from the classic Sagas paper
// [Garcia-Molina & Salem 1987] + AWS Step Functions compensating
// transactions — no workflow engine dependency, plain Prisma state):
//
//   • A saga is a NAMED sequence of compensating steps. Every attempt is
//     journaled in the SagaStep ledger (one row per (ustn, sagaName,
//     stepKey)); execution is IDEMPOTENT — a re-run skips steps whose row
//     is already EXECUTED and retries rows that are FAILED. The ledger row
//     is the durability unit: crash between steps → re-run completes the
//     remainder without duplicating the completed work.
//
//   • Every step MUTATES REAL DOMAIN STATE (Shipment.status rollback,
//     Milestone re-open, Trade.status re-open, InboxItem notification,
//     ColdChainAlert insert, ReInspectionRequest insert) — the 2026-11
//     audit rejected "compensations" that only wrote log rows, so each
//     step records a before/after diff of exactly what changed in
//     payloadJson (evidence-grade, not just a log line).
//
//   • The final step of every saga appends a SAGA_COMPENSATION_EXECUTED
//     event to the immutable, hash-chained CanonicalEvent spine (§12-18),
//     with parentEventId = the trigger event (§15 event causality) and an
//     idempotencyKey `saga:{ustn}:{sagaName}` (§18) so replays never
//     duplicate spine events.
//
//   • Failure is LOUD: a step that throws is marked FAILED with the error
//     serialized into payloadJson, the run halts fail-fast (later steps
//     are not attempted), and the error surfaces in the API response.
//     Nothing is silently swallowed.
//
//   • Serialized execution: concurrent runSaga calls for the same
//     (ustn, sagaName) are chained through an in-process lock so two
//     simultaneous requests cannot double-execute a step.
//
// Registered sagas:
//   CUSTOMS_REJECTION_ROLLBACK — customs rejection → freight-stage
//     rollback + financier notification + spine event.
//   SETTLEMENT_REVERSAL — failed/expired settlement → settlement
//     milestone re-open + buyer/seller notification + spine event.
//   COLD_CHAIN_BREACH — temperature excursion → cold-chain alert +
//     QC re-inspection request + spine event.
// ═══════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { appendEvent } from "@/lib/sgtx/event-spine";

// ============ Types ============

export type SagaStepAction = "COMPENSATE" | "FORWARD" | "RETRY";
export type SagaStepState = "PENDING" | "EXECUTED" | "FAILED" | "SKIPPED";

/** Domain state handed to every step executor. */
export interface SagaContext {
  ustn: string;
  tradeId: string;
  buyerGtid: string;
  sellerGtid: string;
  tradeStatus: string;
  tradePhase: number;
  /** Actor that fired the saga (middleware x-tenant-gtid) — best effort. */
  actorGtid: string | null;
  /** Canonical event that triggered the run (§15 causality link). */
  triggerEventId: string | null;
  /** Caller-supplied context (POST body `context` / `contextJson`). */
  context: Record<string, unknown>;
}

/** Result of one step's domain mutation. */
export interface StepOutcome {
  /** Did this execution actually mutate domain state? */
  changed: boolean;
  /** One-line human summary of what the step did. */
  summary: string;
  /** Evidence-grade details (before/after diffs, ids, counts). */
  details?: Record<string, unknown>;
}

type StepExecutor = (ctx: SagaContext) => Promise<StepOutcome>;

export interface SagaStepDef {
  key: string;
  action: SagaStepAction;
  label: string;
  description: string;
  execute: StepExecutor;
}

export interface SagaDefinition {
  name: string;
  label: string;
  description: string;
  trigger: { eventTypes: string[]; description: string };
  steps: SagaStepDef[];
}

export interface SagaStepResult {
  stepKey: string;
  action: SagaStepAction;
  label: string;
  state: SagaStepState;
  changed: boolean;
  summary: string;
  payload: Record<string, unknown> | null;
  error?: string;
}

export type SagaRunOutcome = "COMPLETED" | "ALREADY_COMPLETE" | "PARTIAL" | "FAILED";

export interface SagaRunResult {
  ustn: string;
  sagaName: string;
  outcome: SagaRunOutcome;
  triggerEventId: string | null;
  startedAt: string;
  finishedAt: string;
  steps: SagaStepResult[];
}

export interface RunSagaInput {
  ustn: string;
  sagaName: string;
  triggerEventId?: string | null;
  contextJson?: string | null;
  context?: Record<string, unknown> | null;
  actorGtid?: string | null;
}

// ============ Small helpers ============

function num(value: unknown, fallback: number | null = null): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return fallback;
}

function str(value: unknown, fallback: string | null = null): string | null {
  if (typeof value === "string" && value.trim() !== "") return value.trim();
  return fallback;
}

function parseJsonSafe(raw: string | null | undefined): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

// ============ Domain primitives ============

/**
 * Freight-stage rollback map for Shipment.status — one stage back along the
 * documented chain PLANNED → LOADED → DEPARTED → IN_TRANSIT → ARRIVED →
 * RELEASED → DELIVERED (schema comment on Shipment.status).
 */
const SHIPMENT_PRIOR_STAGE: Record<string, string> = {
  DELIVERED: "ARRIVED",
  RELEASED: "ARRIVED",
  ARRIVED: "IN_TRANSIT",
  IN_TRANSIT: "DEPARTED",
  DEPARTED: "LOADED",
  LOADED: "PLANNED",
};

/** InboxItem categories (schema enum comment on InboxItem.category). */
const INBOX_CATEGORY = {
  COMPLIANCE: "COMPLIANCE",
  NEEDS_PAYMENT: "NEEDS_PAYMENT",
  SHIPMENT_ALERT: "SHIPMENT_ALERT",
} as const;

/**
 * Create an InboxItem for a tenant unless an identical undismissed item
 * already exists (step-level idempotency on top of the SagaStep guard).
 */
async function notifyTenant(opts: {
  tenantGtid: string;
  tradeId: string | null;
  category: string;
  priority: number;
  title: string;
  description: string;
  ctaLabel?: string;
}): Promise<{ created: boolean; inboxItemId: string | null }> {
  const existing = await db.inboxItem.findFirst({
    where: { tenantGtid: opts.tenantGtid, title: opts.title, dismissed: false },
    select: { id: true },
  });
  if (existing) return { created: false, inboxItemId: existing.id };

  const row = await db.inboxItem.create({
    data: {
      tenantGtid: opts.tenantGtid,
      tradeId: opts.tradeId,
      category: opts.category,
      priority: opts.priority,
      title: opts.title,
      description: opts.description,
      ctaLabel: opts.ctaLabel ?? null,
    },
    select: { id: true },
  });
  return { created: true, inboxItemId: row.id };
}

/**
 * Resolve the financiers (BANK/PFI tenants) linked to a trade:
 *   1. FinancingRequest(tradeId OR ustn) → FinancingBid.financierGtid
 *      (every bid placed on the trade's financing requests).
 *   2. Fallback: tenants holding a FinancierPreference with
 *      notificationsEnabled=true (the financing network that opted into
 *      financing notifications).
 */
async function resolveFinanciers(ctx: SagaContext): Promise<string[]> {
  const requests = await db.financingRequest.findMany({
    where: { OR: [{ tradeId: ctx.tradeId }, { ustn: ctx.ustn }] },
    select: { id: true },
  });
  const financierGtids: string[] = [];
  if (requests.length > 0) {
    const bids = await db.financingBid.findMany({
      where: { requestId: { in: requests.map((r) => r.id) } },
      select: { financierGtid: true },
    });
    financierGtids.push(...bids.map((b) => b.financierGtid));
  }
  if (financierGtids.length === 0) {
    const prefs = await db.financierPreference.findMany({
      where: { notificationsEnabled: true },
      select: { financierGtid: true },
    });
    financierGtids.push(...prefs.map((p) => p.financierGtid));
  }
  return [...new Set(financierGtids)];
}

// ============ Shared APPEND_SPINE step factory ============

/**
 * Append the saga's compensation event to the canonical event spine.
 * Idempotent via idempotencyKey `saga:{ustn}:{sagaName}` (§18) and linked
 * to the trigger event via parentEventId (§15 event causality).
 */
function makeAppendSpineStep(sagaName: string): SagaStepDef {
  return {
    key: "APPEND_SPINE",
    action: "COMPENSATE",
    label: "Append compensation event to the canonical spine",
    description:
      "Append a SAGA_COMPENSATION_EXECUTED event (category COMMAND) to the immutable hash-chained CanonicalEvent spine, parented on the trigger event, with an idempotency key so replays never duplicate.",
    async execute(ctx: SagaContext): Promise<StepOutcome> {
      const idempotencyKey = `saga:${ctx.ustn}:${sagaName}`;

      // Belt-and-braces idempotency on the spine itself: the spine's own §18
      // lookup can no-op on this Prisma build, so re-check the indexed
      // idempotencyKey column directly — a retry after a crash between
      // append and journaling must never append a second event.
      const alreadyAppended = await db.canonicalEvent.findFirst({
        where: { idempotencyKey },
        select: { eventId: true, eventType: true, eventHash: true, parentEventId: true },
      });
      if (alreadyAppended) {
        return {
          changed: false,
          summary: `SAGA_COMPENSATION_EXECUTED event ${alreadyAppended.eventId} already on the spine — reused (idempotent)`,
          details: {
            eventId: alreadyAppended.eventId,
            eventType: alreadyAppended.eventType,
            eventHash: alreadyAppended.eventHash,
            idempotencyKey,
          },
        };
      }

      const event = await appendEvent({
        ustn: ctx.ustn,
        parentEventId: ctx.triggerEventId || null,
        eventType: "SAGA_COMPENSATION_EXECUTED",
        eventTypeCategory: "COMMAND",
        sourceSystem: "SGTX",
        actor: ctx.actorGtid || "SGTX-SAGA-ENGINE",
        sourceReference: sagaName,
        idempotencyKey,
        notes: `Saga ${sagaName} compensation executed for ${ctx.ustn} (trigger ${ctx.triggerEventId || "manual"})`,
      });
      if (!event) {
        throw new Error("canonical spine append failed — appendEvent returned null");
      }
      return {
        changed: true,
        summary: `SAGA_COMPENSATION_EXECUTED event ${event.eventId} appended to the spine`,
        details: {
          eventId: event.eventId,
          eventType: event.eventType,
          category: event.eventTypeCategory,
          parentEventId: event.parentEventId,
          eventHash: event.eventHash,
          idempotencyKey: event.idempotencyKey,
        },
      };
    },
  };
}

// ============ Saga 1: CUSTOMS_REJECTION_ROLLBACK ============

const CUSTOMS_ROLLBACK_MILESTONE: SagaStepDef = {
  key: "ROLLBACK_MILESTONE",
  action: "COMPENSATE",
  label: "Roll back freight-stage state (milestones + shipments)",
  description:
    "Revert the trade's affected milestone/shipment status to its prior freight-stage value: CONFIRMED customs/delivery milestones return to PENDING (clearing confirmation), and every active shipment rolls one stage back along PLANNED→LOADED→DEPARTED→IN_TRANSIT→ARRIVED→RELEASED→DELIVERED. Real db updateMany calls with before/after recorded.",
  async execute(ctx): Promise<StepOutcome> {
    const details: Record<string, unknown> = {};
    let changed = false;

    // ── 1a. Milestones invalidated by the customs rejection ──
    // Customs clearance and everything downstream of it was advanced on the
    // assumption the declaration would clear; a rejection reverts them.
    const affectedMilestoneTypes = ["CUSTOMS_CLEARANCE", "DELIVERY", "FULL"];
    const milestones = await db.milestone.findMany({
      where: { ustn: ctx.ustn, status: { in: ["CONFIRMED", "AUTO_CONFIRMED"] } },
      select: { id: true, type: true, status: true, confirmedAt: true, confirmedByGtid: true },
      orderBy: { sequence: "asc" },
    });
    const toRevert = milestones.filter((m) => affectedMilestoneTypes.includes(m.type));
    const milestoneBefore = toRevert.map((m) => ({ id: m.id, type: m.type, status: m.status }));
    if (toRevert.length > 0) {
      const res = await db.milestone.updateMany({
        where: { id: { in: toRevert.map((m) => m.id) } },
        data: {
          status: "PENDING",
          confirmedAt: null,
          confirmedByGtid: null,
          actorGtid: null,
        },
      });
      changed = changed || res.count > 0;
    }
    details.milestones = {
      scannedConfirmed: milestones.length,
      reverted: milestoneBefore.length ? milestoneBefore.map((m) => ({ ...m, toStatus: "PENDING" })) : [],
      note:
        toRevert.length === 0
          ? "no confirmed customs/delivery milestone rows to revert on this trade"
          : `${toRevert.length} milestone row(s) reverted to PENDING (confirmation cleared)`,
    };

    // ── 1b. Shipment freight-stage rollback (one stage back) ──
    const shipments = await db.shipment.findMany({
      where: { tradeId: ctx.tradeId },
      select: { id: true, sequence: true, status: true, containerNo: true },
      orderBy: { sequence: "asc" },
    });
    const shipmentDiffs: Array<{
      id: string;
      sequence: number;
      containerNo: string | null;
      from: string;
      to: string;
    }> = [];
    for (const s of shipments) {
      const prior = SHIPMENT_PRIOR_STAGE[s.status];
      if (!prior || prior === s.status) continue;
      await db.shipment.update({
        where: { id: s.id },
        data: { status: prior },
        select: { id: true },
      });
      shipmentDiffs.push({
        id: s.id,
        sequence: s.sequence,
        containerNo: s.containerNo,
        from: s.status,
        to: prior,
      });
      changed = true;
    }
    details.shipments = {
      scanned: shipments.length,
      rolledBack: shipmentDiffs,
      note:
        shipmentDiffs.length === 0
          ? "no shipment in a revertible freight stage"
          : `${shipmentDiffs.length} shipment row(s) rolled back one freight stage`,
    };

    if (!changed) {
      return {
        changed: false,
        summary:
          "no revertible freight-stage state found (no confirmed customs/delivery milestones, no active shipments) — nothing to roll back",
        details,
      };
    }
    return {
      changed: true,
      summary: `freight stage rolled back: ${milestoneBefore.length} milestone(s) to PENDING, ${shipmentDiffs.length} shipment(s) one stage back`,
      details,
    };
  },
};

const NOTIFY_FINANCIER: SagaStepDef = {
  key: "NOTIFY_FINANCIER",
  action: "COMPENSATE",
  label: "Notify the financing bank / PFI tenants",
  description:
    "Create an InboxItem row (category COMPLIANCE, priority 90) for every financing bank / private financier tenant linked to the trade — financiers resolved via FinancingRequest→FinancingBid.financierGtid, falling back to tenants holding an opted-in FinancierPreference.",
  async execute(ctx): Promise<StepOutcome> {
    const financiers = await resolveFinanciers(ctx);
    const created: Array<{ tenantGtid: string; inboxItemId: string | null; created: boolean }> = [];
    for (const gtid of financiers) {
      const res = await notifyTenant({
        tenantGtid: gtid,
        tradeId: ctx.tradeId,
        category: INBOX_CATEGORY.COMPLIANCE,
        priority: 90,
        title: `Customs rejection — financing exposure (${ctx.ustn})`,
        description:
          `The customs declaration on trade ${ctx.ustn} was rejected. Freight-stage state has been automatically rolled back by saga CUSTOMS_REJECTION_ROLLBACK. ` +
          `Review your financing exposure: the trade (status ${ctx.tradeStatus}) may no longer be settlement-ready until the declaration is remedied and re-cleared.`,
        ctaLabel: "Review financing exposure",
      });
      created.push({ tenantGtid: gtid, ...res });
    }
    return {
      changed: created.some((c) => c.created),
      summary:
        financiers.length === 0
          ? "no financier linkage found on this trade (no financing requests/bids, no opted-in financier preferences) — 0 notifications"
          : `notified ${created.filter((c) => c.created).length}/${financiers.length} financier tenant(s) via InboxItem`,
      details: {
        financiers,
        notifications: created,
      },
    };
  },
};

// ============ Saga 2: SETTLEMENT_REVERSAL ============

const REOPEN_SETTLEMENT_MILESTONE: SagaStepDef = {
  key: "REOPEN_SETTLEMENT_MILESTONE",
  action: "COMPENSATE",
  label: "Re-open the settlement milestone state",
  description:
    "Reopen the settlement stage: every CONFIRMED settlement-blocking milestone (blocksSettlement / type FULL or DELIVERY) returns to PENDING with its confirmation cleared; if the trade tracks milestones sparsely, a settlement-gate Milestone row (type FULL, PENDING, blocksSettlement) is created so the reopen is durable; a SETTLED trade status/phase is reopened to IN_EXECUTION/phase-5. Real db updates with before/after recorded.",
  async execute(ctx): Promise<StepOutcome> {
    const details: Record<string, unknown> = {};
    let changed = false;

    // ── 2a. Revert confirmed settlement-blocking milestones ──
    const milestones = await db.milestone.findMany({
      where: { ustn: ctx.ustn },
      select: { id: true, type: true, status: true, blocksSettlement: true, confirmedAt: true },
      orderBy: { sequence: "asc" },
    });
    const blocking = milestones.filter(
      (m) =>
        m.status !== "PENDING" &&
        m.status !== "FAILED" &&
        (m.blocksSettlement || m.type === "FULL" || m.type === "DELIVERY"),
    );
    const milestoneBefore = blocking.map((m) => ({ id: m.id, type: m.type, status: m.status }));
    if (blocking.length > 0) {
      const res = await db.milestone.updateMany({
        where: { id: { in: blocking.map((m) => m.id) } },
        data: { status: "PENDING", confirmedAt: null, confirmedByGtid: null, actorGtid: null },
      });
      changed = changed || res.count > 0;
    }

    // ── 2b. Sparse-milestone trades: create the re-opened gate row ──
    let createdGate: { id: string } | null = null;
    if (milestones.length === 0) {
      createdGate = await db.milestone.create({
        data: {
          ustn: ctx.ustn,
          shipmentId: null,
          type: "FULL",
          status: "PENDING",
          blocksSettlement: true,
          blocksDelivery: false,
          label: `Settlement re-opened by saga SETTLEMENT_REVERSAL (trigger: failed/expired settlement stage)`,
          sequence: 999,
        },
        select: { id: true },
      });
      changed = true;
    }
    details.milestones = {
      totalRows: milestones.length,
      reverted: milestoneBefore.map((m) => ({ ...m, toStatus: "PENDING" })),
      createdSettlementGate: createdGate
        ? { id: createdGate.id, type: "FULL", status: "PENDING", blocksSettlement: true }
        : null,
      note:
        blocking.length > 0
          ? `${blocking.length} settlement-blocking milestone(s) reverted to PENDING`
          : createdGate
            ? "trade tracked no milestone rows — a PENDING settlement-gate milestone (type FULL, blocksSettlement) was created to hold the re-opened state"
            : "no settlement-blocking milestone rows needed reverting",
    };

    // ── 2c. Reopen the trade's settled status ──
    const tradeStatusBefore = ctx.tradeStatus;
    let tradeStatusAfter = tradeStatusBefore;
    let phaseAfter = ctx.tradePhase;
    if (tradeStatusBefore === "SETTLED") {
      tradeStatusAfter = "IN_EXECUTION";
      phaseAfter = ctx.tradePhase >= 6 ? 5 : ctx.tradePhase;
      await db.trade.update({
        where: { id: ctx.tradeId },
        data: { status: tradeStatusAfter, phase: phaseAfter },
        select: { id: true },
      });
      changed = true;
    }
    details.trade = {
      statusBefore: tradeStatusBefore,
      statusAfter: tradeStatusAfter,
      phaseBefore: ctx.tradePhase,
      phaseAfter,
      note:
        tradeStatusBefore === "SETTLED"
          ? "trade re-opened from SETTLED to IN_EXECUTION (settlement stage re-entered)"
          : `trade status ${tradeStatusBefore} left unchanged (only a SETTLED trade is re-opened by this compensation)`,
    };

    // ── 2d. Settled settlement instructions (observability only) ──
    // The settlement instruction status vocabulary is owned by the
    // settlement-orchestration engine; the reversal records what exists so
    // the notifier/spine event can carry it, without writing a status the
    // engine never defined.
    const instructions = await db.settlementInstruction.findMany({
      where: { ustn: ctx.ustn },
      select: { instructionId: true, status: true, settledAt: true, amountUsd: true },
    });
    details.settlementInstructions = {
      count: instructions.length,
      rows: instructions.map((i) => ({
        instructionId: i.instructionId,
        status: i.status,
        settledAt: i.settledAt ? i.settledAt.toISOString() : null,
        amountUsd: i.amountUsd,
      })),
      note:
        instructions.length === 0
          ? "no settlement instructions linked to this USTN"
          : "instructions listed for observability (status transitions owned by the settlement engine)",
    };

    if (!changed) {
      return {
        changed: false,
        summary:
          "settlement state already re-open (no blocking milestones to revert, trade not SETTLED) — nothing to change",
        details,
      };
    }
    return {
      changed: true,
      summary: `settlement re-opened: ${blocking.length} milestone(s) reverted${
        createdGate ? " + settlement-gate milestone created" : ""
      }${tradeStatusBefore === "SETTLED" ? ", trade SETTLED→IN_EXECUTION" : ""}`,
      details,
    };
  },
};

const NOTIFY_TRADE_PARTIES: SagaStepDef = {
  key: "NOTIFY_TRADE_PARTIES",
  action: "COMPENSATE",
  label: "Notify buyer and seller",
  description:
    "Create InboxItem rows (category NEEDS_PAYMENT, priority 85) for the trade's buyer and seller tenants so both sides of the reversed settlement are told the stage re-opened.",
  async execute(ctx): Promise<StepOutcome> {
    const parties = [
      { gtid: ctx.buyerGtid, role: "buyer" },
      { gtid: ctx.sellerGtid, role: "seller" },
    ];
    const created: Array<{ tenantGtid: string; role: string; inboxItemId: string | null; created: boolean }> = [];
    for (const p of parties) {
      const res = await notifyTenant({
        tenantGtid: p.gtid,
        tradeId: ctx.tradeId,
        category: INBOX_CATEGORY.NEEDS_PAYMENT,
        priority: 85,
        title: `Settlement reversed — payment stage re-opened (${ctx.ustn})`,
        description:
          `The settlement stage on trade ${ctx.ustn} failed or expired and was automatically reversed by saga SETTLEMENT_REVERSAL. ` +
          `The settlement milestone state is re-opened (trade status: ${ctx.tradeStatus}); the payment leg must be re-initiated before closure.`,
        ctaLabel: "Re-initiate settlement",
      });
      created.push({ tenantGtid: p.gtid, role: p.role, ...res });
    }
    return {
      changed: created.some((c) => c.created),
      summary: `notified buyer and seller (${created.filter((c) => c.created).length}/2 InboxItem rows created; deduped ${created.filter((c) => !c.created).length})`,
      details: { notifications: created },
    };
  },
};

// ============ Saga 3: COLD_CHAIN_BREACH ============

const RECORD_COLD_CHAIN_BREACH: SagaStepDef = {
  key: "RECORD_BREACH",
  action: "COMPENSATE",
  label: "Record the cold-chain breach alert",
  description:
    "Persist the temperature excursion as a ColdChainAlert row (alert type / severity / temperature / threshold from the trigger context, shipment + container resolved from the trade's latest shipment). Idempotent: an identical unresolved alert is reused, never duplicated.",
  async execute(ctx): Promise<StepOutcome> {
    const alertType = str(ctx.context.alertType, "TEMPERATURE_EXCURSION")!;
    const severity = (str(ctx.context.severity, "HIGH")!).toUpperCase();
    const temperature = num(ctx.context.temperature);
    const threshold = num(ctx.context.threshold);
    const duration = num(ctx.context.duration);

    // Resolve the shipment the breach belongs to (context override, else the
    // trade's highest-sequence shipment).
    let shipmentId: string | null = str(ctx.context.shipmentId);
    let containerNo: string | null = str(ctx.context.containerNo);
    if (!shipmentId || !containerNo) {
      const shipment = await db.shipment.findFirst({
        where: { tradeId: ctx.tradeId },
        orderBy: { sequence: "desc" },
        select: { id: true, containerNo: true },
      });
      if (shipment) {
        if (!shipmentId) shipmentId = shipment.id;
        if (!containerNo) containerNo = shipment.containerNo;
      }
    }

    // Idempotency: identical unresolved alert already on file?
    const existing = await db.coldChainAlert.findFirst({
      where: {
        ustn: ctx.ustn,
        alertType,
        resolvedAt: null,
        ...(temperature !== null ? { temperature } : {}),
        ...(threshold !== null ? { threshold } : {}),
      },
      select: { id: true, createdAt: true },
    });
    if (existing) {
      return {
        changed: false,
        summary: `cold-chain alert ${existing.id} already on file for this breach — reused (idempotent)`,
        details: {
          alertId: existing.id,
          alertType,
          severity,
          temperature,
          threshold,
          shipmentId,
          containerNo,
        },
      };
    }

    const alert = await db.coldChainAlert.create({
      data: {
        ustn: ctx.ustn,
        shipmentId,
        containerNo,
        alertType,
        severity,
        ...(temperature !== null ? { temperature } : {}),
        ...(threshold !== null ? { threshold } : {}),
        ...(duration !== null ? { duration } : {}),
      },
      select: { id: true },
    });
    return {
      changed: true,
      summary: `cold-chain alert ${alert.id} recorded (${alertType}, ${severity}${temperature !== null ? `, ${temperature}C vs threshold ${threshold ?? "n/a"}C` : ""})`,
      details: {
        alertId: alert.id,
        alertType,
        severity,
        temperature,
        threshold,
        duration,
        shipmentId,
        containerNo,
        tradeColdChainFlag: ctx.context.tradeColdChainFlag ?? undefined,
      },
    };
  },
};

const REQUEST_QC_REINSPECTION: SagaStepDef = {
  key: "REQUEST_QC_REINSPECTION",
  action: "COMPENSATE",
  label: "Request the QC re-inspection",
  description:
    "Create a ReInspectionRequest against the trade's most recent QcInspection (deterministic requestId REINSP-SAGA-{ustn}-{inspectionId} makes replays idempotent) and raise a SHIPMENT_ALERT InboxItem for the QC provider tenant. Fails loudly (step FAILED) when the trade has no inspection to re-inspect.",
  async execute(ctx): Promise<StepOutcome> {
    const inspection = await db.qcInspection.findFirst({
      where: { tradeId: ctx.tradeId },
      orderBy: { createdAt: "desc" },
      select: { id: true, qcGtid: true, inspectionType: true, status: true, result: true },
    });
    if (!inspection) {
      throw new Error(
        `cannot request QC re-inspection on ${ctx.ustn}: the trade has no QcInspection row to re-inspect`,
      );
    }

    const requestId = `REINSP-SAGA-${ctx.ustn}-${inspection.id}`;
    const existing = await db.reInspectionRequest.findUnique({
      where: { requestId },
      select: { id: true, requestId: true, status: true },
    });

    const reason =
      str(ctx.context.reason) ??
      `Cold-chain breach on ${ctx.ustn}: recorded temperature excursion requires a QC re-inspection before release.`;

    // Prisma `requestId String?` (optional unique external id) — the row type
    // mirrors the schema rather than asserting a non-null column.
    let requestRow: { id: string; requestId: string | null; status: string };
    if (existing) {
      requestRow = existing;
    } else {
      requestRow = await db.reInspectionRequest.create({
        data: {
          requestId,
          originalInspectionId: inspection.id,
          ustn: ctx.ustn,
          requestedByGtid: str(ctx.context.requestedByGtid, ctx.buyerGtid)!,
          reason,
          sameProvider: false,
          evidenceNote: JSON.stringify({
            saga: "COLD_CHAIN_BREACH",
            source: "saga compensation",
            temperature: num(ctx.context.temperature),
            threshold: num(ctx.context.threshold),
            severity: str(ctx.context.severity, "HIGH"),
            recordedAt: new Date().toISOString(),
          }),
          status: "REQUESTED",
        },
        select: { id: true, requestId: true, status: true },
      });
    }

    const inbox = await notifyTenant({
      tenantGtid: inspection.qcGtid,
      tradeId: ctx.tradeId,
      category: INBOX_CATEGORY.SHIPMENT_ALERT,
      priority: 90,
      title: `Cold-chain breach — QC re-inspection required (${ctx.ustn})`,
      description:
        `A cold-chain temperature excursion was recorded on trade ${ctx.ustn}. Saga COLD_CHAIN_BREACH opened re-inspection request ${requestId} against inspection ${inspection.id}. ` +
        `The cargo must be re-inspected before release; original inspection result: ${inspection.result ?? "n/a"}.`,
      ctaLabel: "Schedule re-inspection",
    });

    return {
      changed: !existing || inbox.created,
      summary: existing
        ? `re-inspection request ${requestId} already on file — reused (idempotent); QC provider notified: ${inbox.created}`
        : `re-inspection request ${requestId} created against inspection ${inspection.id}; QC provider ${inspection.qcGtid} notified: ${inbox.created}`,
      details: {
        reInspectionRequestId: requestRow.id,
        requestId,
        status: requestRow.status,
        originalInspection: {
          id: inspection.id,
          qcGtid: inspection.qcGtid,
          inspectionType: inspection.inspectionType,
          status: inspection.status,
          result: inspection.result,
        },
        reason,
        qcProviderNotification: inbox,
        deduped: existing !== null,
      },
    };
  },
};

// ============ Registry ============

export const SAGA_REGISTRY: Record<string, SagaDefinition> = {
  CUSTOMS_REJECTION_ROLLBACK: {
    name: "CUSTOMS_REJECTION_ROLLBACK",
    label: "Customs Rejection Rollback",
    description:
      "Compensates a customs declaration rejection: the freight-ready state that was advanced assuming clearance is rolled back (milestones re-pended, shipments one freight stage back), the financing bank/PFI tenants of the trade are notified of their exposure, and the compensation is sealed on the canonical event spine.",
    trigger: {
      eventTypes: ["CUSTOMS_HOLD", "GOODS_REJECTED", "EXTERNAL_EVENT_RECEIVED"],
      description:
        "A customs declaration rejected / held event for the trade (e.g. a CUSTOMS_HOLD spine event or the customs gateway asserting rejection).",
    },
    steps: [CUSTOMS_ROLLBACK_MILESTONE, NOTIFY_FINANCIER, makeAppendSpineStep("CUSTOMS_REJECTION_ROLLBACK")],
  },

  SETTLEMENT_REVERSAL: {
    name: "SETTLEMENT_REVERSAL",
    label: "Settlement Reversal",
    description:
      "Compensates a failed or expired settlement stage: the settlement milestone state is re-opened (blocking milestones re-pended, sparse trades get a PENDING settlement gate, a SETTLED trade re-enters IN_EXECUTION), the buyer and seller are both notified, and the reversal is sealed on the canonical event spine.",
    trigger: {
      eventTypes: ["PAYMENT_REJECTED", "PAYMENT_RETURNED", "PAYMENT_REVERSED", "EXCEPTION_RAISED"],
      description:
        "A settlement stage failure or expiry (e.g. PAYMENT_REJECTED / PAYMENT_RETURNED spine event, or an SLA expiry on the settlement instruction).",
    },
    steps: [REOPEN_SETTLEMENT_MILESTONE, NOTIFY_TRADE_PARTIES, makeAppendSpineStep("SETTLEMENT_REVERSAL")],
  },

  COLD_CHAIN_BREACH: {
    name: "COLD_CHAIN_BREACH",
    label: "Cold-Chain Breach",
    description:
      "Compensates a cold-chain temperature excursion finding: the breach is recorded as a ColdChainAlert, a QC re-inspection request is opened against the trade's latest inspection, the QC provider is notified, and the compensation is sealed on the canonical event spine.",
    trigger: {
      eventTypes: ["EXTERNAL_EVENT_RECEIVED", "EXCEPTION_RAISED"],
      description:
        "A cold-chain temperature excursion finding supplied with the trigger context (temperature, threshold, severity, containerNo) — e.g. a reefer telemetry excursion.",
    },
    steps: [RECORD_COLD_CHAIN_BREACH, REQUEST_QC_REINSPECTION, makeAppendSpineStep("COLD_CHAIN_BREACH")],
  },
};

/** Registry metadata (safe to serialize — no executors). */
export interface SagaRegistryView {
  name: string;
  label: string;
  description: string;
  trigger: { eventTypes: string[]; description: string };
  steps: Array<{ key: string; action: SagaStepAction; label: string; description: string }>;
}

export function sagaRegistryView(): SagaRegistryView[] {
  return Object.values(SAGA_REGISTRY).map((s) => ({
    name: s.name,
    label: s.label,
    description: s.description,
    trigger: s.trigger,
    steps: s.steps.map((st) => ({
      key: st.key,
      action: st.action,
      label: st.label,
      description: st.description,
    })),
  }));
}

// ============ Run lock (serialized per ustn+sagaName) ============

const runChains = new Map<string, Promise<unknown>>();

function withRunLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = runChains.get(key) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  const tail = next.catch(() => {});
  runChains.set(key, tail);
  tail.finally(() => {
    if (runChains.get(key) === tail) runChains.delete(key);
  });
  return next;
}

// ============ Journal ============

async function journalStep(opts: {
  existingId: string | null;
  ustn: string;
  sagaName: string;
  stepKey: string;
  action: SagaStepAction;
  triggerEventId: string | null;
  state: SagaStepState;
  payload: Record<string, unknown>;
}): Promise<string> {
  const data = {
    ustn: opts.ustn,
    sagaName: opts.sagaName,
    stepKey: opts.stepKey,
    action: opts.action,
    triggerEventId: opts.triggerEventId,
    state: opts.state,
    payloadJson: JSON.stringify(opts.payload),
    ...(opts.state === "EXECUTED" ? { executedAt: new Date() } : {}),
  };
  if (opts.existingId) {
    await db.sagaStep.update({ where: { id: opts.existingId }, data, select: { id: true } });
    return opts.existingId;
  }
  const row = await db.sagaStep.create({ data, select: { id: true } });
  return row.id;
}

// ============ Runner ============

export async function runSaga(input: RunSagaInput): Promise<SagaRunResult> {
  const ustn = String(input.ustn || "").trim();
  const sagaName = String(input.sagaName || "").trim();
  if (!ustn) throw new Error("ustn required to run a saga");
  if (!sagaName) throw new Error("sagaName required to run a saga");

  const saga = SAGA_REGISTRY[sagaName];
  if (!saga) {
    throw new Error(
      `Saga ${sagaName} not found — registered sagas: ${Object.keys(SAGA_REGISTRY).join(", ")}`,
    );
  }

  const trade = await db.trade.findUnique({
    where: { ustn },
    select: {
      id: true,
      ustn: true,
      buyerGtid: true,
      sellerGtid: true,
      status: true,
      phase: true,
    },
  });
  if (!trade) throw new Error(`Trade ${ustn} not found`);

  // Merge context sources: contextJson (string) then context (object).
  let context: Record<string, unknown> = {};
  if (input.contextJson) {
    const parsed = parseJsonSafe(input.contextJson);
    if (parsed === null) {
      throw new Error(`invalid contextJson for saga run: malformed JSON object expected`);
    }
    context = { ...context, ...parsed };
  }
  if (input.context && typeof input.context === "object") {
    context = { ...context, ...input.context };
  }

  const triggerEventId =
    typeof input.triggerEventId === "string" && input.triggerEventId.trim() !== ""
      ? input.triggerEventId.trim()
      : null;
  const actorGtid =
    typeof input.actorGtid === "string" && input.actorGtid.trim() !== ""
      ? input.actorGtid.trim()
      : null;

  const ctx: SagaContext = {
    ustn: trade.ustn,
    tradeId: trade.id,
    buyerGtid: trade.buyerGtid,
    sellerGtid: trade.sellerGtid,
    tradeStatus: trade.status,
    tradePhase: trade.phase,
    actorGtid,
    triggerEventId,
    context,
  };

  const startedAt = new Date();

  return withRunLock(`${ustn}:${sagaName}`, async () => {
    // Idempotency ledger: one row per (ustn, sagaName, stepKey).
    const existingRows = await db.sagaStep.findMany({
      where: { ustn, sagaName },
      orderBy: { createdAt: "asc" },
    });
    const byKey = new Map(existingRows.map((r) => [r.stepKey, r]));

    const steps: SagaStepResult[] = [];
    let executed = 0;
    let skipped = 0;
    let failed = 0;
    let failure: { stepKey: string; error: string } | null = null;

    for (const step of saga.steps) {
      const row = byKey.get(step.key);

      // Already executed in a prior run → idempotent skip (row untouched).
      if (row && row.state === "EXECUTED") {
        skipped += 1;
        steps.push({
          stepKey: step.key,
          action: step.action,
          label: step.label,
          state: "SKIPPED",
          changed: false,
          summary: "already executed in a prior run — idempotent skip, journal row untouched",
          payload: parseJsonSafe(row.payloadJson),
        });
        continue;
      }

      // Attempt execution (row missing, PENDING, FAILED or SKIPPED).
      try {
        const outcome = await step.execute(ctx);
        const payload: Record<string, unknown> = {
          stepKey: step.key,
          summary: outcome.summary,
          changed: outcome.changed,
          ...(outcome.details ?? {}),
        };
        await journalStep({
          existingId: row?.id ?? null,
          ustn,
          sagaName,
          stepKey: step.key,
          action: step.action,
          triggerEventId,
          state: "EXECUTED",
          payload,
        });
        executed += 1;
        steps.push({
          stepKey: step.key,
          action: step.action,
          label: step.label,
          state: "EXECUTED",
          changed: outcome.changed,
          summary: outcome.summary,
          payload,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        const payload: Record<string, unknown> = {
          stepKey: step.key,
          error: message,
          errorType: err instanceof Error ? err.constructor.name : typeof err,
          failedAt: new Date().toISOString(),
        };
        logger.error("[saga] step failed — journaled FAILED, run halts fail-fast", {
          ustn,
          sagaName,
          stepKey: step.key,
          error: message,
        });
        try {
          await journalStep({
            existingId: row?.id ?? null,
            ustn,
            sagaName,
            stepKey: step.key,
            action: step.action,
            triggerEventId,
            state: "FAILED",
            payload,
          });
        } catch (journalErr) {
          logger.error("[saga] FAILED step could not be journaled", {
            ustn,
            sagaName,
            stepKey: step.key,
            error: journalErr instanceof Error ? (journalErr as Error).message : String(journalErr),
          });
        }
        failed += 1;
        failure = { stepKey: step.key, error: message };
        steps.push({
          stepKey: step.key,
          action: step.action,
          label: step.label,
          state: "FAILED",
          changed: false,
          summary: "step threw — journaled FAILED with the error in payloadJson",
          payload,
          error: message,
        });
        break; // fail-fast: later steps are NOT attempted
      }
    }

    // Remaining steps after a failure stay un-attempted (reported PENDING).
    if (failure) {
      for (const step of saga.steps.slice(steps.length)) {
        steps.push({
          stepKey: step.key,
          action: step.action,
          label: step.label,
          state: "PENDING",
          changed: false,
          summary: "not attempted — an earlier step failed (fail-fast); re-run the saga to retry from the failed step",
          payload: null,
        });
      }
    }

    const outcome: SagaRunOutcome = failure
      ? "FAILED"
      : executed === 0 && skipped > 0
        ? "ALREADY_COMPLETE"
        : skipped > 0 && executed > 0
        ? "PARTIAL"
        : "COMPLETED";

    const finishedAt = new Date();
    logger.info("[saga] run finished", {
      ustn,
      sagaName,
      outcome,
      executed,
      skipped,
      failed,
    });

    return {
      ustn,
      sagaName,
      outcome,
      triggerEventId,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      steps,
    };
  });
}

// ============ Aggregate views ============

export interface SagaStats {
  sagasRegistered: number;
  sagaNames: string[];
  stepRows: number;
  tradesTouched: number;
  stepsExecuted: number;
  stepsFailed: number;
  spineCompensationEvents: number;
  lastStepAt: string | null;
  perSaga: Array<{
    sagaName: string;
    trades: number;
    steps: number;
    executed: number;
    failed: number;
    pending: number;
  }>;
}

/** Ledger statistics across all sagas (SagaStep rows + spine events). */
export async function sagaStats(): Promise<SagaStats> {
  const rows = await db.sagaStep.findMany({
    select: { ustn: true, sagaName: true, state: true, createdAt: true, executedAt: true },
  });

  const perSagaMap = new Map<
    string,
    { sagaName: string; trades: Set<string>; steps: number; executed: number; failed: number; pending: number }
  >();
  const trades = new Set<string>();
  let stepsExecuted = 0;
  let stepsFailed = 0;
  let lastStepAt: Date | null = null;

  for (const r of rows) {
    trades.add(r.ustn);
    let agg = perSagaMap.get(r.sagaName);
    if (!agg) {
      agg = { sagaName: r.sagaName, trades: new Set<string>(), steps: 0, executed: 0, failed: 0, pending: 0 };
      perSagaMap.set(r.sagaName, agg);
    }
    agg.trades.add(r.ustn);
    agg.steps += 1;
    if (r.state === "EXECUTED") {
      agg.executed += 1;
      stepsExecuted += 1;
    } else if (r.state === "FAILED") {
      agg.failed += 1;
      stepsFailed += 1;
    } else {
      agg.pending += 1;
    }
    const at = r.executedAt ?? r.createdAt;
    if (at && (!lastStepAt || at > lastStepAt)) lastStepAt = at;
  }

  const spineCompensationEvents = await db.canonicalEvent.count({
    where: { eventType: "SAGA_COMPENSATION_EXECUTED" },
  });

  return {
    sagasRegistered: Object.keys(SAGA_REGISTRY).length,
    sagaNames: Object.keys(SAGA_REGISTRY),
    stepRows: rows.length,
    tradesTouched: trades.size,
    stepsExecuted,
    stepsFailed,
    spineCompensationEvents,
    lastStepAt: lastStepAt ? new Date(lastStepAt).toISOString() : null,
    perSaga: [...perSagaMap.values()].map((a) => ({
      sagaName: a.sagaName,
      trades: a.trades.size,
      steps: a.steps,
      executed: a.executed,
      failed: a.failed,
      pending: a.pending,
    })),
  };
}

export interface SagaRunView {
  ustn: string;
  sagaName: string;
  steps: Array<{
    stepKey: string;
    action: string;
    state: string;
    payload: Record<string, unknown> | null;
    executedAt: string | null;
    createdAt: string;
  }>;
  firstStepAt: string;
  lastStepAt: string;
  executed: number;
  failed: number;
  pending: number;
}

/** Most recent saga runs (SagaStep rows grouped by ustn+sagaName). */
export async function recentSagas(limit = 10): Promise<SagaRunView[]> {
  const capped = Math.max(1, Math.min(50, limit));
  // One saga has at most a handful of steps; fetch a window and group.
  const rows = await db.sagaStep.findMany({
    orderBy: { createdAt: "desc" },
    take: Math.min(500, capped * 8),
  });

  const grouped = new Map<string, SagaRunView>();
  for (const r of rows) {
    const key = `${r.ustn}::${r.sagaName}`;
    let view = grouped.get(key);
    if (!view) {
      view = {
        ustn: r.ustn,
        sagaName: r.sagaName,
        steps: [],
        firstStepAt: new Date(r.createdAt).toISOString(),
        lastStepAt: new Date(r.createdAt).toISOString(),
        executed: 0,
        failed: 0,
        pending: 0,
      };
      grouped.set(key, view);
    }
    view.steps.push({
      stepKey: r.stepKey,
      action: r.action,
      state: r.state,
      payload: parseJsonSafe(r.payloadJson),
      executedAt: r.executedAt ? new Date(r.executedAt).toISOString() : null,
      createdAt: new Date(r.createdAt).toISOString(),
    });
    if (new Date(r.createdAt) < new Date(view.firstStepAt)) view.firstStepAt = new Date(r.createdAt).toISOString();
    if (new Date(r.createdAt) > new Date(view.lastStepAt)) view.lastStepAt = new Date(r.createdAt).toISOString();
    if (r.state === "EXECUTED") view.executed += 1;
    else if (r.state === "FAILED") view.failed += 1;
    else view.pending += 1;
  }

  return [...grouped.values()]
    .sort((a, b) => (a.lastStepAt < b.lastStepAt ? 1 : -1))
    .slice(0, capped)
    .map((v) => ({ ...v, steps: v.steps.sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1)) }));
}

/** Saga journal for one trade (all sagas, all steps). */
export async function sagasForTrade(ustn: string): Promise<SagaRunView[]> {
  const rows = await db.sagaStep.findMany({
    where: { ustn },
    orderBy: { createdAt: "asc" },
  });
  const grouped = new Map<string, SagaRunView>();
  for (const r of rows) {
    const key = `${r.ustn}::${r.sagaName}`;
    let view = grouped.get(key);
    if (!view) {
      view = {
        ustn: r.ustn,
        sagaName: r.sagaName,
        steps: [],
        firstStepAt: new Date(r.createdAt).toISOString(),
        lastStepAt: new Date(r.createdAt).toISOString(),
        executed: 0,
        failed: 0,
        pending: 0,
      };
      grouped.set(key, view);
    }
    view.steps.push({
      stepKey: r.stepKey,
      action: r.action,
      state: r.state,
      payload: parseJsonSafe(r.payloadJson),
      executedAt: r.executedAt ? new Date(r.executedAt).toISOString() : null,
      createdAt: new Date(r.createdAt).toISOString(),
    });
    if (new Date(r.createdAt) > new Date(view.lastStepAt)) view.lastStepAt = new Date(r.createdAt).toISOString();
    if (r.state === "EXECUTED") view.executed += 1;
    else if (r.state === "FAILED") view.failed += 1;
    else view.pending += 1;
  }
  return [...grouped.values()];
}

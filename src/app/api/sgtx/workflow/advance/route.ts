import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { recordTradeEvent } from "@/lib/sgtx/trade-events";
import {
  computeWorkflowStatus,
  getStepById,
  portalTenantTypes,
  skipMarkerEventFor,
  WORKFLOW_CHAIN,
  type StepStatus,
  type WorkflowPortalId,
  type WorkflowStep,
} from "@/lib/sgtx/cross-portal-workflow";
import {
  evaluateAdvanceGates,
  strictModeEnabled,
  type GateTrade,
} from "@/lib/sgtx/workflow/advance-gates";
import { sendNotification } from "@/lib/sgtx/notifications";
import { resolveStationForAdvance, CHAIN_STEP_TO_STATION } from "@/lib/sgtx/workflow/station-bridge";
import { emitSuccessorHandoffs } from "@/lib/sgtx/stations/envelope";
import type { PortalCode } from "@/lib/sgtx/stations/registry";

export const dynamic = "force-dynamic";

// POST /api/sgtx/workflow/advance — Task 4-A hardened version
// =========================================================================
// The heart of the 11-step cross-portal workflow (G0→G7). A portal (or a
// supervised ADM/GOV operator) executes its step; the completion is written
// to the tamper-evident TradeEvent HASH CHAIN (recordTradeEvent — never a
// raw db.tradeEvent.create), the chain advances, and the portal responsible
// for the next step gets a Smart Inbox notification.
//
// REQUEST body:
//   { ustn: string, portalId: string, stepId: string,
//     note?: string, action?: "complete" | "skip" }        // default "complete"
//
// Authorization matrix (callerGtid comes from the verified x-tenant-gtid
// header set by src/proxy.ts):
//   • trader-buyer  steps → callerGtid === trade.buyerGtid (any tenant type),
//                       or a TRD tenant with traderMode BUY|DUAL
//   • trader-seller steps → callerGtid === trade.sellerGtid (any tenant type),
//                       or a TRD tenant with traderMode SELL|DUAL
//   • lsp/ship/lab/qc/cbr/bank steps → tenant.type ∈ portalTenantTypes(portal)
//   • ADM / GOV tenants may execute ANY step (platform supervision — the
//     event is stamped metadata.supervised = true)
//
// Idempotency:
//   • complete → 409 "Step already completed" when the step's eventType is
//     already on the chain (fixes the DONE re-fire bug)
//   • skip     → 200 { alreadySkipped: true } when the skip marker exists
//
// Optional steps (G2B_FINANCING, G4_LAB, G4B_QC) accept action:"skip", which
// writes a hash-chained `${eventType}_SKIPPED` marker event; the chain then
// moves past the step (computeWorkflowStatus treats the marker as
// DONE-equivalent and reports the step as "SKIPPED").

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface AdvanceBody {
  ustn?: string;
  portalId?: string;
  stepId?: string;
  note?: string;
  action?: string;
  /** v21.3 §32: when true (or stepId starts with WS-), stepId is a station id. */
  stationMode?: boolean;
}

interface NextStepSummary {
  id: string;
  label: string;
  portal: WorkflowPortalId;
  action: string;
}

interface CompletedStepSummary {
  id: string;
  label: string;
  gate: string;
  eventType: string;
}

interface AdvanceSuccess {
  ok: true;
  completedStep: CompletedStepSummary;
  nextStep: NextStepSummary | null;
  workflowComplete: boolean;
  eventId: string | null;
  progress: string;
  warnings: string[];
  notified: boolean;
  skipped?: boolean;
  alreadySkipped?: boolean;
}

type StepStatusEntry = { step: WorkflowStep; status: StepStatus };

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------
export async function POST(req: NextRequest) {
  try {
    // ── 0. Authentication (header injected by the verified proxy) ────────
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    // ── 1. Body validation ────────────────────────────────────────────────
    const body = (await req.json()) as AdvanceBody;
    const { ustn, portalId, stepId, note } = body;
    const action = body.action === "skip" ? "skip" : "complete";
    if (body.action !== undefined && body.action !== "complete" && body.action !== "skip") {
      return NextResponse.json(
        { error: 'action must be "complete" or "skip"' },
        { status: 400 },
      );
    }
    if (!ustn || !portalId || !stepId) {
      return NextResponse.json({ error: "ustn, portalId, stepId required" }, { status: 400 });
    }

    // ── 1b. v21.3 §32 station mode ───────────────────────────────────────
    // A WS-x.y stepId advances a STATION (68-station registry). The legacy
    // chain remains the presentation index (§32.2): stations with a chain
    // counterpart reuse its authorization matrix + domain gates; stations
    // without one run under the parallel READY model and emit their §32.11
    // catalogue outcome event directly on the hash chain.
    const isStationMode = body.stationMode === true || stepId.startsWith("WS-");
    let stationResolution: ReturnType<typeof resolveStationForAdvance> = null;
    if (isStationMode) {
      stationResolution = resolveStationForAdvance(stepId);
      if (stationResolution && "error" in stationResolution) {
        return NextResponse.json({ error: stationResolution.error }, { status: 400 });
      }
      if (!stationResolution) {
        return NextResponse.json({ error: "Unknown station: " + stepId }, { status: 400 });
      }
    }

    const effectiveStepId = stationResolution && !("error" in stationResolution) && stationResolution.chainStep
      ? stationResolution.chainStep.id
      : stepId;
    const step = stationResolution && !("error" in stationResolution) && !stationResolution.chainStep
      ? ({
          // Synthesized step-like view for a station without a chain
          // counterpart: the station IS the authority for its event.
          id: stationResolution.station.id,
          gate: stationResolution.station.id,
          label: stationResolution.station.title,
          portal: stationResolution.ownerPortalId!,
          action:
            stationResolution.station.completionAuthority === "PHYSICAL" || stationResolution.station.completionAuthority === "AUTHORITY"
              ? "Submit evidence for this station (carrier/port/authority-verified)"
              : "Complete this station (governed declarative action)",
          eventType: stationResolution.outcomeEvent,
          optional: stationResolution.station.optional,
        } as WorkflowStep)
      : getStepById(effectiveStepId);
    if (!step) {
      return NextResponse.json({ error: "Unknown step: " + effectiveStepId }, { status: 400 });
    }
    if (step.portal !== portalId) {
      return NextResponse.json(
        { error: `Step ${stepId} belongs to ${step.portal}, not ${portalId}` },
        { status: 403 },
      );
    }

    // ── 2. Load tenant + trade ────────────────────────────────────────────
    const tenant = await db.tenant.findUnique({ where: { gtid: callerGtid } });
    if (!tenant) {
      return NextResponse.json(
        { error: `Authenticated tenant not found: ${callerGtid}` },
        { status: 401 },
      );
    }

    const trade = await db.trade.findUnique({ where: { ustn } });
    if (!trade) {
      return NextResponse.json({ error: `Trade not found: ${ustn}` }, { status: 404 });
    }

    // ── 3. Party / portal authorization ───────────────────────────────────
    const supervised = tenant.type === "ADM" || tenant.type === "GOV";
    const authorized = supervised || isAuthorizedForStep(step, tenant, callerGtid, trade);
    if (!authorized) {
      logger.warn("[workflow/advance] authorization denied", {
        callerGtid,
        tenantType: tenant.type,
        traderMode: tenant.traderMode,
        ustn,
        stepId,
        portal: step.portal,
      });
      return NextResponse.json(
        {
          error:
            `caller ${callerGtid} (type ${tenant.type}) may not execute step ` +
            `${step.id} belonging to portal ${step.portal}`,
        },
        { status: 403 },
      );
    }

    // ── 4. Current chain state + idempotency ──────────────────────────────
    const events = await db.tradeEvent.findMany({
      where: { ustn },
      select: { eventType: true },
    });
    const completed = [...new Set(events.map(e => e.eventType))];
    const skipMarker = skipMarkerEventFor(step);
    const status = computeWorkflowStatus(completed);
    const stepStatus: StepStatusEntry | undefined = status.find(s => s.step.id === stepId);

    if (action === "skip") {
      if (!step.optional) {
        return NextResponse.json(
          { error: `Step ${stepId} is mandatory and cannot be skipped` },
          { status: 400 },
        );
      }
      if (completed.includes(skipMarker)) {
        // Idempotent skip re-fire — return the current chain state.
        const skipEvent = await db.tradeEvent
          .findFirst({
            where: { ustn, eventType: skipMarker },
            orderBy: { createdAt: "desc" },
            select: { id: true },
          })
          .catch(() => null);
        return NextResponse.json(buildSuccessResponse({
          completedStep: {
            id: step.id,
            label: step.label,
            gate: step.gate,
            eventType: skipMarker,
          },
          status,
          eventId: skipEvent?.id ?? null,
          warnings: [],
          notified: false,
          skipped: true,
          alreadySkipped: true,
        }));
      }
      if (completed.includes(step.eventType)) {
        return NextResponse.json(
          {
            error: "Step already completed",
            completedStep: {
              id: step.id,
              label: step.label,
              gate: step.gate,
              eventType: step.eventType,
            },
          },
          { status: 409 },
        );
      }
    } else {
      if (completed.includes(step.eventType)) {
        // Re-fire on a DONE step — the old route allowed this and duplicated
        // events; now it is a hard idempotency 409.
        return NextResponse.json(
          {
            error: "Step already completed",
            completedStep: {
              id: step.id,
              label: step.label,
              gate: step.gate,
              eventType: step.eventType,
            },
          },
          { status: 409 },
        );
      }
      if (completed.includes(skipMarker)) {
        return NextResponse.json(
          { error: `Step ${stepId} was skipped and cannot be completed` },
          { status: 409 },
        );
      }
    }

    // ── 5. Turn check ──────────────────────────────────────────────────────
    // Legacy chain steps keep the single-ACTIVE rule for their own surface.
    // v21.3 stations WITHOUT a chain counterpart use the parallel READY model
    // (§32.1: several stations may be active at once) — no chain turn check.
    const stationWithoutChain = isStationMode && stationResolution && !("error" in stationResolution) && !stationResolution.chainStep;
    if (!stationWithoutChain) {
      if (!stepStatus || stepStatus.status !== "ACTIVE") {
        return NextResponse.json(
          {
            error:
              `Step ${stepId} is not active (status: ${stepStatus?.status || "unknown"}). ` +
              "Previous steps must be completed first.",
          },
          { status: 409 },
        );
      }
    } else if (stationResolution && !("error" in stationResolution)) {
      // Station idempotency: the §32.11 outcome event must not already exist.
      if (action === "complete" && completed.includes(stationResolution.outcomeEvent)) {
        return NextResponse.json(
          {
            error: `Station ${stepId} already completed (${stationResolution.outcomeEvent} is on the chain)`,
            completedStep: { id: step.id, label: step.label, gate: step.gate, eventType: stationResolution.outcomeEvent },
          },
          { status: 409 },
        );
      }
      if (action === "skip") {
        if (!stationResolution.station.optional) {
          return NextResponse.json(
            { error: `Station ${stepId} is mandatory and cannot be skipped` },
            { status: 400 },
          );
        }
        // §32.3: a skip requires an EVIDENCED reason (hash-chained marker).
        if (!note || note.trim().length < 10) {
          return NextResponse.json(
            { error: `Skipping station ${stepId} requires an documented reason (≥10 characters) recorded on the hash chain (§32.3).` },
            { status: 400 },
          );
        }
        const stationSkipMarker = `${stationResolution.station.id}_SKIPPED`;
        if (completed.includes(stationSkipMarker)) {
          return NextResponse.json(
            { ok: true, alreadySkipped: true, skipped: true, completedStep: { id: step.id, label: step.label, gate: step.gate, eventType: stationSkipMarker }, nextStep: null, workflowComplete: false, eventId: null, progress: "", warnings: [], notified: false },
          );
        }
      }
    }

    // ── 6. Domain gates (complete only — a skip never fabricates state) ───
    // Station mode without a chain counterpart has no legacy domain gate
    // here — its §32.7 pre-flight checks live in the station's domain flow.
    let gateWarnings: string[] = [];
    if (action === "complete" && !stationWithoutChain) {
      const gate = await evaluateAdvanceGates({
        ustn,
        stepId: effectiveStepId,
        trade: trade as GateTrade,
      });
      if (gate.errors.length > 0) {
        return NextResponse.json(
          {
            error: gate.errors[0],
            errors: gate.errors,
            warnings: gate.warnings,
            strictOnly: gate.strictOnly,
            // v21.3 MOD-27 fail-closed: present when the gate itself failed
            // (E2E-10 — incident raised, manual continuity required).
            gateFailure: gate.gateFailure ?? false,
            incidentId: gate.incidentId ?? null,
          },
          { status: 422 },
        );
      }
      if (gate.warnings.length > 0 && strictModeEnabled()) {
        // Hard block in strict mode.
        return NextResponse.json(
          {
            error: gate.warnings[0],
            errors: [],
            warnings: gate.warnings,
            strictMode: true,
          },
          { status: 422 },
        );
      }
      gateWarnings = gate.warnings;
    }

    // ── 7. Write the hash-chained event ──────────────────────────────────
    // Station mode: the §32.11 catalogue outcome event completes the station
    // (skip markers use the `${stationId}_SKIPPED` form with the evidenced
    // reason in metadata).
    const stationOutcome = stationResolution && !("error" in stationResolution) && action === "complete"
      ? stationResolution.outcomeEvent
      : null;
    const stationSkipMarkerEvent = stationResolution && !("error" in stationResolution) && action === "skip"
      ? `${stationResolution.station.id}_SKIPPED`
      : null;
    const eventType = stationSkipMarkerEvent ?? stationOutcome ?? (action === "skip" ? skipMarker : step.eventType);
    const description =
      action === "skip"
        ? `SKIPPED — ${step.label}`
        : `${step.label} — ${step.action} (completed by ${portalId}${stationWithoutChain ? ", station mode" : ""})`;
    const metadata: Record<string, unknown> =
      action === "skip"
        ? {
            skipped: true,
            reason: note || "optional step not applicable",
            stepId,
            portalId,
            gate: step.gate,
          }
        : {
            stepId,
            portalId,
            note,
            gate: step.gate,
            warnings: gateWarnings,
          };
    if (supervised) metadata.supervised = true;
    if (isStationMode && stationResolution && !("error" in stationResolution)) {
      metadata.stationId = stationResolution.station.id;
      metadata.stationPhase = stationResolution.station.phase;
      metadata.completionAuthority = stationResolution.station.completionAuthority;
      metadata.actionLabel =
        stationResolution.station.completionAuthority === "PHYSICAL" || stationResolution.station.completionAuthority === "AUTHORITY"
          ? "Submit evidence"
          : "Complete";
    }

    const event = await recordTradeEvent({
      ustn,
      eventType,
      description,
      metadata,
      actorGtid: callerGtid,
      source: "USER",
    });
    if (!event) {
      // recordTradeEvent never throws — null means the hash-chain append
      // failed. Never report success for an un-recorded advance.
      logger.error("[workflow/advance] hash-chain event write failed", {
        ustn,
        stepId,
        eventType,
      });
      return NextResponse.json(
        { error: "Failed to record the workflow event (hash-chain write failed)" },
        { status: 500 },
      );
    }

    // ── 8. New chain state (skip markers are DONE-equivalent here) ───────
    const newStatus = computeWorkflowStatus([...completed, eventType]);

    // ── 9. Notify the next portal's responsible party ─────────────────────
    const notified = await notifyNextPortal({
      trade,
      step,
      portalId,
      action,
      supervised,
    }).catch((e: unknown) => {
      logger.warn("[workflow/advance] next-portal notification failed (non-blocking)", {
        ustn,
        error: e instanceof Error ? e.message : String(e),
      });
      return false;
    });

    // ── 9b. §32.5 hand-off envelopes v2 to successor station owners ────────
    // Generated from the sealed event (never typed by a user): every direct
    // successor station's owner receives a Smart Inbox item carrying the
    // envelope fields (station id, deadline, evidence refs, idempotency key,
    // Governor decision id, Loom hash). Idempotent by envelope key.
    const completedStationId = (stationResolution && !("error" in stationResolution) && stationResolution.station.id)
      || CHAIN_STEP_TO_STATION[effectiveStepId]
      || null;
    if (completedStationId) {
      const portalTypeForCode: Record<string, string> = {
        LSP: "LSP", SHIP: "SHIP", LAB: "LAB", QC: "QC", CBR: "CBR",
        BANK: "BANK", PFI: "PFI", GOV: "GOV", ADM: "ADM", MP: "MKT",
      };
      // Governor decision id from the sealed event metadata, when present.
      let handoffGovernorDecisionId: string | null = null;
      try {
        const meta = (event as unknown as { metadata?: string } | null)?.metadata;
        handoffGovernorDecisionId = meta ? (JSON.parse(meta)?.governorDecisionId ?? null) : null;
      } catch { handoffGovernorDecisionId = null; }
      await emitSuccessorHandoffs({
        tradeId: ustn,
        tradeRowId: trade.id,
        completedStationId,
        fromPortal: "SYSTEM",
        governorDecisionId: handoffGovernorDecisionId,
        loomHash: event?.id ?? null,
        evidenceRefs: [`${eventType}:${event?.id ?? ""}`],
        resolveTenantForPortal: async (code: PortalCode) => {
          if (code === "BUY") return [trade.buyerGtid];
          if (code === "SEL") return [trade.sellerGtid];
          const tenantType = portalTypeForCode[code];
          if (!tenantType) return [];
          const tenants = await db.tenant.findMany({
            where: { type: tenantType, lifecycleState: "VERIFIED" },
            select: { gtid: true },
            take: 5,
          });
          return tenants.map((t) => t.gtid);
        },
      }).catch((e: unknown) => {
        logger.warn("[workflow/advance] §32.5 hand-off emission failed (non-blocking)", {
          ustn,
          station: completedStationId,
          error: e instanceof Error ? e.message : String(e),
        });
      });
    }

    // ── 10. Response ─────────────────────────────────────────────────────
    return NextResponse.json(buildSuccessResponse({
      completedStep: {
        id: step.id,
        label: step.label,
        gate: step.gate,
        eventType: event.eventType,
      },
      status: newStatus,
      eventId: event.id,
      warnings: gateWarnings,
      notified,
      skipped: action === "skip" ? true : undefined,
    }));
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[workflow/advance] error:", { error: message });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Portal/party authorization (excluding ADM/GOV supervision, handled by
 *  the caller): direct party match for trader portals, tenant-type binding
 *  map otherwise, with the TRD traderMode refinement. */
function isAuthorizedForStep(
  step: WorkflowStep,
  tenant: { type: string; traderMode: string },
  callerGtid: string,
  trade: { buyerGtid: string; sellerGtid: string },
): boolean {
  // Trader portals: the trade party itself may always execute its own
  // steps (regardless of tenant type).
  if (step.portal === "trader-buyer" && callerGtid === trade.buyerGtid) return true;
  if (step.portal === "trader-seller" && callerGtid === trade.sellerGtid) return true;

  // Tenant-type binding map (trader-buyer→TRD, lsp→LSP, bank→BANK|PFI, …).
  if (!portalTenantTypes(step.portal).includes(tenant.type)) return false;
  if (tenant.type === "TRD") {
    if (step.portal === "trader-buyer") {
      return tenant.traderMode === "BUY" || tenant.traderMode === "DUAL";
    }
    if (step.portal === "trader-seller") {
      return tenant.traderMode === "SELL" || tenant.traderMode === "DUAL";
    }
  }
  return true;
}

/** Who gets the "your step is ready" inbox item for the next step's portal:
 *  the trading party for trader portals; BOTH trading parties for provider
 *  portals (they know the assigned provider GTIDs contextually). */
function notificationRecipients(
  portal: WorkflowPortalId,
  trade: { buyerGtid: string; sellerGtid: string },
): string[] {
  if (portal === "trader-buyer") return [trade.buyerGtid];
  if (portal === "trader-seller") return [trade.sellerGtid];
  return [trade.buyerGtid, trade.sellerGtid];
}

interface NotifyNextPortalParams {
  trade: { ustn: string; buyerGtid: string; sellerGtid: string };
  step: WorkflowStep;
  portalId: string;
  action: "complete" | "skip";
  supervised: boolean;
}

/** Best-effort next-portal notification — never throws (failures are logged
 *  by the caller and reported as notified=false). */
async function notifyNextPortal(params: NotifyNextPortalParams): Promise<boolean> {
  const { trade, step, portalId, action, supervised } = params;

  // Re-read the events AFTER the completion/skip was persisted, so the
  // freshly-read set includes it and the next ACTIVE step is the new one.
  const events = await db.tradeEvent.findMany({
    where: { ustn: trade.ustn },
    select: { eventType: true },
  });
  const completedEvents = [...new Set(events.map(e => e.eventType))];
  const current = computeWorkflowStatus(completedEvents);
  const nextStep = current.find(s => s.status === "ACTIVE");
  if (!nextStep) return false; // workflow complete — nobody to notify

  const recipients = notificationRecipients(nextStep.step.portal, trade);
  const title = `Your step is ready: ${nextStep.step.label}`;
  const bodyText =
    `Step "${step.label}" was ${action === "skip" ? "skipped" : "completed"} by portal ` +
    `${portalId}${supervised ? " (supervised)" : ""}. The next step ` +
    `"${nextStep.step.label}" is now ready for the ${nextStep.step.portal} portal — ` +
    `${nextStep.step.action}. USTN: ${trade.ustn}`;

  const results = await Promise.all(
    recipients.map(tenantGtid =>
      sendNotification({
        tenantGtid,
        channel: "IN_APP",
        priority: "HIGH",
        title,
        body: bodyText,
        category: "WORKFLOW",
        ctaLabel: "Open Portal",
        ustn: trade.ustn,
      }),
    ),
  );
  return results.some(r => r.sent);
}

interface BuildSuccessParams {
  completedStep: CompletedStepSummary;
  status: StepStatusEntry[];
  eventId: string | null;
  warnings: string[];
  notified: boolean;
  skipped?: boolean;
  alreadySkipped?: boolean;
}

function buildSuccessResponse(params: BuildSuccessParams): AdvanceSuccess {
  const { completedStep, status, eventId, warnings, notified } = params;
  const nextStepEntry = status.find(s => s.status === "ACTIVE");
  const nextStep: NextStepSummary | null = nextStepEntry
    ? {
        id: nextStepEntry.step.id,
        label: nextStepEntry.step.label,
        portal: nextStepEntry.step.portal,
        action: nextStepEntry.step.action,
      }
    : null;
  // Progress counts DONE + SKIPPED as resolved (a skipped optional step is
  // resolved, not pending — otherwise a complete chain could read 10/11).
  const resolved = status.filter(s => s.status === "DONE" || s.status === "SKIPPED").length;
  const response: AdvanceSuccess = {
    ok: true,
    completedStep,
    nextStep,
    workflowComplete: !nextStep,
    eventId,
    progress: `${resolved}/${WORKFLOW_CHAIN.length}`,
    warnings,
    notified,
  };
  if (params.skipped) response.skipped = true;
  if (params.alreadySkipped) response.alreadySkipped = true;
  return response;
}

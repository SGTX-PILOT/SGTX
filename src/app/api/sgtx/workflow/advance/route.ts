import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { computeWorkflowStatus, isPortalTurn, WORKFLOW_CHAIN, getStepById } from "@/lib/sgtx/cross-portal-workflow";

export const dynamic = "force-dynamic";

// POST /api/sgtx/workflow/advance
// Body: { ustn, portalId, stepId, eventType?, note? }
// Portal completes its step → logs a TradeEvent → workflow advances to the next portal
export async function POST(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const body = await req.json();
    const { ustn, portalId, stepId, note } = body;
    if (!ustn || !portalId || !stepId) {
      return NextResponse.json({ error: "ustn, portalId, stepId required" }, { status: 400 });
    }

    const step = getStepById(stepId);
    if (!step) return NextResponse.json({ error: "Unknown step: " + stepId }, { status: 400 });
    if (step.portal !== portalId) {
      return NextResponse.json({ error: `Step ${stepId} belongs to ${step.portal}, not ${portalId}` }, { status: 403 });
    }

    // Verify it's this portal's turn
    const events = await db.tradeEvent.findMany({
      where: { ustn },
      select: { eventType: true },
    });
    const completed = [...new Set(events.map(e => e.eventType))];
    const status = computeWorkflowStatus(completed);
    const stepStatus = status.find(s => s.step.id === stepId);
    if (!stepStatus || (stepStatus.status !== "ACTIVE" && stepStatus.status !== "DONE")) {
      return NextResponse.json({
        error: `Step ${stepId} is not active (status: ${stepStatus?.status || "unknown"}). Previous steps must be completed first.`,
      }, { status: 409 });
    }

    // Log the TradeEvent (marks this step as DONE)
    const event = await db.tradeEvent.create({
      data: {
        ustn,
        eventType: step.eventType,
        eventDescription: `${step.label} — ${step.action} (completed by ${portalId})`,
        eventMetadata: JSON.stringify({ stepId, portalId, note, gate: step.gate }),
        actorGtid: callerGtid,
        source: "USER",
      },
    });

    // Compute the new state after this event
    const newCompleted = [...completed, step.eventType];
    const newStatus = computeWorkflowStatus(newCompleted);
    const nextStep = newStatus.find(s => s.status === "ACTIVE");

    return NextResponse.json({
      ok: true,
      completedStep: { id: step.id, label: step.label, gate: step.gate, eventType: step.eventType },
      nextStep: nextStep ? {
        id: nextStep.step.id,
        label: nextStep.step.label,
        portal: nextStep.step.portal,
        action: nextStep.step.action,
      } : null,
      workflowComplete: !nextStep,
      eventId: event.id,
      progress: `${newStatus.filter(s => s.status === "DONE").length}/${WORKFLOW_CHAIN.length}`,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

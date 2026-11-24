import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { computeWorkflowStatus, getActivePortal, getNextPortal, isPortalTurn, WORKFLOW_CHAIN } from "@/lib/sgtx/cross-portal-workflow";

export const dynamic = "force-dynamic";

// GET /api/sgtx/workflow/status?ustn=SGTX-...&portal=trader-buyer
// Returns the cross-portal workflow chain with each step's status + whose turn it is
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const ustn = req.nextUrl.searchParams.get("ustn");
    const portalId = req.nextUrl.searchParams.get("portal");
    if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

    // Fetch all TradeEvents for this trade
    const events = await db.tradeEvent.findMany({
      where: { ustn },
      select: { eventType: true, createdAt: true, actorGtid: true },
      orderBy: { createdAt: "asc" },
    });

    const completedEventTypes = [...new Set(events.map(e => e.eventType))];
    const stepStatus = computeWorkflowStatus(completedEventTypes);
    const activePortal = getActivePortal(completedEventTypes);
    const nextPortal = getNextPortal(completedEventTypes);
    const myTurn = portalId ? isPortalTurn(portalId, completedEventTypes) : false;

    // Find which steps are mine (this portal's responsibility)
    const mySteps = portalId
      ? stepStatus.filter(s => s.step.portal === portalId)
      : [];

    return NextResponse.json({
      ustn,
      activePortal,
      nextPortal,
      myTurn,
      totalSteps: WORKFLOW_CHAIN.length,
      completedSteps: stepStatus.filter(s => s.status === "DONE").length,
      steps: stepStatus.map(s => ({
        id: s.step.id,
        gate: s.step.gate,
        label: s.step.label,
        portal: s.step.portal,
        action: s.step.action,
        status: s.status,
        optional: s.step.optional || false,
      })),
      mySteps: mySteps.map(s => ({
        id: s.step.id,
        label: s.step.label,
        status: s.status,
        eventType: s.step.eventType,
      })),
      events: events.map(e => ({ eventType: e.eventType, actor: e.actorGtid, at: e.createdAt })),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureWorkflow, getWorkflowState, SimpleModeError } from "@/lib/sgtx/simple-mode/engine";
import { getSimpleCaller, checkRateLimit, SIMPLE_MODE_HEADERS } from "@/lib/sgtx/simple-mode/api-helpers";

export const dynamic = "force-dynamic";

// POST /api/sgtx/simple-mode/[ustn]/start
// Starts (or resumes) the Simple Mode workflow for a trade. Allowed for the
// trade's buyer or seller. Body (optional): { brokerGtid, logisticsGtid, truckingGtid }
// to assign execution parties at start time.

export async function POST(req: NextRequest, ctx: { params: Promise<{ ustn: string }> }) {
  try {
    const { ustn } = await ctx.params;
    const callerGtid = getSimpleCaller(req);
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: SIMPLE_MODE_HEADERS });
    }
    const rl = checkRateLimit(callerGtid);
    if (!rl.allowed) {
      return NextResponse.json({ error: "RATE_LIMIT_EXCEEDED", retry_after_seconds: rl.retryAfterSec }, { status: 429, headers: SIMPLE_MODE_HEADERS });
    }

    const trade = await db.trade.findUnique({ where: { ustn }, select: { id: true, buyerGtid: true, sellerGtid: true } });
    if (!trade) {
      return NextResponse.json({ error: "TRADE_NOT_FOUND", message: `Trade ${ustn} not found` }, { status: 404, headers: SIMPLE_MODE_HEADERS });
    }
    const isTradeParty = trade.buyerGtid === callerGtid || trade.sellerGtid === callerGtid;
    if (!isTradeParty) {
      return NextResponse.json(
        { error: "NOT_AUTHORIZED", message: "Only the buyer or the seller can start Simple Mode for this trade" },
        { status: 403, headers: SIMPLE_MODE_HEADERS },
      );
    }

    const body = await req.json().catch(() => ({}));
    const { workflow, created } = await ensureWorkflow(trade.id);

    // Optional initial party assignments.
    const assignments: string[] = [];
    for (const field of ["brokerGtid", "logisticsGtid", "truckingGtid"] as const) {
      const gtid = body?.[field];
      if (typeof gtid === "string" && gtid.trim()) {
        const t = await db.tenant.findUnique({ where: { gtid: gtid.trim() }, select: { gtid: true, type: true, legalName: true } });
        if (!t) {
          return NextResponse.json({ error: "TENANT_NOT_FOUND", message: `Tenant ${gtid} not found` }, { status: 400, headers: SIMPLE_MODE_HEADERS });
        }
        if (field === "brokerGtid" && t.type !== "CBR") {
          return NextResponse.json({ error: "BAD_PARTY_TYPE", message: `${t.legalName} is not a Customs Broker (CBR)` }, { status: 400, headers: SIMPLE_MODE_HEADERS });
        }
        if ((field === "logisticsGtid" || field === "truckingGtid") && t.type !== "LSP" && t.type !== "TRD") {
          return NextResponse.json({ error: "BAD_PARTY_TYPE", message: `${t.legalName} is not an LSP` }, { status: 400, headers: SIMPLE_MODE_HEADERS });
        }
        await db.simpleWorkflow.update({ where: { id: workflow.id }, data: { [field]: t.gtid } });
        assignments.push(`${field}=${t.legalName}`);
      }
    }

    const state = await getWorkflowState(ustn, callerGtid);
    return NextResponse.json(
      {
        ok: true,
        created,
        assignments,
        message: created
          ? `Simple Mode started for ${ustn} — 10-step manual workflow is now live.`
          : `Simple Mode already active for ${ustn} (step ${state.workflow.currentStepSeq}/10).`,
        state,
      },
      { headers: SIMPLE_MODE_HEADERS },
    );
  } catch (e: any) {
    if (e instanceof SimpleModeError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: e.status, headers: SIMPLE_MODE_HEADERS });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  proposeDispatchConsolidation,
  decideDispatchConsolidation,
  listConsolidationProposals,
} from "@/lib/sgtx/dispatch-consolidation";
import { getCaller } from "@/lib/sgtx/auth/caller";

export const dynamic = "force-dynamic";

// POST /api/sgtx/logistics/dispatch-consolidation — v6.3 "predictive dispatch
// consolidation": advisory proposals to consolidate compatible pending
// dispatches on one lane into one vehicle. PROPOSED only — a human accepts
// or dismisses; nothing auto-executes.
//
// Body actions:
//   { action: "PROPOSE", pending: [ { dispatchId, ustn?, origin,
//     destination, pickup:{lat,lng}, windowStart, windowEnd?, equipment?,
//     reefer?, dangerousGoods?, containerId? } ], minGroupSize? }
//   { action: "DECIDE", proposalId, decision: "ACCEPTED"|"DISMISSED",
//     reason? }   — DISMISSED requires reason ≥ 20 chars
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const caller = getCaller(req);
    const action = String(body.action || "").toUpperCase();

    if (action === "PROPOSE") {
      const result = await proposeDispatchConsolidation(
        Array.isArray(body.pending) ? body.pending : [],
        { createdByGtid: caller.tenantGtid || body.createdByGtid || undefined,
          minGroupSize: body.minGroupSize },
      );
      if (result && result.ok === false && result.error) {
        return NextResponse.json(result, { status: 422 });
      }
      return NextResponse.json(result, { status: 201 });
    }

    if (action === "DECIDE") {
      const decision = body.decision === "ACCEPTED" ? "ACCEPTED" : "DISMISSED";
      const result = await decideDispatchConsolidation(
        String(body.proposalId || ""),
        decision,
        caller.tenantGtid || body.actorGtid || undefined,
        body.reason,
      );
      if (result && result.ok === false && result.error) {
        return NextResponse.json(result, { status: 422 });
      }
      return NextResponse.json({ ok: true, proposal: result });
    }

    return NextResponse.json(
      { error: "action must be one of PROPOSE | DECIDE" },
      { status: 400 },
    );
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/logistics/dispatch-consolidation?laneKey=&status=&ustn=
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const proposals = await listConsolidationProposals({
      laneKey: sp.get("laneKey") || undefined,
      status: sp.get("status") || undefined,
      ustn: sp.get("ustn") || undefined,
    });
    return NextResponse.json({ ok: true, count: proposals.length, proposals });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

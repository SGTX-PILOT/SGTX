import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { db } from "@/lib/db";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { onCustomsCleared } from "@/lib/sgtx/state-vector/event-spine";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, approvedByGtid, notes } = _sjd1 as any;
    if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

    // P0 FIX: Governor enforcement — customs clearance is a protected state transition
    const govResult = await requireGovernor(req, {
      action: "clearance.approve",
      actorGtid: approvedByGtid,
      resourceUstn: ustn,
      payload: { ustn, approvedByGtid, notes },
    });
    if (govResult) return govResult;

    await db.customsDeclaration.updateMany({ where: { trade: { ustn } }, data: { status: "CLEARED", clearedAt: new Date() } });
    // ── EVENT-SPINE WIRING (P0 harmony fix) ──
    // Customs clearance complete → advance the regulatory state-vector domain
    // from PENDING → COMPLETED so the unified finalityClass/transactionHealth
    // view reflects cross-portal progress. Non-fatal — never breaks clearance.
    await onCustomsCleared(ustn, `Customs cleared by ${approvedByGtid || "GOV"}`);
    return NextResponse.json({ ok: true, ustn, status: "CLEARED", clearedAt: new Date().toISOString() });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

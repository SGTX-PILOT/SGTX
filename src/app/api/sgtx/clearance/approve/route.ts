import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";

export async function POST(req: NextRequest) {
  try {
    const { ustn, approvedByGtid, notes } = await req.json();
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
    return NextResponse.json({ ok: true, ustn, status: "CLEARED", clearedAt: new Date().toISOString() });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

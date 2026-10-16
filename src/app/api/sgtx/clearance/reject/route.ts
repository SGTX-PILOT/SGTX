import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";

export async function POST(req: NextRequest) {
  try {
    const { ustn, rejectedByGtid, reason } = await req.json();
    if (!ustn || !reason) return NextResponse.json({ error: "ustn and reason required" }, { status: 400 });

    // P0 FIX: Governor enforcement — customs rejection is a protected state transition
    const govResult = await requireGovernor(req, {
      action: "clearance.reject",
      actorGtid: rejectedByGtid,
      resourceUstn: ustn,
      payload: { ustn, rejectedByGtid, reason },
    });
    if (govResult) return govResult;

    await db.customsDeclaration.updateMany({ where: { trade: { ustn } }, data: { status: "REJECTED" } });
    return NextResponse.json({ ok: true, ustn, status: "REJECTED", reason });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

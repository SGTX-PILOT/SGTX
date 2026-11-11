import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { db } from "@/lib/db";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, heldByGtid, reason } = _sjd1 as any;
    if (!ustn || !reason) return NextResponse.json({ error: "ustn and reason required" }, { status: 400 });

    // P0 FIX: Governor enforcement — customs hold is a protected state transition
    const govResult = await requireGovernor(req, {
      action: "clearance.hold",
      actorGtid: heldByGtid,
      resourceUstn: ustn,
      payload: { ustn, heldByGtid, reason },
    });
    if (govResult) return govResult;

    await db.customsDeclaration.updateMany({ where: { trade: { ustn } }, data: { status: "HELD" } });
    let revoked = 0;
    try { const { autoRevokeOnEvent } = await import("@/lib/sgtx/release"); const r = await autoRevokeOnEvent(ustn, "CUSTOMS_HOLD"); if (r.ok) revoked = r.revokedAuthorisations; } catch {}
    return NextResponse.json({ ok: true, ustn, status: "HELD", reason, releaseAuthorisationsRevoked: revoked });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

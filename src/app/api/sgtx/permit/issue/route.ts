import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, permitType, issuedByGtid, validUntil } = _sjd1 as any;
    if (!ustn || !permitType) return NextResponse.json({ error: "ustn and permitType required" }, { status: 400 });
    const trade = await db.trade.findUnique({ where: { ustn } });
    if (!trade) return NextResponse.json({ error: "Trade not found" }, { status: 404 });
    const doc = await db.document.create({ data: { tradeId: trade.id, type: "PERMIT", title: `${permitType} Permit — ${ustn.slice(0, 20)}…`, status: "VERIFIED", uploadedBy: issuedByGtid || "system", hashSha256: `permit-${ustn}-${Date.now()}` } });
    return NextResponse.json({ ok: true, permitId: doc.id, permitType, validUntil: validUntil || null });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

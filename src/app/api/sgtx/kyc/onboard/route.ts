import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenantGtid } = _sjd1 as any;
    if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
    await db.tenant.update({ where: { gtid: tenantGtid }, data: { kybTier: 2 } });
    return NextResponse.json({ ok: true, kycRequestId: `kyc-${Date.now()}`, status: "PENDING_REVIEW" });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

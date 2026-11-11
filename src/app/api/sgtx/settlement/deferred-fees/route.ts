// 3B.7.4 — Deferred Government Fees (list + trigger)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { triggerDeferredFees } from "@/lib/sgtx/settlement";

export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  const ustn = req.nextUrl.searchParams.get("ustn");
  const status = req.nextUrl.searchParams.get("status");
  const where: any = {};
  if (tenantGtid) where.OR = [{ payerGtid: tenantGtid }, { payeeGtid: tenantGtid }];
  if (ustn) where.ustn = ustn;
  if (status) where.status = status;
  const fees = await db.deferredFee.findMany({ where, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ fees, total: fees.length });
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.settlement.deferred-fees", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, milestoneType } = body;
    if (!ustn || !milestoneType) return NextResponse.json({ error: "ustn and milestoneType required" }, { status: 400 });
    const result = await triggerDeferredFees(ustn, milestoneType);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("[settlement/deferred-fees]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

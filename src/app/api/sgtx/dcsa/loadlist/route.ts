// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// DCSA Load List & Bay Plan API
import { NextRequest, NextResponse } from "next/server";
import { createLoadListBayPlan } from "@/lib/sgtx/dcsa";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const vesselImo = searchParams.get("vesselImo");
    const where: any = {};
    if (vesselImo) where.vesselImo = vesselImo;
    const plans = await db.dcsaLoadListBayPlan.findMany({ where, orderBy: { planDate: "desc" }, take: 50 });
    return NextResponse.json({ ok: true, plans });
  } catch (err: any) {
    logger.error("[api/dcsa/loadlist] GET failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.dcsa.loadlist", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const plan = await createLoadListBayPlan(body);
    return NextResponse.json({ ok: true, plan });
  } catch (err: any) {
    logger.error("[api/dcsa/loadlist] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

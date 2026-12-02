// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// DCSA Gate Moves API
import { NextRequest, NextResponse } from "next/server";
import { recordGateMove } from "@/lib/sgtx/dcsa";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ustn = searchParams.get("ustn");
    const containerId = searchParams.get("containerId");
    const where: any = {};
    if (ustn) where.ustn = ustn;
    if (containerId) where.containerId = containerId;
    const moves = await db.dcsaGateMove.findMany({ where, orderBy: { moveDateTime: "desc" }, take: 50 });
    return NextResponse.json({ ok: true, moves });
  } catch (err: any) {
    logger.error("[api/dcsa/gate] GET failed", { error: err?.message });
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
    const govResult = await requireGovernor(req, { action: "sgtx.dcsa.gate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const move = await recordGateMove(body);
    return NextResponse.json({ ok: true, move });
  } catch (err: any) {
    logger.error("[api/dcsa/gate] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

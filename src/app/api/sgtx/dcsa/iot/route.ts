// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// DCSA IoT API — record and query container telemetry
import { NextRequest, NextResponse } from "next/server";
import { recordIoTReading, getIoTReadings } from "@/lib/sgtx/dcsa";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const filters: any = {};
    const ustn = searchParams.get("ustn");
    const containerId = searchParams.get("containerId");
    const source = searchParams.get("source");
    const limit = searchParams.get("limit");
    if (ustn) filters.ustn = ustn;
    if (containerId) filters.containerId = containerId;
    if (source) filters.source = source;
    if (limit) filters.limit = parseInt(limit);
    const readings = await getIoTReadings(filters);
    return NextResponse.json({ ok: true, readings });
  } catch (err: any) {
    logger.error("[api/dcsa/iot] GET failed", { error: err?.message });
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
    const govResult = await requireGovernor(req, { action: "sgtx.dcsa.iot", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const reading = await recordIoTReading(body);
    return NextResponse.json({ ok: true, reading });
  } catch (err: any) {
    logger.error("[api/dcsa/iot] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

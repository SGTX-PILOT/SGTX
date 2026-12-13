// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// DCSA Track & Trace API — record and query tracking events
import { NextRequest, NextResponse } from "next/server";
import { recordTrackingEvent, getTrackingEvents } from "@/lib/sgtx/dcsa";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const filters: any = {};
    const ustn = searchParams.get("ustn");
    const containerId = searchParams.get("containerId");
    const bookingId = searchParams.get("bookingId");
    const eventType = searchParams.get("eventType");
    const limit = searchParams.get("limit");
    if (ustn) filters.ustn = ustn;
    if (containerId) filters.containerId = containerId;
    if (bookingId) filters.bookingId = bookingId;
    if (eventType) filters.eventType = eventType;
    if (limit) filters.limit = parseInt(limit);
    const events = await getTrackingEvents(filters);
    return NextResponse.json({ ok: true, events });
  } catch (err: any) {
    logger.error("[api/dcsa/tracking] GET failed", { error: err?.message });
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
    const govResult = await requireGovernor(req, { action: "sgtx.dcsa.tracking", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const event = await recordTrackingEvent(body);
    return NextResponse.json({ ok: true, event });
  } catch (err: any) {
    logger.error("[api/dcsa/tracking] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

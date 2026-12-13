// POST /api/sgtx/compliance-calendar/complete — Mark an event as completed
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
//
// Body:
//   { eventId: string, completedAt?: string (ISO) }
//
// Idempotent — re-marking an already-completed event returns success without
// mutating the row.
//
// Response: { ok, eventId, status, completedAt }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { markEventCompleted } from "@/lib/sgtx/compliance-calendar";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.compliance-calendar.complete", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { eventId, completedAt } = body || {};

    if (!eventId) {
      return NextResponse.json(
        { error: "Missing required field: eventId" },
        { status: 400 },
      );
    }

    const completionDate = completedAt ? new Date(completedAt) : new Date();
    if (isNaN(completionDate.getTime())) {
      return NextResponse.json(
        { error: "Invalid completedAt — must be a valid ISO date string" },
        { status: 400 },
      );
    }

    const result = await markEventCompleted(eventId, completionDate);

    if (!result) {
      return NextResponse.json(
        { ok: false, error: `Event ${eventId} not found or persistence failed` },
        { status: 404 },
      );
    }

    return NextResponse.json({
      ok: true,
      eventId: result.id,
      status: result.status,
      completedAt: result.completedAt,
    });
  } catch (e: any) {
    logger.error("[compliance-calendar/complete] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

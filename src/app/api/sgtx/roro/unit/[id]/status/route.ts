// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/roro/unit/[id]/status — transition a unit's status per Art 74.
//
// Body: { newStatus: string }
//
// Returns:
//   { ok: true, unit: {...} }
//   { ok: false, error: string, allowedNext?: string[] }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { updateUnitStatus } from "@/lib/sgtx/roro";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Missing unit id" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "roro.unit.id.status", actorGtid: body.actorGtid, resourceUstn: body.ustn, payload: body }); if (govResult) return govResult;
    const newStatus = String(body?.newStatus || "").toUpperCase();
    if (!newStatus) {
      return NextResponse.json(
        { error: "newStatus is required" },
        { status: 400 },
      );
    }

    const result = await updateUnitStatus(id, newStatus);
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, allowedNext: result.allowedNext || [] },
        { status: 400 },
      );
    }
    return NextResponse.json({ ok: true, unit: result.unit });
  } catch (e: any) {
    logger.error("[api/sgtx/roro/unit/[id]/status POST] error", {
      error: e?.message || String(e),
    });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

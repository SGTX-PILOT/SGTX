// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/roro/unit/[id]/yard — assign / update a unit's yard position (Art 64).
//
// Body:
//   { zone, block, row, slot, deck?, position? }
//
// Returns:
//   { yard: {...} } | { error: string }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { assignYardPosition } from "@/lib/sgtx/roro";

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
    const govResult = await requireGovernor(req, { action: "roro.unit.id.yard", actorGtid: body.actorGtid, resourceUstn: body.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid body" }, { status: 400 });
    }
    const yard = await assignYardPosition(
      id,
      String(body.zone || ""),
      String(body.block || ""),
      String(body.row || ""),
      String(body.slot || ""),
      body.deck ? String(body.deck) : undefined,
      body.position ? String(body.position) : undefined,
    );
    if (!yard) {
      return NextResponse.json(
        { error: "RoRo unit not found — no yard position assigned" },
        { status: 404 },
      );
    }
    return NextResponse.json({ yard }, { status: 201 });
  } catch (e: any) {
    logger.error("[api/sgtx/roro/unit/[id]/yard POST] error", {
      error: e?.message || String(e),
    });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

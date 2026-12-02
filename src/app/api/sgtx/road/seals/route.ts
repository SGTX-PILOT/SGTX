// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/road/seals
// Body: { ustn, corridorId?, sealNumber, sealType?, appliedBy?, appliedLocation?, authority?, photoHash? }
// Applies a new seal (§18).
import { NextRequest, NextResponse } from "next/server";
import { applySeal } from "@/lib/sgtx/road-corridor";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.road.seals", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.ustn || !body?.sealNumber) {
      return NextResponse.json(
        { error: "ustn and sealNumber required" },
        { status: 400 },
      );
    }
    const seal = await applySeal(body);
    return NextResponse.json({ seal });
  } catch (err: any) {
    logger.error("[api/road/seals] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

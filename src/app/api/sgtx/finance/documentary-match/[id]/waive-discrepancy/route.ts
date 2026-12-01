// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Documentary Matching — waive discrepancy. Body: { discrepancyIndex, waivedBy }
// POST /api/sgtx/finance/documentary-match/[id]/waive-discrepancy
import { NextResponse } from "next/server";
import { waiveDiscrepancy } from "@/lib/sgtx/documentary-matching";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.finance.documentary-match.id.waive-discrepancy", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (body?.discrepancyIndex == null) {
      return NextResponse.json(
        { error: "discrepancyIndex required" },
        { status: 400 },
      );
    }
    if (!body?.waivedBy) {
      return NextResponse.json(
        { error: "waivedBy required" },
        { status: 400 },
      );
    }
    const match = await waiveDiscrepancy(
      id,
      Number(body.discrepancyIndex),
      body.waivedBy,
    );
    return NextResponse.json({ match });
  } catch (err: any) {
    logger.error(
      "[api/finance/documentary-match/[id]/waive-discrepancy] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §4 Documentary Matching — waive discrepancy. Body: { discrepancyIndex, waivedBy }
// POST /api/sgtx/finance/documentary-match/[id]/waive-discrepancy
import { NextResponse } from "next/server";
import { waiveDiscrepancy } from "@/lib/sgtx/documentary-matching";
import { logger } from "@/lib/sgtx/logger";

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
    const body = await req.json();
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
    return NextResponse.json(
      { error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

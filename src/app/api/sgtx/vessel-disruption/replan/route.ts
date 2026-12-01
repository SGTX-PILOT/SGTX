// SGTX — §17.2 Vessel Disruption: DECLARED/ACKNOWLEDGED → REPLANNED.
// POST /api/sgtx/vessel-disruption/replan  body: {
//   id, replannedByGtid,
//   downstreamReassessment: { commitmentsImpactUsd?, rebookingPlan?, costImpactUsd?, notes? }
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { replanDisruption, type DownstreamReassessmentInput } from "@/lib/sgtx/vessel-disruption";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error)
      return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await replanDisruption({
      id: String(body?.id || ""),
      replannedByGtid: String(body?.replannedByGtid || ""),
      downstreamReassessment:
        body?.downstreamReassessment && typeof body.downstreamReassessment === "object"
          ? (body.downstreamReassessment as DownstreamReassessmentInput)
          : undefined,
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/vessel-disruption/replan] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

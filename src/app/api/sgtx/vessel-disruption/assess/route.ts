// SGTX — §17.2 Vessel Disruption: READ-ONLY impact assessment —
// affected USTN count + RUNNING SLA clocks cross-reference + recommended actions.
// GET /api/sgtx/vessel-disruption/assess?id=X
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { assessDisruptionImpact } from "@/lib/sgtx/vessel-disruption";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const id = url.searchParams.get("id") || "";
    if (!id) {
      return NextResponse.json({ ok: false, error: "id query param required" }, { status: 400 });
    }
    const result = await assessDisruptionImpact({ id });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/vessel-disruption/assess] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

// SGTX — §17.2 Vessel Disruption: filtered list (newest first, parsed JSON fields).
// GET /api/sgtx/vessel-disruption/list?status=&vesselImo=&portCode=&disruptionType=
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { listDisruptions } from "@/lib/sgtx/vessel-disruption";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const result = await listDisruptions({
      status: url.searchParams.get("status") || undefined,
      vesselImo: url.searchParams.get("vesselImo") || undefined,
      portCode: url.searchParams.get("portCode") || undefined,
      disruptionType: url.searchParams.get("disruptionType") || undefined,
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/vessel-disruption/list] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

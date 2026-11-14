// SGTX — §15 Gate Events: timeline for a shipment (ordered by eventTime asc,
// each entry with its evidence-source provenance summary).
// GET /api/sgtx/gate-events/timeline?ustn=X&equipmentRef=Y
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getGateEventTimeline } from "@/lib/sgtx/gate-events";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const ustn = url.searchParams.get("ustn") || "";
    const equipmentRef = url.searchParams.get("equipmentRef") || undefined;
    if (!ustn) {
      return NextResponse.json({ ok: false, error: "ustn query param required" }, { status: 400 });
    }
    const result = await getGateEventTimeline({ ustn, equipmentRef });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/gate-events/timeline] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

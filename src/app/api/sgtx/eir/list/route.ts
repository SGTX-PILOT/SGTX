// SGTX — §14 EIR: list EIRs (filter by ustn / equipmentRef / handoverPoint;
// at least one filter required).
// GET /api/sgtx/eir/list?ustn=X&equipmentRef=Y&handoverPoint=Z
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { listEirs } from "@/lib/sgtx/eir";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const ustn = url.searchParams.get("ustn") || undefined;
    const equipmentRef = url.searchParams.get("equipmentRef") || undefined;
    const handoverPoint = url.searchParams.get("handoverPoint") || undefined;
    const result = await listEirs({ ustn, equipmentRef, handoverPoint });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/eir/list] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

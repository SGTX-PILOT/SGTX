// SGTX — §22 Warehouse: create a warehouse facility.
// POST /api/sgtx/warehouse/create  body: {
//   gtid, name, countryCode, city?, address?, operatorGtid?, dockDoors?, timezone?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { createWarehouse } from "@/lib/sgtx/warehouse";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await createWarehouse({
      gtid: String(body?.gtid || ""),
      name: String(body?.name || ""),
      countryCode: String(body?.countryCode || ""),
      city: body?.city ? String(body.city) : undefined,
      address: body?.address ? String(body.address) : undefined,
      operatorGtid: body?.operatorGtid ? String(body.operatorGtid) : undefined,
      dockDoors: body?.dockDoors ? Number(body.dockDoors) : undefined,
      timezone: body?.timezone ? String(body.timezone) : undefined,
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/warehouse/create] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

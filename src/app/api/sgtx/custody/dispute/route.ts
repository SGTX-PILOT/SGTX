// SGTX — §7 Custody: → DISPUTED (with reason). POST /api/sgtx/custody/dispute
// body: { id, reason }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { disputeCustodyTransfer } from "@/lib/sgtx/custody";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await disputeCustodyTransfer({
      id: String(body?.id || ""),
      reason: String(body?.reason || ""),
    });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" || result.code === "STOPS_INCOMPLETE" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/custody/dispute] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

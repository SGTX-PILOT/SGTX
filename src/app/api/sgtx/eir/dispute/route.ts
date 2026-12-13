// SGTX — §14 EIR: dispute (ISSUED|ACKNOWLEDGED → DISPUTED, reason into metadata).
// POST /api/sgtx/eir/dispute  body: { id, reason }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { disputeEir } from "@/lib/sgtx/eir";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await disputeEir({
      id: String(body?.id || ""),
      reason: String(body?.reason || ""),
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/eir/dispute] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

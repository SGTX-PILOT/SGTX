// SGTX — §14 EIR: owner acknowledgement (ISSUED → ACKNOWLEDGED).
// Disputed EIRs are blocked with the 409-style conflict code EIR_DISPUTED.
// POST /api/sgtx/eir/acknowledge  body: { id, ownerAcknowledgeGtid }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { acknowledgeEir } from "@/lib/sgtx/eir";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await acknowledgeEir({
      id: String(body?.id || ""),
      ownerAcknowledgeGtid: String(body?.ownerAcknowledgeGtid || ""),
    });
    if (!result.ok) {
      const status = result.code === "EIR_DISPUTED" ? 409 : 400; // conflict on disputed EIR (§14)
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/eir/acknowledge] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

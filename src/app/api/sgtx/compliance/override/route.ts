import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { overrideComplianceVerdict } from "@/lib/sgtx/governor/constitutional-addons";
import { logger } from "@/lib/sgtx/logger";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
  if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
  const body = _sjd1 as any;
  // Input validation — the override function expects { screeningId, reason, approverGtids }.
  if (!body || typeof body !== "object") {
    return NextResponse.json({ ok: false, error: "invalid body" }, { status: 400 });
  }
  if (!body.screeningId || typeof body.screeningId !== "string") {
    return NextResponse.json({ ok: false, error: "screeningId required" }, { status: 400 });
  }
  if (!body.reason || typeof body.reason !== "string") {
    return NextResponse.json({ ok: false, error: "reason required" }, { status: 400 });
  }
  if (!Array.isArray(body.approverGtids) || body.approverGtids.length === 0) {
    return NextResponse.json({ ok: false, error: "approverGtids[] required (min 1)" }, { status: 400 });
  }
  try {
    const result = await overrideComplianceVerdict(body);
    // The override function returns success=false when approvals are insufficient or screening missing.
    // Map those to 404/409 instead of returning ok:false with 200.
    if (!result.success) {
      // Heuristic: if currentApprovals < requiredApprovals → 409 (multisig not met)
      if (result.requiredApprovals > 0 && result.currentApprovals < result.requiredApprovals) {
        return NextResponse.json({ ok: false, ...result, error: `multisig threshold not met (${result.currentApprovals}/${result.requiredApprovals})` }, { status: 409 });
      }
      return NextResponse.json({ ok: false, ...result, error: "screening not found" }, { status: 404 });
    }
    return NextResponse.json({ ok: true, ...result });
  } catch (err: any) {
    const msg = String(err?.message || "");
    logger.error("[api/compliance/override] POST failed", { error: msg });
    return NextResponse.json({ ok: false, error: msg || "internal error" }, { status: 500 });
  }
}

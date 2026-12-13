import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { runDisputeTriage } from "@/lib/sgtx/dispute";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { disputeId } = _sjd1 as any;
    // API-AUDIT FIX 2026-11-11: undefined disputeId reached Prisma and 500'd.
    if (!disputeId) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["disputeId"] }, { status: 422 });
    const result = await runDisputeTriage(disputeId);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/sgtx/disputes/triage] POST failed", { error: e?.message });
    const { status, message } = mapDomainError(e);
    return NextResponse.json({ error: message }, { status });
  }
}

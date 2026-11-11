import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { proposePartialFeeLockRelease } from "@/lib/sgtx/dispute";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { disputeId, undisputedPortionPct } = _sjd1 as any;
    // API-AUDIT FIX 2026-11-11: undefined disputeId reached Prisma and 500'd.
    if (!disputeId) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["disputeId"] }, { status: 422 });
    const result = await proposePartialFeeLockRelease(disputeId, undisputedPortionPct);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

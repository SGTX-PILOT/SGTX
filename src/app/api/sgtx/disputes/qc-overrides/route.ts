import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { flagQcOverrides } from "@/lib/sgtx/dispute";

export async function POST(req: NextRequest) {
  try {
    const { disputeId } = await req.json();
    // API-AUDIT FIX 2026-11-11: undefined disputeId reached Prisma and 500'd.
    if (!disputeId) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["disputeId"] }, { status: 422 });
    const result = await flagQcOverrides(disputeId);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

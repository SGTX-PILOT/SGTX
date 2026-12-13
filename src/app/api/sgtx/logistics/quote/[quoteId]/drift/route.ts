// GET /api/sgtx/logistics/quote/[quoteId]/drift
// Detect drift: compares current quote state vs the SELECTED version snapshot.

import { NextRequest, NextResponse } from "next/server";
import { getCaller } from "@/lib/sgtx/auth/caller";
import { logger } from "@/lib/sgtx/logger";
import { detectDrift } from "@/lib/sgtx/logistics";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ quoteId: string }> },
) {
  try {
    const caller = getCaller(req);
    if (!caller.isAuthenticated) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { quoteId } = await ctx.params;
    const result = await detectDrift(quoteId);
    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    // API-AUDIT FIX 2026-11-11: a missing quote is a 404, not a 500 —
    // detectDrift throws "Quote X not found" for unknown ids.
    if (String(e?.message || "").includes("not found")) {
      return NextResponse.json({ error: e?.message }, { status: 404 });
    }
    logger.error("[logistics/quote/drift] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

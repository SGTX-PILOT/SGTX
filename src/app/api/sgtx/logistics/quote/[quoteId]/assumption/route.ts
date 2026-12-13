// POST /api/sgtx/logistics/quote/[quoteId]/assumption
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Add an assumption or an exclusion.
//
// Body: { key, value, isExclusion?: boolean }

import { NextRequest, NextResponse } from "next/server";
import { getCaller } from "@/lib/sgtx/auth/caller";
import { logger } from "@/lib/sgtx/logger";
import { addAssumption, addExclusion, getAssumptions } from "@/lib/sgtx/logistics";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  ctx: { params: Promise<{ quoteId: string }> },
) {
  try {
    const caller = getCaller(req);
    if (!caller.isAuthenticated) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { quoteId } = await ctx.params;
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.logistics.quote.quoteId.assumption", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body.key || !body.value) {
      return NextResponse.json({ error: "key + value required" }, { status: 400 });
    }
    const r = body.isExclusion
      ? await addExclusion(quoteId, body.key, body.value)
      : await addAssumption(quoteId, body.key, body.value);
    const all = await getAssumptions(quoteId);
    return NextResponse.json({ ok: true, added: r, all });
  } catch (e: any) {
    logger.error("[logistics/quote/assumption] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

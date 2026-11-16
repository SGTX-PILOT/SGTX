// POST /api/sgtx/logistics/quote/[quoteId]/surcharge
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Add a surcharge (known / conditional / excluded) and recalc totals.
//
// Body: { type, amount, description?, isConditional?, condition?, isExcluded? }

import { NextRequest, NextResponse } from "next/server";
import { getCaller } from "@/lib/sgtx/auth/caller";
import { logger } from "@/lib/sgtx/logger";
import {
  addSurcharge,
  addExcludedSurcharge,
  type SurchargeType,
} from "@/lib/sgtx/logistics";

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
    const govResult = await requireGovernor(req, { action: "sgtx.logistics.quote.quoteId.surcharge", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body.type) {
      return NextResponse.json({ error: "type required" }, { status: 400 });
    }

    if (body.isExcluded) {
      if (!body.description) {
        return NextResponse.json({ error: "description required for excluded surcharge" }, { status: 400 });
      }
      const r = await addExcludedSurcharge(quoteId, body.type as SurchargeType, body.description);
      return NextResponse.json({ ok: true, surcharge: r.surcharge, breakdown: r.breakdown });
    }

    if (typeof body.amount !== "number") {
      return NextResponse.json({ error: "amount required for non-excluded surcharge" }, { status: 400 });
    }
    const r = await addSurcharge(
      quoteId,
      body.type as SurchargeType,
      body.amount,
      !!body.isConditional,
      body.condition,
      body.description,
    );
    return NextResponse.json({ ok: true, surcharge: r.surcharge, breakdown: r.breakdown });
  } catch (e: any) {
    logger.error("[logistics/quote/surcharge] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

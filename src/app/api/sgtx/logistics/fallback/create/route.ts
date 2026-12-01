// POST /api/sgtx/logistics/fallback/create
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Create a fallback plan (primary + optional backup + optional emergency).
//
// Body: { ustn, serviceType, primaryQuoteId, backupQuoteId?, emergencyQuoteId? }

import { NextRequest, NextResponse } from "next/server";
import { getCaller } from "@/lib/sgtx/auth/caller";
import { logger } from "@/lib/sgtx/logger";
import { createFallbackPlan } from "@/lib/sgtx/logistics";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const caller = getCaller(req);
    if (!caller.isAuthenticated) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.logistics.fallback.create", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body.ustn || !body.serviceType || !body.primaryQuoteId) {
      return NextResponse.json(
        { error: "ustn, serviceType, primaryQuoteId required" },
        { status: 400 },
      );
    }
    const r = await createFallbackPlan(
      body.ustn,
      body.serviceType,
      body.primaryQuoteId,
      body.backupQuoteId,
      body.emergencyQuoteId,
    );
    return NextResponse.json({ ok: true, fallback: r.fallback });
  } catch (e: any) {
    logger.error("[logistics/fallback/create] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

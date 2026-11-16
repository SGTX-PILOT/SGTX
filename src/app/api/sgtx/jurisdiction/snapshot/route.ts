// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/jurisdiction/snapshot
// Body: { ustn: string, jurisdictionCode: string, tradeId?: string }
// Creates (or returns, if idempotent) a regulatory snapshot at trade lock.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { createRegulatorySnapshot } from "@/lib/sgtx/jurisdiction";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.jurisdiction.snapshot", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }
    if (!body?.jurisdictionCode) {
      return NextResponse.json(
        { error: "jurisdictionCode required" },
        { status: 400 },
      );
    }

    const snapshot = await createRegulatorySnapshot({
      ustn: String(body.ustn),
      jurisdictionCode: String(body.jurisdictionCode),
      tradeId: body.tradeId ? String(body.tradeId) : undefined,
    });

    if (!snapshot) {
      return NextResponse.json(
        {
          error:
            "snapshot creation failed — jurisdiction may not exist, or DB error (see server logs)",
          ustn: body.ustn,
          jurisdictionCode: body.jurisdictionCode,
        },
        { status: 422 },
      );
    }

    return NextResponse.json({ snapshot });
  } catch (err: any) {
    logger.error("[api/sgtx/jurisdiction/snapshot] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

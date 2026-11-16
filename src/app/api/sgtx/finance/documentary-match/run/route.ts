// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Documentary Matching — run match. Body: { ustn, tradeId?, lcNumber? }
// POST /api/sgtx/finance/documentary-match/run
import { NextResponse } from "next/server";
import { runDocumentaryMatch } from "@/lib/sgtx/documentary-matching";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.finance.documentary-match.run", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.ustn && !body.lcNumber && !Array.isArray(body.documents)) {
      return NextResponse.json(
        {
          error:
            "at least one of ustn, lcNumber, or documents is required to run a match",
        },
        { status: 400 },
      );
    }
    const result = await runDocumentaryMatch(body);
    if (result && result.ok === false) {
      return NextResponse.json(
        { error: result.error || "runDocumentaryMatch failed" },
        { status: 400 },
      );
    }
    return NextResponse.json({ match: result.match, result });
  } catch (err: any) {
    logger.error("[api/finance/documentary-match/run] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/road/documents/validate
// Body: { ustn }
// Validates document consistency (§11) — checks that every document attached
// to the USTN agrees on the core trade facts (shipper, consignee, origin,
// destination, gross weight, cargo description).
import { NextRequest, NextResponse } from "next/server";
import { validateDocumentConsistency } from "@/lib/sgtx/road-corridor";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.road.documents.validate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }
    const result = await validateDocumentConsistency(body.ustn);
    return NextResponse.json(result);
  } catch (err: any) {
    logger.error("[api/road/documents/validate] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 4 §3 — Single Window API
//   POST /api/sgtx/government/mappings/translate-reverse — translate national → canonical
//   Body: { nationalData, jurisdictionCode, authority?, systemName?, mappingType? }
//   Calls translateNationalToCanonical(input).
//   Returns { translated, mappings, unmapped, warnings }.
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { translateNationalToCanonical } from "@/lib/sgtx/single-window";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.government.mappings.translate-reverse", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (body.nationalData === undefined || body.nationalData === null) {
      return NextResponse.json(
        { error: "nationalData required" },
        { status: 400 },
      );
    }
    if (!body.jurisdictionCode) {
      return NextResponse.json(
        { error: "jurisdictionCode required" },
        { status: 400 },
      );
    }
    const result = await translateNationalToCanonical({
      nationalData: body.nationalData,
      jurisdictionCode: body.jurisdictionCode,
      authority: typeof body.authority === "string" ? body.authority : undefined,
      systemName: typeof body.systemName === "string" ? body.systemName : undefined,
      mappingType: typeof body.mappingType === "string" ? body.mappingType : undefined,
    });
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error(
      "[api/sgtx/government/mappings/translate-reverse] POST failed",
      { error: err?.message },
    );
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 3 §7 — Sanctions Engine API
//   POST /api/sgtx/compliance/sanctions/screen
//   Body: SanctionsScreeningInput — { screeningType, screenedValue,
//                                      jurisdictionCode?, ownershipPct?, uboChainDepth? }
//   Returns: SanctionsScreeningResult — verdict + match score + evidence.
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { screenEntity } from "@/lib/sgtx/sanctions";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.compliance.sanctions.screen", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.screeningType || !body.screenedValue) {
      return NextResponse.json(
        { error: "screeningType and screenedValue are required" },
        { status: 400 },
      );
    }
    const result = await screenEntity({
      screeningType: body.screeningType,
      screenedValue: body.screenedValue,
      jurisdictionCode: body.jurisdictionCode,
      ownershipPct:
        typeof body.ownershipPct === "number" ? body.ownershipPct : undefined,
      uboChainDepth:
        typeof body.uboChainDepth === "number" ? body.uboChainDepth : undefined,
    });
    return NextResponse.json({ result });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/sanctions/screen] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

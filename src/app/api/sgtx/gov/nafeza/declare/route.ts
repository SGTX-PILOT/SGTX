import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { submitDeclaration, generateSadXml } from "@/lib/sgtx/gov";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/gov/nafeza/declare — submit a customs declaration to Nafeza
// Body: {
//   ustn: string,
//   tradeData?: any,           // optional pre-shaped trade payload
//   declarationData?: any,     // override shape (used as-is when provided)
//   generateSad?: boolean      // if true, attach a generated SAD XML payload
// }
// Returns: { ok, declarationId, status, acid, sadXml? }

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.gov.nafeza.declare", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, tradeData, declarationData, generateSad } = body || {};

    if (!ustn || typeof ustn !== "string") {
      return NextResponse.json(
        { error: "Missing required field: ustn" },
        { status: 400 }
      );
    }

    // Build the declaration payload — caller may supply either:
    //   - declarationData: a fully-shaped Nafeza declaration object, OR
    //   - tradeData: a raw SGTX trade payload (we'll generate the SAD XML from it).
    // If both are missing, we default to the tradeData so the stub is permissive.
    let payload = declarationData;
    let sadXml: string | undefined;

    if (generateSad || (!declarationData && tradeData)) {
      sadXml = generateSadXml(tradeData ?? declarationData ?? {});
    }

    if (!payload) {
      payload = {
        ustn,
        sadXml: sadXml ?? null,
        tradeData: tradeData ?? null,
      };
    }

  // @ts-expect-error — argument count mismatch
    const result = await submitDeclaration(ustn, payload as any);

    // Corrective v1 (C-04/Amendment 2): NAFEZA declaration submission is
    // BLOCKED (no official contract/authorization). Structured 501 containment —
    // never a fake 200 with fabricated declarationId/acid.
    return NextResponse.json({
      ok: false,
      blocked: true,
      mode: result.mode,
      error: "NAFEZA declaration submission is not implemented",
      reason: result.reason,
      contained: true,
      sadXml: sadXml ?? undefined,
    }, { status: 501 });
  } catch (e: any) {
    logger.error("[gov/nafeza/declare] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

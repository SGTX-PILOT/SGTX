import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { requestCertificate } from "@/lib/sgtx/gov";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/gov/nafeza/certificate — request a customs certificate from Nafeza
// Body: { declarationId: string, certificateType: string }
// certificateType examples: "FORM_D" | "ORIGIN" | "PHYTO" | "HEALTH" | "FUMIGATION"
// Returns: { ok, certificateId, status, pdfUrl, issuedAt, certificateType }

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.gov.nafeza.certificate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { declarationId, certificateType } = body || {};

    const missing: string[] = [];
    if (!declarationId) missing.push("declarationId");
    if (!certificateType) missing.push("certificateType");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing required fields: ${missing.join(", ")}` },
        { status: 400 }
      );
    }

    const result = await requestCertificate(declarationId, certificateType);

    return NextResponse.json({
      ok: true,
      certificateId: result.certificateId,
      status: result.status,
      pdfUrl: result.pdfUrl,
      issuedAt: new Date().toISOString(),
      certificateType,
    });
  } catch (e: any) {
    logger.error("[gov/nafeza/certificate] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { requestCertificate } from "@/lib/sgtx/gov";

// POST /api/sgtx/gov/nafeza/certificate — request a customs certificate from Nafeza
// Body: { declarationId: string, certificateType: string }
// certificateType examples: "FORM_D" | "ORIGIN" | "PHYTO" | "HEALTH" | "FUMIGATION"
// Returns: { ok, certificateId, status, pdfUrl, issuedAt, certificateType }

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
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

    // Corrective v1 (C-04 + Amendment 2): NAFEZA certificate issuance is
    // BLOCKED — requestCertificate always returns a blocked result; the
    // previous mapping fabricated ok:true + certificateId/status/pdfUrl that
    // never existed on that result. Return truthful 501 containment.
    return NextResponse.json(
      { ...result, certificateType },
      { status: 501 }
    );
  } catch (e: any) {
    logger.error("[gov/nafeza/certificate] error:", e);
    return NextResponse.json(
      { error: e?.message || "Failed to request certificate" },
      { status: 500 }
    );
  }
}

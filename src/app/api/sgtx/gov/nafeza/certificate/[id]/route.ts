import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { downloadCertificate } from "@/lib/sgtx/gov";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// GET /api/sgtx/gov/nafeza/certificate/[id] — download an issued Nafeza certificate PDF + SHA-256 hash
//
// Path param:
//   id — certificate ID (returned by POST /api/sgtx/gov/nafeza/certificate)
//
// Query params:
//   format — "json" (default) | "raw"
//     NAFEZA download is BLOCKED (C-04: no official API contract), so BOTH
//     formats return the structured 501 containment
//     { ok:false, blocked:true, certificateId, reason, format } — no PDF bytes
//     or hash are ever fabricated.
//
// Per Blueprint 7.2.4, when Nafeza issues a certificate SGTX downloads the PDF
// and stores it with a SHA-256 hash. This endpoint exposes that download so
// SGTX trade-side callers can persist the PDF + hash in the documents table
// against the USTN.

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json(
        { error: "Missing path parameter: id (certificate ID)" },
        { status: 400 }
      );
    }

    const format = new URL(req.url).searchParams.get("format") ?? "json";
    const result = await downloadCertificate(id);

    // downloadCertificate() is a blocked-only contract (see gov/index.ts): its
    // result is always { ok:false, blocked:true, certificateId, reason }. Surface
    // the block as structured 501 containment (mirrors /nafeza/declare) instead
    // of decoding a pdfBase64 that does not exist.
    return NextResponse.json({
      ok: false,
      blocked: true,
      certificateId: result.certificateId,
      error: "NAFEZA certificate download is not implemented",
      reason: result.reason,
      contained: true,
      format,
    }, { status: 501 });
  } catch (e: any) {
    logger.error("[gov/nafeza/certificate/[id] GET] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

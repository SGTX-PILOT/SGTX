import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { downloadCertificate } from "@/lib/sgtx/gov";

// GET /api/sgtx/gov/nafeza/certificate/[id] — download an issued Nafeza certificate PDF + SHA-256 hash
//
// Path param:
//   id — certificate ID (returned by POST /api/sgtx/gov/nafeza/certificate)
//
// Query params:
//   format — "json" (default) | "raw"
//     json → returns { ok, certificateId, pdfBase64, certificateHash, downloadedAt }
//     raw  → returns the PDF bytes directly with Content-Type application/pdf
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

    // Corrective v1 (C-04 + Amendment 2): NAFEZA certificate download is
    // BLOCKED — SGTX holds no official NAFEZA API contract/authorization and
    // must not fabricate government certificate content. `downloadCertificate`
    // always returns a blocked result; the previous code read
    // pdfBase64/certificateHash off it (undefined) and either crashed in
    // Buffer.from or returned a fabricated ok:true JSON. Return truthful
    // 501 containment in both formats.
    return NextResponse.json(
      {
        ...result,
        requestedFormat: format,
        note:
          "The former raw-PDF/json success responses were unreachable dead code over a " +
          "blocked provider operation and have been removed (NOT_IMPLEMENTED).",
      },
      { status: 501 }
    );
  } catch (e: any) {
    logger.error("[gov/nafeza/certificate/[id] GET] error:", e);
    return NextResponse.json(
      { error: e?.message || "Failed to download certificate" },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { submitDocument } from "@/lib/sgtx/gov";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/gov/cargox/submit — submit a document to CargoX for blockchain notarization
// Body: {
//   ustn: string,
//   documentHash: string,     // SHA-256 hex digest of the document file
//   documentType: string      // "BL" | "COMMERCIAL_INVOICE" | "CERT_ORIGIN" | "INSPECTION" | ...
// }
// Returns: { ok, acid, blockchainSeal, status, txHash, notarizedAt }

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.gov.cargox.submit", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { ustn, documentHash, documentType } = body || {};

    const missing: string[] = [];
    if (!ustn) missing.push("ustn");
    if (!documentHash) missing.push("documentHash");
    if (!documentType) missing.push("documentType");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing required fields: ${missing.join(", ")}` },
        { status: 400 }
      );
    }

    // Validate documentHash format (SHA-256 → 64-char hex).
    if (!/^[0-9a-fA-F]{64}$/.test(String(documentHash))) {
      return NextResponse.json(
        { error: "documentHash must be a 64-character SHA-256 hex digest" },
        { status: 400 }
      );
    }

    const result = await submitDocument(ustn, String(documentHash).toLowerCase(), documentType);

    // Corrective v1 (C-02/Amendment 2): the legacy notarization operation is
    // fail-closed containment — surface it as a structured 501, never fake 200.
    return NextResponse.json({
      ok: false,
      blocked: true,
      mode: result.mode,
      error: "CargoX document notarization is not implemented",
      reason: result.reason,
      contained: true,
    }, { status: 501 });
  } catch (e: any) {
    logger.error("[gov/cargox/submit] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

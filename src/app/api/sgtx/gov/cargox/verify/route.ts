import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getDocumentStatus, verifyDocument } from "@/lib/sgtx/gov";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// GET /api/sgtx/gov/cargox/verify — verify a CargoX-notarized document
// Query params:
//   acid            — (optional) ACID of the notarized document → returns lifecycle status
//   documentHash    — (optional) when provided with blockchainSeal → cryptographic verify
//   blockchainSeal  — (optional) the seal returned by /cargox/submit
//
// Behaviour:
//   - If `acid` is supplied: getDocumentStatus() is a blocked-only contract
//     (no verified provider read exists), so the route returns the structured
//     block { ok:false, blocked:true, acid, acidValid, mode, reason } as 501.
//   - If `documentHash` + `blockchainSeal` are supplied: returns { ok, documentHash, verified }
//   - Otherwise: 400 with usage instructions.

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const acid = searchParams.get("acid");
    const documentHash = searchParams.get("documentHash");
    const blockchainSeal = searchParams.get("blockchainSeal");

    if (acid) {
      const result = await getDocumentStatus(acid);
      // Fail-closed containment (mirrors /cargox/submit): the result is always
      // { ok:false, blocked:true, mode, reason, acidValid } — never fabricate a
      // `verified` flag that the integration cannot back. acidValid is surfaced
      // so a malformed ACID can still be told apart from an integration block.
      return NextResponse.json({
        ok: false,
        blocked: true,
        acid,
        acidValid: result.acidValid,
        mode: result.mode,
        error: "CargoX document-status read is not implemented",
        reason: result.reason,
        contained: true,
      }, { status: 501 });
    }

    if (documentHash && blockchainSeal) {
      const verified = verifyDocument(documentHash, blockchainSeal);
      return NextResponse.json({
        ok: true,
        documentHash,
        blockchainSeal,
        verified,
      });
    }

    return NextResponse.json(
      {
        error:
          "Provide either ?acid=<ACID> or ?documentHash=<sha256>&blockchainSeal=<seal> as query parameters.",
      },
      { status: 400 }
    );
  } catch (e: any) {
    logger.error("[gov/cargox/verify] error:", e);
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

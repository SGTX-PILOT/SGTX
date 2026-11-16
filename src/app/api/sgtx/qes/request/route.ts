import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { initiateQesRequest } from "@/lib/sgtx/governor/constitutional-addons";
import { mapDomainError, missingRequiredField } from "@/lib/sgtx/http-error-map";

// POST /api/sgtx/qes/request
// Body: { documentSha256, documentType, signerGtid, signerTsp, ustn?, callbackUrl? }
// SESSION-12 FIX: empty bodies crashed inside initiateQesRequest
// (params.signerTsp.toLowerCase on undefined) → unhandled 500 with an EMPTY
// response body. Explicit 400s + domain-mapped errors.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const missing = missingRequiredField(body, [
      "documentSha256",
      "documentType",
      "signerGtid",
      "signerTsp",
    ]);
    if (missing) {
      return NextResponse.json({ ok: false, error: `${missing} is required` }, { status: 400 });
    }
    const validTsps = ["EGYPT_TRUST", "MISR"];
    if (!validTsps.includes(body.signerTsp)) {
      return NextResponse.json(
        { ok: false, error: `signerTsp must be one of ${validTsps.join("|")}` },
        { status: 400 },
      );
    }
    const result = await initiateQesRequest(body);
    return NextResponse.json(result);
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: __mapped.message }, { status: __mapped.status });
  }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §5 Evidence Packages — seal (DRAFT → SEALED, computes packageHash). Body: { sealedBy }
// POST /api/sgtx/completion/evidence-packages/[id]/seal
// Returns the packageHash along with the sealed package.
import { NextResponse } from "next/server";
import { sealEvidencePackage } from "@/lib/sgtx/evidence-package";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.completion.evidence-packages.id.seal", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.sealedBy) {
      return NextResponse.json(
        { error: "sealedBy required" },
        { status: 400 },
      );
    }
    const pkg = await sealEvidencePackage(id, body.sealedBy);
    return NextResponse.json({
      package: pkg,
      packageHash: pkg?.packageHash ?? null,
    });
  } catch (err: any) {
    logger.error("[api/completion/evidence-packages/[id]/seal] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §2 Claims — resolve (ACCEPTED → RESOLVED). Body: { resolutionAmountUsd, notes }
// POST /api/sgtx/completion/claims/[id]/resolve
import { NextResponse } from "next/server";
import { resolveClaim } from "@/lib/sgtx/claim";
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
    const govResult = await requireGovernor(req, { action: "sgtx.completion.claims.id.resolve", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (body.resolutionAmountUsd == null || isNaN(Number(body.resolutionAmountUsd))) {
      return NextResponse.json(
        { error: "resolutionAmountUsd must be a number" },
        { status: 400 },
      );
    }
    const claim = await resolveClaim(
      id,
      Number(body.resolutionAmountUsd),
      body.notes,
    );
    return NextResponse.json({ claim });
  } catch (err: any) {
    logger.error("[api/completion/claims/[id]/resolve] POST failed", {
      error: err?.message,
    });
    const { status, message } = mapDomainError(err);
    return NextResponse.json({ error: message }, { status });
  }
}

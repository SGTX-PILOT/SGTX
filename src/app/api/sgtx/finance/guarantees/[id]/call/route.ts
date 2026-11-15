// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §5 Guarantees — call (draw on the guarantee). Body: { callAmountUsd, callReason }
// POST /api/sgtx/finance/guarantees/[id]/call
import { NextResponse } from "next/server";
import { callGuarantee } from "@/lib/sgtx/guarantee-engine";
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
    const govResult = await requireGovernor(req, { action: "sgtx.finance.guarantees.id.call", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!(Number(body?.callAmountUsd) > 0)) {
      return NextResponse.json(
        { error: "callAmountUsd must be positive" },
        { status: 400 },
      );
    }
    if (!body?.callReason) {
      return NextResponse.json(
        { error: "callReason required" },
        { status: 400 },
      );
    }
    const guarantee = await callGuarantee(
      id,
      Number(body.callAmountUsd),
      body.callReason,
    );
    return NextResponse.json({ guarantee });
  } catch (err: any) {
    logger.error($1{ error: err?.message });
    const { status, message } = mapDomainError(err);
    return NextResponse.json({ error: message }, { status });
  }
}

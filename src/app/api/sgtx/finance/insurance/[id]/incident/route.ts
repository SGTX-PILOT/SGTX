// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §6 Insurance — report incident. Body: { incidentDate, description }
// POST /api/sgtx/finance/insurance/[id]/incident
import { NextResponse } from "next/server";
import { reportIncident } from "@/lib/sgtx/insurance-lifecycle";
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
    const govResult = await requireGovernor(req, { action: "sgtx.finance.insurance.id.incident", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.incidentDate) {
      return NextResponse.json(
        { error: "incidentDate required" },
        { status: 400 },
      );
    }
    if (!body?.description) {
      return NextResponse.json(
        { error: "description required" },
        { status: 400 },
      );
    }
    const lifecycle = await reportIncident(
      id,
      body.incidentDate,
      body.description,
    );
    return NextResponse.json({ lifecycle });
  } catch (err: any) {
    logger.error("[api/finance/insurance/[id]/incident] POST failed", {
      error: err?.message,
    });
    const { status, message } = mapDomainError(err);
    return NextResponse.json({ error: message }, { status });
  }
}

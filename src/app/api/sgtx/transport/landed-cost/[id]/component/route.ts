// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §4 Landed Cost — update a single cost component on a breakdown row.
// POST /api/sgtx/transport/landed-cost/[id]/component  body: { component, amount, source? }
import { NextResponse } from "next/server";
import { updateCostComponent } from "@/lib/sgtx/landed-cost";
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
    const govResult = await requireGovernor(req, { action: "sgtx.transport.landed-cost.id.component", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.component) {
      return NextResponse.json(
        { error: "component required" },
        { status: 400 },
      );
    }
    if (body.amount == null || isNaN(Number(body.amount))) {
      return NextResponse.json(
        { error: "amount (number) required" },
        { status: 400 },
      );
    }
    const result = await updateCostComponent(
      id,
      body.component,
      Number(body.amount),
      body.source,
    );
    if (result && result.ok === false) {
      const status = result.error === "BREAKDOWN_NOT_FOUND" ? 404 : 400;
      return NextResponse.json(
        { error: result.error, detail: result },
        { status },
      );
    }
    return NextResponse.json({ breakdown: result });
  } catch (err: any) {
    logger.error("[api/transport/landed-cost/[id]/component] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

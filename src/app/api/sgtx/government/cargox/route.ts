// 7.3 — CargoX: submit shipment, get ACID
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { submitCargoXShipment } from "@/lib/sgtx/government";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.government.cargox", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const result = await submitCargoXShipment(body);
    // Corrective v1 (C-02/Amendment 2): structured 501 containment for the
    // retired/fabricated endpoint model — never a fake success.
    if (!result.ok) return NextResponse.json({ error: result.reason, fallback: (result as any).fallback, blocked: true, contained: true }, { status: 501 });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[government/cargox]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}

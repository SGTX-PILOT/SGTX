// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { classifyCommodity } = await import("@/lib/sgtx/customs-gateway/commodity-model");
    const desc = req.nextUrl.searchParams.get("description") || "";
    const juris = req.nextUrl.searchParams.get("jurisdiction") || undefined;
    const results = await classifyCommodity(desc, juris);
    return NextResponse.json({ ok: true, classifications: results });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.customs-gateway.commodity", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { createCommodityClassification } = await import("@/lib/sgtx/customs-gateway/commodity-model");
    const result = await createCommodityClassification(body);
    return NextResponse.json({ ok: true, commodity: result });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { getQuote, sendQuote, acceptQuote, rejectQuote } from "@/lib/sgtx/quote";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, { params }: Promise<{ params: { id: string } }>) {
  const { id } = await params;
  const q = await getQuote(id);
  if (!q) return NextResponse.json({ ok: false, error: "Quote not found" }, { status: 404 });
  return NextResponse.json({ ok: true, quote: q });
}

export async function PATCH(req: NextRequest, { params }: Promise<{ params: { id: string } }>) {
  try {
    const { id } = await params;
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.quote-v2.id", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const action = body.action;
    let q;
    if (action === "send") q = await sendQuote(id);
    else if (action === "accept") q = await acceptQuote(id);
    else if (action === "reject") q = await rejectQuote(id, body.reason);
    else return NextResponse.json({ ok: false, error: "Unknown action" }, { status: 400 });
    if (!q) return NextResponse.json({ ok: false, error: "Quote not found or invalid status transition" }, { status: 400 });
    return NextResponse.json({ ok: true, quote: q });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

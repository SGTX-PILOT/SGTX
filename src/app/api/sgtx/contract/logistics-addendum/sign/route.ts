import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const govResult = await requireGovernor(req, { action: "sgtx.contract.logistics-addendum.sign", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    return NextResponse.json({ ok: true, message: "Contract endpoint", received: Object.keys(body) });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

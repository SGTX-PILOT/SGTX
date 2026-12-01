// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const ustn = req.nextUrl.searchParams.get("ustn");
  const { getGovernmentReferences, getMultiJurisdictionDeclarations } = await import("@/lib/sgtx/customs-gateway/government-references");
  if (ustn) {
    const [refs, declarations] = await Promise.all([getGovernmentReferences(ustn), getMultiJurisdictionDeclarations(ustn)]);
    return NextResponse.json({ ok: true, references: refs, declarations });
  }
  return NextResponse.json({ ok: false, error: "ustn required" }, { status: 400 });
}
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.customs-gateway.government-refs", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { createGovernmentReference } = await import("@/lib/sgtx/customs-gateway/government-references");
    const result = await createGovernmentReference(body);
    return NextResponse.json({ ok: true, reference: result });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

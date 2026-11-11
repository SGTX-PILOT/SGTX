import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { generateSettlementProposal, acceptSettlementProposal } from "@/lib/sgtx/dispute";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // API-AUDIT FIX 2026-11-11: undefined disputeId reached Prisma and 500'd.
    if (!body?.disputeId) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["disputeId"] }, { status: 422 });
    const govResult = await requireGovernor(req, { action: "sgtx.disputes.proposal", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (body.action === "accept") {
      const result = await acceptSettlementProposal(body);
      if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
      return NextResponse.json(result);
    }
    const result = await generateSettlementProposal(body.disputeId);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

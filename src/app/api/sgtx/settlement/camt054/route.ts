// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
/**
 * POST /api/sgtx/settlement/camt054
 *
 * Body: { camt054Xml }
 *
 * Ingests an ISO 20022 camt.054.001.08 bank-to-customer debit notification
 * (§13.4.6). Matches legs by EndToEndId and updates:
 *   - PaymentLeg.legState = SETTLED
 *   - PaymentLeg.reconciliationStatus = MATCHED
 *   - SettlementInstruction.status = SETTLED
 *   - SettlementConfirmation row created
 *
 * Returns: { matchedLegs, unmatchedLegs, settlementStatus }
 */
import { NextRequest, NextResponse } from "next/server";
import { ingestCamt054 } from "@/lib/sgtx/direct-bank-settlement";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.settlement.camt054", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { camt054Xml } = body;
    if (!camt054Xml || typeof camt054Xml !== "string") {
      return NextResponse.json(
        { error: "camt054Xml (string) required" },
        { status: 400 },
      );
    }
    const result = await ingestCamt054(camt054Xml);
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

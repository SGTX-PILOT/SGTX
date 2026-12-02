// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { validateTradeRequest, validatePayment, validateContract, validateDispute } from "@/lib/sgtx/ai/workflow-validation";

// POST /api/sgtx/ai/validate
// Body: { type: "trade" | "payment" | "contract" | "dispute", ...params }
// Returns: { passed, confidence, reason, warnings, recommendations }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.ai.validate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { type, ...params } = body;

    let result;
    switch (type) {
      case "trade":
        result = await validateTradeRequest(params);
        break;
      case "payment":
        result = await validatePayment(params);
        break;
      case "contract":
        result = await validateContract(params);
        break;
      case "dispute":
        result = await validateDispute(params);
        break;
      default:
        return NextResponse.json({ error: "type must be one of: trade, payment, contract, dispute" }, { status: 400 });
    }

    return NextResponse.json({ ok: true, type, ...result });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

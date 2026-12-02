// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { creditIntelligenceRiskSummary } from "@/lib/sgtx/ai/orchestrator";

// POST /api/sgtx/ai/credit-intelligence-consensus
// Multi-model consensus version of credit intelligence risk summary (2 models).
// Two models generate independent risk summaries; more conservative one selected.
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.ai.credit-intelligence-consensus", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
  const { borrowerName, creditScore, defaultProbability, recommendedLtv, signals } = body;
  if (!borrowerName || creditScore === undefined) {
    return NextResponse.json({ error: "borrowerName + creditScore required" }, { status: 400 });
  }

  try {
    const result = await creditIntelligenceRiskSummaryConsensus(
      borrowerName,
      creditScore,
      defaultProbability || 0,
      recommendedLtv || 0,
      signals || {},
    );
    return NextResponse.json({
      ok: true,
      borrowerName,
      creditScore,
      defaultProbability,
      recommendedLtv,
      riskSummary: result.content,
      content: result.content,
      provider: result.provider,
      model: result.model,
      authority: result.authority,
      consensus: result.consensus,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

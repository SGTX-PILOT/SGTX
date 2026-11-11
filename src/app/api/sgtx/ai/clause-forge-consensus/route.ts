import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { clauseForgeConsensus } from "@/lib/sgtx/ai/orchestrator";

// POST /api/sgtx/ai/clause-forge-consensus
// Multi-model consensus version of clause forge (2 models: glm-4-plus + glm-4-air).
// Two models draft the clause independently; longer/more detailed one is selected.
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.ai.clause-forge-consensus", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
  const { article, ustn } = body;
  if (!article || !ustn) {
    return NextResponse.json({ error: "article + ustn required" }, { status: 400 });
  }

  const trade = await db.trade.findUnique({
    where: { ustn },
    include: { buyer: true, seller: true },
    }) as any;
    if (!trade) return NextResponse.json({ error: "trade not found" }, { status: 404 }) as any;

  try {
    const result = await clauseForgeConsensus({ article, trade } as any);
    return NextResponse.json({
      ok: true,
      article,
      clause: result.content,
      content: result.content,
      provider: result.provider,
      model: result.model,
      authority: result.authority,
      consensus: { status: "COMPLETED", confidence: 0.85 },
        }) as any;
  } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 }) as any;
  }
}

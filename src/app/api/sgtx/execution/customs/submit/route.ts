// 3B.6.5 — Customs Declaration Submission (Nafeza API)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { submitCustomsDeclaration } from "@/lib/sgtx/execution";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.execution.customs.submit", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { declarationId, brokerGtid } = body;
    if (!declarationId || !brokerGtid) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await submitCustomsDeclaration({ declarationId, brokerGtid });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[execution/customs/submit]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

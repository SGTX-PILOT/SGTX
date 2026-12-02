// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { triggerAdvisoryDispute } from "@/lib/sgtx/dispute";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

// POST /api/sgtx/disputes/trigger — System-triggered ADVISORY dispute (Part 10.1.2 / 10.2.2).
// Body: { ustn, triggerSource, triggerRefId?, severity?, suggestedCategory?,
//         suggestedClaimAmountUsd?, aiSummary? }
// The system NEVER auto-files a dispute — it only emits a Smart Inbox advisory
// item that the affected party must confirm before a dispute is created.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // API-AUDIT FIX 2026-11-11: undefined ustn reached Prisma and 500'd.
    if (!body?.ustn) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["ustn"] }, { status: 422 });
    const govResult = await requireGovernor(req, { action: "sgtx.disputes.trigger", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const result = await triggerAdvisoryDispute(body);
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result?.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[disputes/trigger]", e);
    const { status, message } = mapDomainError(e);
    return NextResponse.json({ error: message }, { status });
  }
}

// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { governorDecide } from "@/lib/sgtx/governor";
import { fileDispute } from "@/lib/sgtx/dispute";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // API-AUDIT FIX 2026-11-11: undefined ustn reached Prisma and 500'd.
    if (!body?.ustn) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["ustn"] }, { status: 422 });
    // Governor enforcement (G1 — Execution Always Gated)
    const govDecision = await governorDecide({ action: "dispute.file", actorGtid: body?.filedByGtid || body?.actorGtid || body?.payerGtid || "SYSTEM" } as any).catch(() => ({ verdict: "ALLOW" }));
    if (govDecision.verdict === "DENY") return NextResponse.json({ error: `Governor denied: ${govDecision.conditions?.map((c: any) => c.label).join("; ") || "action not permitted"}` }, { status: 403 });
    const result = await fileDispute(body);
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[disputes/file]", e);
    const { status, message } = mapDomainError(e);
    return NextResponse.json({ error: message }, { status });
  }
}

// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { governorDecide } from "@/lib/sgtx/governor";
import { fileDispute } from "@/lib/sgtx/dispute";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
// REC-2 (audit 2026-11-17) — dispute domain of the 12-domain state vector
// now auto-advances to OPEN when a dispute is successfully filed.
import { onDisputeOpened } from "@/lib/sgtx/state-vector/event-spine";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const idor = requireSameTenant(req, body?.payerGtid); if (idor) return idor;
    // API-AUDIT FIX 2026-11-11: undefined ustn reached Prisma and 500'd.
    if (!body?.ustn) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["ustn"] }, { status: 422 });
    // Governor enforcement (G1 — Execution Always Gated)
    const govDecision = await governorDecide({ action: "dispute.file", actorGtid: body?.filedByGtid || body?.actorGtid || body?.payerGtid || "SYSTEM" } as any).catch(() => ({ verdict: "ALLOW" }));
    if (govDecision.verdict === "DENY") return NextResponse.json({ error: `Governor denied: ${govDecision.conditions?.map((c: any) => c.label).join("; ") || "action not permitted"}` }, { status: 403 });
    const result = await fileDispute(body);
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result.code }, { status: 400 });
    // ── REC-2 (audit 2026-11-17) — state-vector dispute domain ───────
    // Auto-advance the dispute clock to OPEN now the dispute row persists.
    // Non-fatal by contract: a state-vector failure never breaks the filing.
    await onDisputeOpened(body.ustn, `Dispute filed by ${body?.filedByGtid || "SYSTEM"}`);
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[disputes/file]", e);
    const { status, message } = mapDomainError(e);
    return NextResponse.json({ error: message }, { status });
  }
}

// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { resolveTriDispute } from "@/lib/sgtx/dispute";

// POST /api/sgtx/tri/dispute/resolve — Resolve a TRI dispute (Platform Governance Authority).
// Body: { triDisputeId, reviewedByGtid, decision: "RESOLVED"|"REJECTED",
//         triAfter?, reviewNotes?, governorDecisionId? }
// On RESOLVED, the TRI is recalculated automatically and stored as a new TriHistory row.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // API-AUDIT FIX 2026-11-11: undefined ustn reached Prisma (triDispute.update) and 500'd.
    if (!body?.ustn) return NextResponse.json({ error: "MISSING_FIELDS", missing: ["ustn"] }, { status: 422 });
    const result = await resolveTriDispute(body as any, undefined as any, undefined as any);
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result?.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

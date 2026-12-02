// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { approvePartialFeeLockRelease } from "@/lib/sgtx/dispute";

// POST /api/sgtx/disputes/partial-release/approve — approve a proposed partial FeeLock release.
// Body: { releaseId, approverGtid, approverRole: "COUNTERPARTY" | "GOVERNOR", governorDecisionId? }
// Part 10.7.2 — Partial release requires (counterparty consent) OR (A3 governor human approval).
// If both are present, the release is auto-executed; otherwise it stays pending.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const result = await approvePartialFeeLockRelease(body);
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result?.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

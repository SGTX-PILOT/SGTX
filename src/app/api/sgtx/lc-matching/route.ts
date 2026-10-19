// @ts-nocheck
/**
 * SGTX Part 82 — LC Documentary Matching API
 * GET  /api/sgtx/lc-matching?ustn=<USTN>&lcId=<LC_ID>
 *   Returns: MatchingResult  (read-only — same params, just via query string)
 * POST /api/sgtx/lc-matching  body: { ustn, lcId, actorGtid?, signerGtid? }
 *   Triggers a documentary match as an action (Governor-enforced, audited).
 *   Body params mirror query params so the same matchLCDocuments(ustn, lcId)
 *   runs. Returns the same MatchingResult, but the POST form lets portals
 *   submit a "Run LC Match" action that flows through Governor G1/G6 gates
 *   and lands in the audit log (the GET form is pure read).
 */

import { NextRequest, NextResponse } from "next/server";
import { matchLCDocuments } from "@/lib/sgtx/lc-matching";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ustn = searchParams.get("ustn");
    const lcId = searchParams.get("lcId");
    if (!ustn || !lcId) {
      return NextResponse.json(
        { ok: false, error: "ustn and lcId are both required" },
        { status: 400 },
      );
    }
    const result = await matchLCDocuments(ustn, lcId);
    return NextResponse.json({ ok: true, result });
  } catch (err: any) {
    logger.error("[api/lc-matching] GET failed", { error: err?.message });
    return NextResponse.json(
      { ok: false, error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    // Governor enforcement (G1 — Execution Always Gated) — POST is a mutation.
    const govResult = await requireGovernor(req, {
      action: "sgtx.lc-matching.run",
      actorGtid: body?.actorGtid || body?.signerGtid,
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;

    const ustn = body?.ustn;
    const lcId = body?.lcId;
    if (!ustn || !lcId) {
      return NextResponse.json(
        { ok: false, error: "ustn and lcId are both required" },
        { status: 400 },
      );
    }
    const result = await matchLCDocuments(ustn, lcId);
    return NextResponse.json({ ok: true, result });
  } catch (err: any) {
    logger.error("[api/lc-matching] POST failed", { error: err?.message });
    return NextResponse.json(
      { ok: false, error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

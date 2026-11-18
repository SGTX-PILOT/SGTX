// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Cross-Portal Consensus Quorum API (2026-11-18 innovation cycle)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/consensus
//   → policies + network consensus stats + recent quorum activity
//
// GET  /api/sgtx/consensus?ustn=SGTX-…
//   → full per-policy quorum state for one trade
//
// POST /api/sgtx/consensus  body: { action: "signoff", ustn, milestoneKey,
//      signerGtid, note? }
//   → manual portal signoff (the consensus panel's "Sign" action — lets the
//     counterparty portal corroborate an advance and complete the quorum).
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import {
  QUORUM_POLICIES,
  isQuorumBinding,
  consensusStateForTrade,
  networkConsensusStats,
  recordSignoff,
  deriveSignerRole,
} from "@/lib/sgtx/quorum-consensus";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const state = await consensusStateForTrade(ustn);
      if (!state) {
        return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
      }
      return NextResponse.json({
        ok: true,
        mode: (await isQuorumBinding()) ? "BINDING" : "ADVISORY",
        ...state,
      });
    }

    const stats = await networkConsensusStats();
    return NextResponse.json({
      ok: true,
      mode: (await isQuorumBinding()) ? "BINDING" : "ADVISORY",
      policies: QUORUM_POLICIES,
      stats,
    });
  } catch (e: any) {
    logger.error("[api/consensus] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });

    const action = body?.action;
    if (action !== "signoff") {
      return NextResponse.json(
        { error: 'action must be "signoff"' },
        { status: 400 },
      );
    }

    const ustn = String(body?.ustn || "");
    const milestoneKey = String(body?.milestoneKey || "");
    const signerGtid = String(body?.signerGtid || "");
    const note = body?.note ? String(body.note) : undefined;
    if (!ustn || !milestoneKey || !signerGtid) {
      return NextResponse.json(
        { error: "ustn, milestoneKey, signerGtid required" },
        { status: 400 },
      );
    }

    const trade = await dbLookupTrade(ustn);
    if (!trade) {
      return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
    }

    const signerRole = await deriveSignerRole(signerGtid, trade);
    const result = await recordSignoff({
      ustn,
      milestoneKey,
      signerGtid,
      signerRole,
      note,
      source: "MANUAL_SIGNOFF",
    });

    return NextResponse.json({
      ok: true,
      recorded: result.recorded,
      duplicate: result.duplicate,
      signerRole,
      quorum: result.state,
    });
  } catch (e: any) {
    logger.error("[api/consensus] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

async function dbLookupTrade(ustn: string) {
  const { db } = await import("@/lib/db");
  return db.trade.findUnique({
    where: { ustn },
    select: { buyerGtid: true, sellerGtid: true },
  });
}

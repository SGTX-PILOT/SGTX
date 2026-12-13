import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { postMediationMessage } from "@/lib/sgtx/dispute";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

// GET /api/sgtx/disputes/mediation?disputeId=...
// Returns the mediation log for a dispute (blueprint 10.5)
export async function GET(req: NextRequest) {
  try {
    const disputeId = req.nextUrl.searchParams.get("disputeId");
    if (!disputeId) {
      return NextResponse.json({ error: "disputeId required" }, { status: 400 });
    }
    const dispute = await db.dispute.findUnique({
      where: { id: disputeId },
      include: { trade: { select: { ustn: true, commodity: true, tradeValueUsd: true } } },
    });
    if (!dispute) {
      return NextResponse.json({ error: "Dispute not found" }, { status: 404 });
    }
    const messages = await db.disputeMediation.findMany({
      where: { disputeId },
      orderBy: { createdAt: "asc" },
    });
    return NextResponse.json({
      ok: true,
      dispute: {
        id: dispute.id,
        status: dispute.status,
        type: dispute.type,
        description: dispute.description,
        claimAmountUsd: dispute.claimAmountUsd,
        trade: dispute.trade,
      },
      messages: messages.map((m: any) => ({
        id: m.id,
        senderGtid: m.senderGtid,
        senderName: m.senderName,
        senderRole: m.senderRole,
        messageType: m.messageType,
        messageText: m.messageText,
        offerAmountUsd: m.offerAmountUsd,
        offerConditions: m.offerConditions ? JSON.parse(m.offerConditions) : null,
        sentimentScore: m.sentimentScore,
        sentimentFlag: m.sentimentFlag,
        createdAt: m.createdAt,
      })),
      count: messages.length,
    });
  } catch (e: any) {
    logger.error("[api/sgtx/disputes/mediation] GET failed", { error: e?.message });
    const { status, message } = mapDomainError(e);
    return NextResponse.json({ error: message }, { status });
  }
}

// POST /api/sgtx/disputes/mediation — Post a mediation message
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.disputes.mediation", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    // API-AUDIT FIX 2026-11-11: an empty/partial body reached
    // crypto.createHash().update(NaN) inside postMediationMessage → opaque 500.
    // Validate the mandatory mediation-message fields honestly → 422.
    const required = ["disputeId", "senderGtid", "senderName", "senderRole", "messageType"];
    const missing = required.filter((k) => !body?.[k]);
    if (missing.length) {
      return NextResponse.json({ error: "MISSING_FIELDS", missing }, { status: 422 });
    }
    const result = await postMediationMessage(body);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/sgtx/disputes/mediation] POST failed", { error: e?.message });
    const { status, message } = mapDomainError(e);
    return NextResponse.json({ error: message }, { status });
  }
}

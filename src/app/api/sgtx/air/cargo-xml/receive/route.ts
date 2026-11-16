// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/air/cargo-xml/receive
// Body: { messageId, messageType?, payload? }
// Receives a Cargo-XML message. Currently MANUAL_REQUIRED — the platform
// parses incoming Cargo-XML but does not auto-apply state transitions.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.air.cargo-xml.receive", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.messageId) {
      return NextResponse.json({ error: "messageId required" }, { status: 400 });
    }

    const messageId = String(body.messageId);
    const messageType = String(body.messageType || "RES").toUpperCase();
    const payload = body.payload;

    // Look up the original message (stored as AirReconciliationEvent by the send endpoint)
    let originalMessage: any = null;
    try {
      originalMessage = await db.airReconciliationEvent.findFirst({
        where: { actualValue: messageId },
      });
    } catch (e: any) {
      logger.warn("[api/air/cargo-xml/receive] original message lookup failed", { error: e?.message });
    }

    // If the message has a USTN, update the related reconciliation event status
    if (originalMessage?.ustn) {
      try {
        await db.airReconciliationEvent.update({
          where: { id: originalMessage.id },
          data: {
            expectedValue: `${originalMessage.expectedValue}_ACK_${messageType}`,
            status: "RESOLVED",
            resolvedAt: new Date(),
          },
        });
      } catch (e: any) {
        logger.warn("[api/air/cargo-xml/receive] ack update failed", { error: e?.message });
      }
    }

    logger.info("[api/air/cargo-xml/receive] POST received", {
      messageId,
      messageType,
      ustn: originalMessage?.ustn,
    });

    return NextResponse.json({
      ok: true,
      messageId,
      messageType,
      receivedAt: new Date().toISOString(),
      matchedOriginalMessage: !!originalMessage,
      ustn: originalMessage?.ustn || null,
      payload,
      note: "Cargo-XML adapter is MANUAL_REQUIRED — message is acknowledged internally; operator must reconcile manually if payload requires state changes.",
    });
  } catch (err: any) {
    logger.error("[api/air/cargo-xml/receive] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// §1 Delivery Acceptance — accept (DELIVERED → ACCEPTED). Body: AcceptanceInput
// POST /api/sgtx/completion/deliveries/[id]/accept
import { NextResponse } from "next/server";
import { acceptDelivery } from "@/lib/sgtx/delivery-acceptance";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) — the buyer's POD acceptance closes
// the canonical chain: TRADE_COMPLETED (G7). Without this bridge the workflow's
// final gate could never be satisfied by a real domain action.
import { bridgeDomainEvent } from "@/lib/sgtx/workflow/domain-event-bridge";
export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.completion.deliveries.id.accept", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    if (!body.receiverGtid) {
      return NextResponse.json(
        { error: "receiverGtid required" },
        { status: 400 },
      );
    }
    if (!(Number(body.quantityAccepted) > 0)) {
      return NextResponse.json(
        { error: "quantityAccepted must be positive" },
        { status: 400 },
      );
    }
    if (!body.podReference) {
      return NextResponse.json(
        { error: "podReference required" },
        { status: 400 },
      );
    }
    if (!body.acceptanceTimestamp) {
      return NextResponse.json(
        { error: "acceptanceTimestamp required" },
        { status: 400 },
      );
    }
    const delivery = await acceptDelivery(id, body);

    // ── DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) ──────────────────────────
    // acceptDelivery persisted the DELIVERED → ACCEPTED transition (the
    // primary write — it succeeded above). Mirror it into the canonical chain
    // as TRADE_COMPLETED (G7). Idempotent + never throws — a bridge failure
    // NEVER fails the acceptance the DB already persisted.
    try {
      const deliveryRow: any = delivery;
      if (String(deliveryRow?.status || "").toUpperCase() === "ACCEPTED" && deliveryRow?.ustn) {
        await bridgeDomainEvent({
          ustn: deliveryRow.ustn,
          eventType: "TRADE_COMPLETED",
          description: "Delivery accepted (POD) — trade completed",
          actorGtid: deliveryRow.receiverGtid || body?.receiverGtid || null,
          source: "DELIVERY",
          metadata: {
            deliveryAcceptanceId: id,
            podReference: deliveryRow.podReference || null,
            quantityAccepted: deliveryRow.quantityAccepted ?? null,
            quantityUnit: deliveryRow.quantityUnit || null,
          },
        });
      }
    } catch (bridgeErr: any) {
      logger.warn("[api/completion/deliveries/[id]/accept] domain-event bridge failed (non-blocking)", {
        deliveryAcceptanceId: id,
        error: bridgeErr?.message || String(bridgeErr),
      });
    }

    return NextResponse.json({ delivery });
  } catch (err: any) {
    logger.error("[api/completion/deliveries/[id]/accept] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

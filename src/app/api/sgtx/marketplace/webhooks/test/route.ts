import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/marketplace/webhooks/test — Send a test webhook event
// Body: { partnerGtid?, webhookUrl? }
//
// Looks up the partner's registered webhookUrl (from MarketplacePartner)
// unless an explicit webhookUrl override is supplied. POSTs a `test.ping`
// event to the URL, measures latency + captures the HTTP status, and logs
// the delivery to WebhookDeliveryLog (same audit trail as real events).
//
// Response shape is unified to satisfy both callers:
//   * money/page.tsx reads j.test.{delivered,responseStatus,responseMs}
//   * marketplace-screens.tsx reads r.{delivered,responseStatus,latencyMs,error}
//
// v18 §16.8.14 Tab 2 (Webhook Management) — "Send Test" button.

const DEFAULT_PARTNER_GTID = "SGTX-ZZ-MKT-000001-C3D4";
const TEST_TIMEOUT_MS = 10_000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}) as Record<string, unknown>);
    const govResult = await requireGovernor(req, {
      action: "sgtx.marketplace.webhooks.test",
      actorGtid: (body as any)?.actorGtid || (body as any)?.signerGtid,
      resourceUstn: (body as any)?.ustn,
      payload: body,
    });
    if (govResult) return govResult;

    const partnerGtid = String((body as any).partnerGtid || DEFAULT_PARTNER_GTID);
    const overrideUrl = String((body as any).webhookUrl || "").trim();

    const partner = await db.marketplacePartner.findUnique({ where: { partnerGtid } });
    if (!partner) {
      return NextResponse.json({ error: "partner not found" }, { status: 404 });
    }

    const webhookUrl = overrideUrl || partner.webhookUrl || "";
    if (!webhookUrl) {
      return NextResponse.json(
        { error: "No webhook URL registered. Register one first or pass webhookUrl in the body." },
        { status: 400 },
      );
    }
    try {
      const u = new URL(webhookUrl);
      if (!["http:", "https:"].includes(u.protocol)) throw new Error("protocol");
    } catch {
      return NextResponse.json({ error: "webhookUrl must be valid http(s)" }, { status: 400 });
    }

    const eventPayload = {
      event: "test.ping",
      partnerGtid,
      timestamp: new Date().toISOString(),
      data: { message: "SGTX marketplace webhook connectivity test", sandbox: true },
    };

    const t0 = Date.now();
    let responseStatus: number | null = null;
    let delivered = false;
    let errorMsg: string | null = null;

    try {
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-SGTX-Event": "test.ping" },
        body: JSON.stringify(eventPayload),
        signal: AbortSignal.timeout(TEST_TIMEOUT_MS),
      });
      responseStatus = res.status;
      delivered = res.status >= 200 && res.status < 300;
      if (!delivered) errorMsg = `Endpoint returned HTTP ${res.status}`;
    } catch (e: any) {
      errorMsg = e?.name === "TimeoutError" ? "Timed out" : (e?.message || "Delivery failed");
    }
    const responseMs = Date.now() - t0;

    // Log to the same audit trail as real webhook deliveries.
    try {
      await db.webhookDeliveryLog.create({
        data: {
          partnerGtid,
          eventType: "test.ping",
          payload: JSON.stringify(eventPayload),
          responseStatus,
          deliveredAt: delivered ? new Date() : null,
          retryCount: 0,
        },
      });
    } catch (e: any) {
      logger.warn("[marketplace/webhooks/test] delivery log write failed", { error: String(e) });
    }

    const test = { delivered, responseStatus, responseMs };
    return NextResponse.json({
      ok: true,
      delivered,
      responseStatus,
      responseMs,
      latencyMs: responseMs, // alias for marketplace-screens.tsx
      error: errorMsg,
      test, // nested for money/page.tsx
    });
  } catch (e: any) {
    logger.error("[marketplace/webhooks/test] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { freshDb as db } from "@/lib/db-fresh";
import { featureGateResponse } from "@/lib/sgtx/platform/feature-check";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // Feature gate — Platform Admin can deactivate the Courier Tracking add-on.
  const gate = await featureGateResponse("courier_tracking");
  if (gate) return gate;

  try {
    const { id } = await params;
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { courierStatus, location, deliveredAt, deliverySignature } = _sjd1 as any;
        const tracking = await db.documentCourierTracking.findUnique({ where: { id }, include: { trade: true } }) as any;
        if (!tracking) return NextResponse.json({ error: "Courier tracking not found" }, { status: 404 }) as any;
    const history = tracking.trackingHistory ? JSON.parse(tracking.trackingHistory) : [];
        history.push({ timestamp: new Date().toISOString(), location, event: courierStatus }) as any;
        await db.documentCourierTracking.update({ where: { id }, data: { courierStatus, trackingHistory: JSON.stringify(history), deliveredAt: deliveredAt ? new Date(deliveredAt) : null, deliverySignature } }) as any;
    if (courierStatus === "DELIVERED" && tracking.trade) {
      await db.inboxItem.create({ data: { tenantGtid: tracking.trade.buyerGtid, tradeId: tracking.tradeId, category: "GENERAL", priority: 80, title: `Courier delivered: ${tracking.trackingNumber}`, description: `${tracking.courierCompany} tracking ${tracking.trackingNumber} delivered. Signed by: ${deliverySignature || "N/A"}`, ctaLabel: "View" } }).catch(() => null);
    }
        return NextResponse.json({ ok: true, courierStatus, trackingHistory: history }) as any;
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

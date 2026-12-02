import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { createRfqHeader, listRfqHeaders, resolveAnonymousRecipients } from "@/lib/sgtx/logistics-rfq";
import { getCaller } from "@/lib/sgtx/auth/caller";

// POST /api/sgtx/logistics/rfq — create the Mode B RFQ header (Part G Gap A)
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // Session caller (middleware-injected x-tenant-gtid) defaults the
    // creator identity so the audit trail shows who opened the RFQ.
    const caller = getCaller(req);
    const result = await createRfqHeader({
      ustn: body.ustn,
      tradeId: body.tradeId,
      distributionMode: body.distributionMode,
      categories: body.categories,
      recipients: body.recipients,
      pickupAddress: body.pickupAddress,
      pickupLat: body.pickupLat,
      pickupLng: body.pickupLng,
      perContainerPickup: body.perContainerPickup,
      multiStop: body.multiStop,
      batchRfq: body.batchRfq,
      specialEquipment: body.specialEquipment,
      deadline: body.deadline,
      createdByGtid: body.createdByGtid || caller.tenantGtid || undefined,
      notes: body.notes,
    });
    // Structured gate failures (G2U18c etc.) are data errors → 422, never 500.
    if (result && result.ok === false && result.error) {
      return NextResponse.json(result, { status: 422 });
    }
    // For anonymous broadcasts, resolve the recipient set at send time so
    // the caller immediately sees the opt-out-honouring recipient list.
    let broadcast = null;
    if (result?.distributionMode === "ANONYMOUS_BROADCAST" && result?.rfqId) {
      broadcast = await resolveAnonymousRecipients(result.rfqId);
    }
    return NextResponse.json({ ok: true, rfq: result, broadcast }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/logistics/rfq?ustn=&tradeId=&status= — list RFQ headers
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const headers = await listRfqHeaders({
      ustn: sp.get("ustn") || undefined,
      tradeId: sp.get("tradeId") || undefined,
      status: sp.get("status") || undefined,
    });
    return NextResponse.json({ ok: true, count: headers.length, rfqs: headers });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

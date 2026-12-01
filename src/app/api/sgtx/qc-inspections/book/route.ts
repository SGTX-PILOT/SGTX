import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { freshDb as db } from "@/lib/db-fresh";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, qcGtid, inspectionType, inspectionDate, inspectionLocation } = _sjd1 as any;
    if (!ustn || !qcGtid || !inspectionType) return NextResponse.json({ error: "ustn, qcGtid, inspectionType required" }, { status: 400 });
    const trade = await db.trade.findUnique({ where: { ustn }, select: { id: true, buyerGtid: true, sellerGtid: true } });
    if (!trade) return NextResponse.json({ error: "Trade not found" }, { status: 404 });
    // AUDIT-QC FIX: Validate qcGtid refers to an existing tenant before the
    // create() call. Without this, a non-existent qcGtid triggers a raw
    // Prisma FK violation (Foreign key constraint violated) which leaks the
    // Prisma stack trace as the error message and returns 500. We pre-check
    // and return a clean 400 with an actionable message instead.
    const qcTenant = await db.tenant.findUnique({ where: { gtid: qcGtid }, select: { gtid: true, type: true } });
    if (!qcTenant) {
      return NextResponse.json(
        { error: `QC provider not found: ${qcGtid}. Provide the GTID of a registered QC tenant.` },
        { status: 400 },
      );
    }
    const inspection = await db.qcInspection.create({ data: { tradeId: trade.id, qcGtid, inspectionType, status: "SCHEDULED" } });
    await db.inboxItem.create({ data: { tenantGtid: qcGtid, tradeId: trade.id, category: "GENERAL", priority: 75, title: `Inspection scheduled: ${inspectionType}`, description: `${inspectionType} inspection for ${ustn}. Date: ${inspectionDate || "TBD"}. Location: ${inspectionLocation || "TBD"}`, ctaLabel: "Accept Inspection" } }).catch(() => null);
    return NextResponse.json({ ok: true, inspectionId: inspection.id, status: "SCHEDULED" });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}
export async function GET(req: NextRequest) {
  const ustn = req.nextUrl.searchParams.get("ustn");
  const qcGtid = req.nextUrl.searchParams.get("qcGtid");
  const where: any = {};
  if (ustn) { const t = await db.trade.findUnique({ where: { ustn }, select: { id: true } }); if (t) where.tradeId = t.id; }
  if (qcGtid) where.qcGtid = qcGtid;
  const inspections = await db.qcInspection.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
  return NextResponse.json({ ok: true, qcInspections: inspections, total: inspections.length });
}

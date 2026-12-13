import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { freshDb as db } from "@/lib/db-fresh";
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { verifiedBy } = _sjd1 as any;
    const doc = await db.document.findUnique({ where: { id }, include: { trade: true } });
    if (!doc) return NextResponse.json({ error: "Document not found" }, { status: 404 });
    await db.document.update({ where: { id }, data: { status: "VERIFIED", verifiedAt: new Date() } });
    if (doc.uploadedBy) await db.inboxItem.create({ data: { tenantGtid: doc.uploadedBy, tradeId: doc.tradeId, category: "GENERAL", priority: 70, title: `Document verified: ${doc.type}`, description: `${doc.title} verified by ${verifiedBy}`, ctaLabel: "View" } }).catch(() => null);
    return NextResponse.json({ ok: true, status: "VERIFIED" });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

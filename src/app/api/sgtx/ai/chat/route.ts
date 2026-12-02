import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { chatWithAssistant } from "@/lib/sgtx/ai/orchestrator";

// POST /api/sgtx/ai/chat  { tenant: GTID, message: string }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenant, message } = _sjd1 as any;
  if (!tenant || !message) return NextResponse.json({ error: "tenant + message required" }, { status: 400 });

  const [tenantRec, inbox, tradesB, tradesS] = await Promise.all([
    db.tenant.findUnique({ where: { gtid: tenant } }),
    db.inboxItem.findMany({ where: { tenantGtid: tenant, dismissed: false }, orderBy: { priority: "desc" }, take: 6 }),
    db.trade.findMany({ where: { buyerGtid: tenant }, take: 5, orderBy: { createdAt: "desc" } }),
    db.trade.findMany({ where: { sellerGtid: tenant }, take: 5, orderBy: { createdAt: "desc" } }),
  ]);
  const trades = [...tradesB, ...tradesS];

  const result = await chatWithAssistant(message, { tenant: tenantRec, trades, inbox });
  return NextResponse.json(result);
}

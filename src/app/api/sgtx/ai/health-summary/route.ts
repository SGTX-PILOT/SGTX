import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { generateHealthSummary } from "@/lib/sgtx/ai/orchestrator";
import { healthComponents } from "@/lib/sgtx/format";

// POST /api/sgtx/ai/health-summary  { ustn: string }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn } = _sjd1 as any;
  if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

  const trade = await db.trade.findUnique({
    where: { ustn },
    include: { documents: true, shipments: true, invoices: true, disputes: true, timeline: true, buyer: true, seller: true },
  });
  if (!trade) return NextResponse.json({ error: "trade not found" }, { status: 404 });

  const components = healthComponents(trade);
  const result = await generateHealthSummary(trade, components);
  return NextResponse.json({ ...result, components });
}

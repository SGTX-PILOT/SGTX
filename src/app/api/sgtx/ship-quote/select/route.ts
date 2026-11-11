import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";

// POST /api/sgtx/ship-quote/select — select (confirm) or reject a ship quote.
//   Body: { quoteId, decision?: "CONFIRM" | "REJECT" }
//   - CONFIRM (default): marks the quote as selected (commitment recorded).
//   - REJECT: deselects the quote (withdraws the line's commitment).
//   (Part 9 gap-fix: previously only supported CONFIRM; SHIP portal needs both.)
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { quoteId, decision } = _sjd1 as any;
  if (!quoteId) return NextResponse.json({ error: "quoteId required" }, { status: 400 });

  const selected = decision !== "REJECT";
  await db.shipQuote.update({ where: { id: quoteId }, data: { selected } });
  return NextResponse.json({ success: true, selected });
}

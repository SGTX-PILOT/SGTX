// 7.4 — ETA: submit e-Invoice, get UUID + QR
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { submitEtaInvoice } from "@/lib/sgtx/government";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, invoiceXml, invoiceNumber } = _sjd1 as any;
    if (!ustn || !invoiceXml || !invoiceNumber) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await submitEtaInvoice({ ustn, invoiceXml, invoiceNumber });
    if (!result.ok) return NextResponse.json({ error: result.reason, fallback: (result as any).fallback }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[government/eta]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}

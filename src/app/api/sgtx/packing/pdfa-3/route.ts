// 5.13 — PDF/A-3 Archival Format Generation
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { generatePdfA3Document } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { ustn, documentType, content } = _sjd1 as any;
    if (!ustn || !documentType || !content) return NextResponse.json({ error: "ustn, documentType, content required" }, { status: 400 });
    const result = generatePdfA3Document({ ustn, documentType, content });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/pdfa-3]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}

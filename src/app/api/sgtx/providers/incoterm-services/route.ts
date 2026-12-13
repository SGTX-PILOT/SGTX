// 9.7 — Incoterm-Based Service Filtering
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getIncotermServices, validateMandatoryServices } from "@/lib/sgtx/providers";

export async function GET(req: NextRequest) {
  const incoterm = req.nextUrl.searchParams.get("incoterm");
  if (!incoterm) return NextResponse.json({ error: "incoterm required" }, { status: 400 });
  const result = await getIncotermServices(incoterm);
  return NextResponse.json(result);
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { incoterm, acceptedQuotes } = _sjd1 as any;
    if (!incoterm || !Array.isArray(acceptedQuotes)) return NextResponse.json({ error: "incoterm and acceptedQuotes array required" }, { status: 400 });
    const result = await validateMandatoryServices({ incoterm, acceptedQuotes });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[providers/incoterm-services]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}

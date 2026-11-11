import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { runComplianceScreening } from "@/lib/sgtx/governor/constitutional-addons";

// POST /api/sgtx/compliance/screen  { tenantGtid, ustn?, counterpartyGtid? }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
  if (!body.tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
  const result = await runComplianceScreening(body);
  return NextResponse.json(result);
}

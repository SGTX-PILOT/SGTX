import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { generateTrustPassport } from "@/lib/sgtx/identity";

// POST /api/sgtx/trust-passport/generate  { tenantGtid }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenantGtid } = _sjd1 as any;
  if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
  const result = await generateTrustPassport(tenantGtid);
  return NextResponse.json(result);
}

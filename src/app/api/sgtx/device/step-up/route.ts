import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { performStepUpAuth } from "@/lib/sgtx/governor/constitutional-addons";

// POST /api/sgtx/device/step-up  { tenantGtid, deviceFingerprint, action, tradeValueUsd? }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
  const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;
  if (!body.tenantGtid || !body.action) return NextResponse.json({ error: "tenantGtid + action required" }, { status: 400 });
  const result = await performStepUpAuth(body);
  return NextResponse.json(result);
}

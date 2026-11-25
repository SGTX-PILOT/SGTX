import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { transitionLifecycle, type LifecycleState } from "@/lib/sgtx/identity";

// POST /api/sgtx/lifecycle/transition  { tenantGtid, toState, reason?, changedBy? }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.lifecycle.transition", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
  const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;
  if (!body.tenantGtid || !body.toState) return NextResponse.json({ error: "tenantGtid + toState required" }, { status: 400 });
  const result = await transitionLifecycle(body as any);
  return NextResponse.json(result);
}

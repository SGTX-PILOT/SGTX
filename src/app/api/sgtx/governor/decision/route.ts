import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { governorDecide } from "@/lib/sgtx/governor";

// POST /api/sgtx/governor/decision
// Body: { action, actorGtid, traderMode, resourceUstn, payload }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
  if (!body.action) return NextResponse.json({ error: "action required" }, { status: 400 });
  const result = await governorDecide(body);
  return NextResponse.json(result);
}

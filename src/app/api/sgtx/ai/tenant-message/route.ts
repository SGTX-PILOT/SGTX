import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { generateTenantMessage } from "@/lib/sgtx/ai/orchestrator";

// POST /api/sgtx/ai/tenant-message  { action, verdict, conditions: string[] }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { action, verdict, conditions } = _sjd1 as any;
  if (!action || !verdict) return NextResponse.json({ error: "action + verdict required" }, { status: 400 });
  const result = await generateTenantMessage(action, verdict, conditions || []);
  return NextResponse.json(result);
}

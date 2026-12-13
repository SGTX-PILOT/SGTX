import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { generateWhyItMatters } from "@/lib/sgtx/ai/orchestrator";

// POST /api/sgtx/ai/why-matters  { label: string, context: string }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { label, context } = _sjd1 as any;
  if (!label) return NextResponse.json({ error: "label required" }, { status: 400 });
  const result = await generateWhyItMatters({ label, context: context || "" });
  return NextResponse.json(result);
}

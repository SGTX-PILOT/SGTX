import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { enrollQes } from "@/lib/sgtx/governor/constitutional-addons";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { tenantGtid, tsp } = _sjd1 as any;
  if (!tenantGtid || !tsp) return NextResponse.json({ error: "tenantGtid + tsp required" }, { status: 400 });
  const result = await enrollQes(tenantGtid, tsp);
  return NextResponse.json(result);
}

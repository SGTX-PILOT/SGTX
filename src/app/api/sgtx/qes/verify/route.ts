import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { verifyQesSignature } from "@/lib/sgtx/governor/constitutional-addons";

export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
  const result = await verifyQesSignature(body as any, undefined as any);
  return NextResponse.json(result);
}

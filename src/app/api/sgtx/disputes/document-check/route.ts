import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { checkDocumentAuthenticity } from "@/lib/sgtx/dispute";

export async function POST(req: NextRequest) {
  try {
    const { disputeId } = await req.json();
    const result = await checkDocumentAuthenticity(disputeId);
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

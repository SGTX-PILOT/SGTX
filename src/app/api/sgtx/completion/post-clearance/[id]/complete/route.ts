// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §4 Post-Clearance — complete (any non-terminal → COMPLETED). Body: { notes }
// POST /api/sgtx/completion/post-clearance/[id]/complete
import { NextResponse } from "next/server";
import { completeAction } from "@/lib/sgtx/post-clearance";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const body = await req.json().catch(() => ({}));
    if (body && typeof body !== "object") {
      return NextResponse.json({ error: "invalid body" }, { status: 400 });
    }
    const action = await completeAction(id, body?.notes);
    return NextResponse.json({ action });
  } catch (err: any) {
    logger.error("[api/completion/post-clearance/[id]/complete] POST failed", {
      error: err?.message,
    });
    return NextResponse.json(
      { error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

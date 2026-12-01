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
    const msg = String(err?.message || "");
    logger.error("[api/completion/post-clearance/[id]/complete] POST failed", {
      error: msg,
    });
    // 404 for not-found cases; 400 for invalid-state; 500 only for genuine internal errors
    if (/not found|notfound|no row/i.test(msg)) {
      return NextResponse.json({ error: msg }, { status: 404 });
    }
    if (/invalid state|already completed|invalid transition|cannot complete/i.test(msg)) {
      return NextResponse.json({ error: msg }, { status: 400 });
    }
    return NextResponse.json(
      { error: msg || "internal error" },
      { status: 500 },
    );
  }
}

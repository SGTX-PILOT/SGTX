// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// §3 Returns — complete (PROCESSED → COMPLETED). No body.
// POST /api/sgtx/completion/returns/[id]/complete
import { NextResponse } from "next/server";
import { completeReturn } from "@/lib/sgtx/returns";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const record = await completeReturn(id);
    return NextResponse.json({ return: record });
  } catch (err: any) {
    const msg = String(err?.message || "");
    logger.error("[api/completion/returns/[id]/complete] POST failed", {
      error: msg,
    });
    // 404 for not-found; 400 for invalid-state; 500 only for genuine internal errors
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

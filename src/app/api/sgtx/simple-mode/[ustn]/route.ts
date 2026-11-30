// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { getWorkflowState, SimpleModeError } from "@/lib/sgtx/simple-mode/engine";
import { getSimpleCaller, checkRateLimit, SIMPLE_MODE_HEADERS } from "@/lib/sgtx/simple-mode/api-helpers";

export const dynamic = "force-dynamic";

// GET /api/sgtx/simple-mode/[ustn]
// Full workflow state for one trade: steps, documents, parties, events and the
// caller's pending action. 404 when no workflow exists yet (start one first).

export async function GET(req: NextRequest, ctx: { params: Promise<{ ustn: string }> }) {
  try {
    const { ustn } = await ctx.params;
    const callerGtid = getSimpleCaller(req);
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: SIMPLE_MODE_HEADERS });
    }
    const rl = checkRateLimit(callerGtid);
    if (!rl.allowed) {
      return NextResponse.json({ error: "RATE_LIMIT_EXCEEDED", retry_after_seconds: rl.retryAfterSec }, { status: 429, headers: SIMPLE_MODE_HEADERS });
    }

    const state = await getWorkflowState(ustn, callerGtid);
    return NextResponse.json(state, { headers: SIMPLE_MODE_HEADERS });
  } catch (e: any) {
    if (e instanceof SimpleModeError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: e.status, headers: SIMPLE_MODE_HEADERS });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}

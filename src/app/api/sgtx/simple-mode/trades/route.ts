// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { listSimpleTrades } from "@/lib/sgtx/simple-mode/engine";
import { getSimpleCaller, checkRateLimit, SIMPLE_MODE_HEADERS } from "@/lib/sgtx/simple-mode/api-helpers";

export const dynamic = "force-dynamic";

// GET /api/sgtx/simple-mode/trades
// Trades visible to the caller (as buyer, seller, or assigned execution party)
// with their Simple Mode workflow state — powers the Simple Mode launcher.

export async function GET(req: NextRequest) {
  try {
    const callerGtid = getSimpleCaller(req);
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: SIMPLE_MODE_HEADERS });
    }
    const rl = checkRateLimit(callerGtid);
    if (!rl.allowed) {
      return NextResponse.json({ error: "RATE_LIMIT_EXCEEDED", retry_after_seconds: rl.retryAfterSec }, { status: 429, headers: SIMPLE_MODE_HEADERS });
    }

    const trades = await listSimpleTrades(callerGtid);
    return NextResponse.json(
      {
        caller: { gtid: callerGtid },
        count: trades.length,
        trades,
      },
      { headers: SIMPLE_MODE_HEADERS },
    );
  } catch (e: any) {
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}

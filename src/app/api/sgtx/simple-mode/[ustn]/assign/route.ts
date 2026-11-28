// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { assignParty, getWorkflowState, SimpleModeError } from "@/lib/sgtx/simple-mode/engine";
import { getSimpleCaller, checkRateLimit, SIMPLE_MODE_HEADERS } from "@/lib/sgtx/simple-mode/api-helpers";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// POST /api/sgtx/simple-mode/[ustn]/assign
// Buyer/seller assigns (or unassigns) an execution party.
//   body: { field: "brokerGtid"|"logisticsGtid"|"truckingGtid", gtid: string|null }
// GET  — list candidate tenants (CBR brokers + LSP logistics) for the pickers.

export async function GET(req: NextRequest, ctx: { params: Promise<{ ustn: string }> }) {
  try {
    const { ustn } = await ctx.params;
    const callerGtid = getSimpleCaller(req);
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401, headers: SIMPLE_MODE_HEADERS });
    }
    const [brokers, lsps] = await Promise.all([
      db.tenant.findMany({
        where: { type: "CBR", lifecycleState: { not: "SUSPENDED" } },
        select: { gtid: true, legalName: true, country: true, trustScore: true },
        take: 50,
        orderBy: { trustScore: "desc" },
      }),
      db.tenant.findMany({
        where: { type: "LSP", lifecycleState: { not: "SUSPENDED" } },
        select: { gtid: true, legalName: true, country: true, trustScore: true },
        take: 50,
        orderBy: { trustScore: "desc" },
      }),
    ]);
    return NextResponse.json({ brokers, logisticsProviders: lsps }, { headers: SIMPLE_MODE_HEADERS });
  } catch (e: any) {
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}

export async function POST(req: NextRequest, ctx: { params: Promise<{ ustn: string }> }) {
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

    const body = await req.json().catch(() => ({}));
    const field = body?.field;
    const gtid = typeof body?.gtid === "string" && body.gtid.trim() ? body.gtid.trim() : null;
    if (field !== "brokerGtid" && field !== "logisticsGtid" && field !== "truckingGtid") {
      return NextResponse.json({ error: "BAD_FIELD", message: "field must be brokerGtid, logisticsGtid or truckingGtid" }, { status: 400, headers: SIMPLE_MODE_HEADERS });
    }

    await assignParty({ gtid: callerGtid }, ustn, field, gtid);
    const state = await getWorkflowState(ustn, callerGtid);
    return NextResponse.json({ ok: true, state }, { headers: SIMPLE_MODE_HEADERS });
  } catch (e: any) {
    if (e instanceof SimpleModeError) {
      return NextResponse.json({ error: e.code, message: e.message }, { status: e.status, headers: SIMPLE_MODE_HEADERS });
    }
    return NextResponse.json({ error: "INTERNAL_ERROR", message: e?.message }, { status: 500, headers: SIMPLE_MODE_HEADERS });
  }
}

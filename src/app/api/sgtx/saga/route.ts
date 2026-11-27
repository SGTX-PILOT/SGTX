// ═══════════════════════════════════════════════════════════════════════════
// SGTX — Saga Compensating Actions API (N4, Innovation Cycle 2)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/saga
//   → saga registry (metadata) + recent saga runs + ledger statistics
//
// GET  /api/sgtx/saga?ustn=SGTX-…
//   → the full saga journal (all sagas, all steps) for one trade
//
// POST /api/sgtx/saga  body: { action: "run", ustn, sagaName,
//      triggerEventId?, context? }
//   → executes the saga (idempotent — re-runs skip already-executed steps,
//     retry FAILED steps, and never duplicate the spine event). context is a
//     JSON object handed to the steps (e.g. the cold-chain breach's
//     temperature/threshold/severity).
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import {
  sagaRegistryView,
  runSaga,
  sagaStats,
  recentSagas,
  sagasForTrade,
} from "@/lib/sgtx/saga";
import { getCaller } from "@/lib/sgtx/auth/caller";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const runs = await sagasForTrade(ustn.trim());
      return NextResponse.json({
        ok: true,
        ustn: ustn.trim(),
        registry: sagaRegistryView(),
        runs,
      });
    }

    const [stats, recent] = await Promise.all([sagaStats(), recentSagas(10)]);
    return NextResponse.json({
      ok: true,
      registry: sagaRegistryView(),
      stats,
      recent,
    });
  } catch (e: any) {
    logger.error("[api/saga] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });

    const action = body?.action;
    if (action !== "run") {
      return NextResponse.json({ error: 'action must be "run"' }, { status: 400 });
    }

    const ustn = String(body?.ustn || "").trim();
    const sagaName = String(body?.sagaName || "").trim();
    if (!ustn || !sagaName) {
      return NextResponse.json({ error: "ustn and sagaName required" }, { status: 400 });
    }

    let triggerEventId: string | null = null;
    if (body?.triggerEventId !== undefined && body?.triggerEventId !== null) {
      triggerEventId = String(body.triggerEventId).trim();
      if (triggerEventId === "") triggerEventId = null;
    }

    let context: Record<string, unknown> | null = null;
    if (body?.context !== undefined && body?.context !== null) {
      if (typeof body.context !== "object" || Array.isArray(body.context)) {
        return NextResponse.json(
          { error: "context must be a JSON object (e.g. { temperature, threshold, severity })" },
          { status: 400 },
        );
      }
      context = body.context as Record<string, unknown>;
    }

    let contextJson: string | null = null;
    if (body?.contextJson !== undefined && body?.contextJson !== null) {
      if (typeof body.contextJson !== "string") {
        return NextResponse.json({ error: "contextJson must be a JSON string" }, { status: 400 });
      }
      contextJson = body.contextJson;
    }

    // Actor attribution: the middleware injects the verified identity
    // headers (x-tenant-gtid) — best effort for spine actor + inbox CTA.
    const caller = getCaller(req);

    const result = await runSaga({
      ustn,
      sagaName,
      triggerEventId,
      contextJson,
      context,
      actorGtid: caller.tenantGtid,
    });

    return NextResponse.json({ ok: true, ...result });
  } catch (e: any) {
    logger.error("[api/saga] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

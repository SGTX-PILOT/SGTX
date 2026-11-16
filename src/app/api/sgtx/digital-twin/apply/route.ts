import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { acknowledgeScenario, applyScenario } from "@/lib/sgtx/digital-twin";

// POST /api/sgtx/digital-twin/apply — Acknowledge or apply a scenario.
// Per blueprint 3.19.4, "Apply Recommendation" is a one-click action.
// This endpoint records the acknowledgment/application — the actual domain
// action (e.g., creating a hedging instrument, switching corridor) is performed
// by the relevant domain endpoint called separately by the frontend.
//
// Body: { scenario_id, action: "acknowledge" | "apply" }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.digital-twin.apply", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { scenario_id, action } = body;
    if (!scenario_id || !action) {
      return NextResponse.json({ error: "scenario_id and action required" }, { status: 400 });
    }
    if (action !== "acknowledge" && action !== "apply") {
      return NextResponse.json(
        { error: "action must be 'acknowledge' or 'apply'" },
        { status: 400 },
      );
    }

    // Verify the scenario exists
    const scenario = await db.tradeDigitalTwinScenario.findUnique({
      where: { id: scenario_id },
    });
    if (!scenario) return NextResponse.json({ error: "Scenario not found" }, { status: 404 });

    if (action === "acknowledge") {
      const result = await acknowledgeScenario(scenario_id);
      return NextResponse.json({ ok: result.ok, action, scenario_id, status: result.status, acknowledged: result.ok });
    } else {
      const result = await applyScenario(scenario_id);
      return NextResponse.json({
        ok: result.ok,
        action,
        scenario_id: result.scenarioId,
        status: result.status,
        applied_at: result.appliedAt,
      });
    }
  } catch (e: any) {
    logger.error("[digital-twin/apply] error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

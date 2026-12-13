import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { logger } from "@/lib/sgtx/logger";
import { simulateScenario, SCENARIO_TYPES, type ScenarioType } from "@/lib/sgtx/digital-twin";

// POST /api/sgtx/digital-twin/simulate — Run a Trade Digital Twin scenario.
// Per blueprint 3.19, this is ADVISORY ONLY — it never blocks or executes trades.
//
// Body: {
//   scenario_type: one of 11 types (TARIFF | CURRENCY | REGULATORY | LOGISTICS |
//                 FINANCING | SANCTIONS | SUPPLY | FUEL | DEMAND | ESG_CARBON |
//                 FORCE_MAJEURE),
//   tenant_gtid: string,
//   ustn?: string,            // optional single-trade scope
//   parameters: { ... }       // scenario-specific input params
// }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.digital-twin.simulate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { scenario_type, tenant_gtid, ustn, parameters } = body;

    if (!scenario_type || !tenant_gtid || !parameters) {
      return NextResponse.json(
        { error: "scenario_type, tenant_gtid, and parameters are required" },
        { status: 400 },
      );
    }
    // Derive valid types from the canonical SCENARIO_TYPES catalog so this
    // list never drifts from the lib again.
    const validTypes: ScenarioType[] = SCENARIO_TYPES.map((s) => s.type);
    if (!validTypes.includes(scenario_type)) {
      return NextResponse.json(
        { error: `scenario_type must be one of: ${validTypes.join(", ")}` },
        { status: 400 },
      );
    }

    const result = await simulateScenario({
      scenarioType: scenario_type,
      tenantGtid: tenant_gtid,
      ustn: ustn || undefined,
      parameters,
    });

    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[digital-twin/simulate] error:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/digital-twin/simulate — Returns the 5 supported scenario types
// with their input parameter schemas. Used by the frontend "Scenario Analysis"
// button to render the scenario picker.
export async function GET() {
  return NextResponse.json({
    scenario_types: SCENARIO_TYPES,
    disclaimer: "Advisory only — not a guarantee. Trade Digital Twin never blocks or executes trades.",
    documentation: "POST to /api/sgtx/digital-twin/simulate with { scenario_type, tenant_gtid, parameters } to run a simulation.",
  });
}

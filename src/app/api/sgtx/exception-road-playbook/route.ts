// SGTX — §16 ROAD exception playbooks API (read-only reference).
// GET /api/sgtx/exception-road-playbook
//   → all 17 scenario-specific road exception playbooks.
// GET /api/sgtx/exception-road-playbook?scenario=road_reefer_failure
//   → single playbook + the normalized canonical code (404 when unknown).
import { NextRequest, NextResponse } from "next/server";
import {
  ROAD_EXCEPTION_PLAYBOOKS,
  ROAD_EXCEPTION_INCIDENT_TYPES,
  normalizeRoadScenarioCode,
  getRoadPlaybook,
} from "@/lib/sgtx/exception-engine";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

// GET — full catalogue, or a single playbook by (tolerantly normalized) scenario.
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const scenario = sp.get("scenario");
    if (scenario) {
      const normalized = normalizeRoadScenarioCode(scenario);
      const playbook = getRoadPlaybook(scenario);
      if (!normalized || !playbook) {
        return NextResponse.json(
          {
            ok: false,
            error: `unknown road exception scenario: ${scenario}`,
            knownScenarios: ROAD_EXCEPTION_INCIDENT_TYPES,
          },
          { status: 404 },
        );
      }
      return NextResponse.json({
        ok: true,
        scenario,
        normalized,
        playbook,
      });
    }
    return NextResponse.json({
      ok: true,
      count: ROAD_EXCEPTION_INCIDENT_TYPES.length,
      incidentTypes: ROAD_EXCEPTION_INCIDENT_TYPES,
      playbooks: ROAD_EXCEPTION_INCIDENT_TYPES.map((code) => ROAD_EXCEPTION_PLAYBOOKS[code]),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[api/exception-road-playbook] GET failed", { error: message });
    return NextResponse.json({ ok: false, error: message || "internal error" }, { status: 500 });
  }
}

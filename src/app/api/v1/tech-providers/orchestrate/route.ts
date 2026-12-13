// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { planOrchestration, getScenario, type TransportMode } from "@/lib/sgtx/tech-providers/orchestrator";

export const dynamic = "force-dynamic";

// POST /api/v1/tech-providers/orchestrate — Jurisdiction-aware plan (NO execution).
//
// Body:
//   { scenarioKey: "EG-CITRUS-SEA-FCL" }
//   — or —
//   { custom: { origin: "ES", destination: "EG", mode: "SEA_FCL", financing?: boolean,
//               commodity?: string, viewerRole?: string } }
//
// Returns the OrchestrationPlan: every canonical workflow step mapped to its
// governing jurisdiction, executing portal and selected provider (with the
// legal reasoning for the selection). This is the "how they work together"
// answer in machine form — the same plan drives the POC run and, later, the
// production integration.

const VALID_MODES = ["SEA_FCL", "SEA_LCL", "AIR", "LAND", "RAIL", "MULTIMODAL"];

export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  let input;
  let scenarioTitle = null;

  if (body?.scenarioKey) {
    const scenario = getScenario(String(body.scenarioKey));
    if (!scenario) {
      return NextResponse.json({ error: `Unknown scenario: ${body.scenarioKey}` }, { status: 404 });
    }
    scenarioTitle = scenario.title;
    input = {
      origin: scenario.origin,
      destination: scenario.destination,
      mode: scenario.mode,
      financing: scenario.financing,
      commodity: scenario.commodity,
      viewerRole: scenario.viewerRole,
    };
  } else if (body?.custom) {
    const c = body.custom;
    if (!/^[A-Za-z]{2}$/.test(String(c.origin ?? "")) || !/^[A-Za-z]{2}$/.test(String(c.destination ?? ""))) {
      return NextResponse.json(
        { error: "custom.origin and custom.destination must be 2-letter ISO country codes" },
        { status: 400 },
      );
    }
    const mode = String(c.mode ?? "SEA_FCL").toUpperCase();
    if (!VALID_MODES.includes(mode)) {
      return NextResponse.json({ error: `custom.mode must be one of ${VALID_MODES.join(", ")}` }, { status: 400 });
    }
    input = {
      origin: String(c.origin).toUpperCase(),
      destination: String(c.destination).toUpperCase(),
      mode: mode as TransportMode,
      financing: Boolean(c.financing),
      commodity: String(c.commodity ?? "General cargo"),
      viewerRole: String(c.viewerRole ?? "admin"),
    };
  } else {
    return NextResponse.json(
      { error: "Provide scenarioKey or { custom: { origin, destination, mode } }" },
      { status: 400 },
    );
  }

  const plan = planOrchestration(input);
  return NextResponse.json({ ok: true, scenarioTitle, plan });
}

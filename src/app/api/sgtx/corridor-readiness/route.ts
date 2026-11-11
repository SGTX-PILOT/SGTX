import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  evaluateCorridorReadiness,
  recordReadinessEvidence,
  activateCorridor,
  listCorridors,
  CORRIDOR_MODES,
  type CorridorMode,
} from "@/lib/sgtx/jurisdiction-pack";

export const dynamic = "force-dynamic";

// GET /api/sgtx/corridor-readiness — list corridors, or evaluate readiness:
//   ?originPackId=..&destinationPackId=..&mode=OCEAN[&commodityClasses=a,b]
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const origin = sp.get("originPackId");
    const destination = sp.get("destinationPackId");
    const mode = (sp.get("mode") || "").toUpperCase() as CorridorMode;
    if (origin && destination && mode) {
      if (!CORRIDOR_MODES.includes(mode)) {
        return NextResponse.json({ ok: false, error: "INVALID_MODE", reason: `mode must be one of ${CORRIDOR_MODES.join(", ")}.` }, { status: 422 });
      }
      const commodityClasses = sp.get("commodityClasses")?.split(",").map((s) => s.trim()).filter(Boolean);
      const evaluation = await evaluateCorridorReadiness({ originPackId: origin, destinationPackId: destination, mode, commodityClasses });
      return NextResponse.json(evaluation);
    }
    const corridors = await listCorridors(sp.get("state") ?? undefined);
    return NextResponse.json({ ok: true, count: corridors.length, corridors, modes: CORRIDOR_MODES });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST /api/sgtx/corridor-readiness — record evidence OR activate:
//   { action: "EVIDENCE", corridorId, originPackId, destinationPackId, mode, itemKey, evidence }
//   { action: "ACTIVATE", originPackId, destinationPackId, mode, commodityClasses?, approvers: [..] }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const action = String(body.action || "").toUpperCase();
    const mode = String(body.mode || "").toUpperCase() as CorridorMode;

    if (action === "EVIDENCE") {
      if (!CORRIDOR_MODES.includes(mode)) {
        return NextResponse.json({ ok: false, error: "INVALID_MODE", reason: `mode must be one of ${CORRIDOR_MODES.join(", ")}.` }, { status: 422 });
      }
      const result = await recordReadinessEvidence({
        corridorId: String(body.corridorId || ""),
        originPackId: String(body.originPackId || ""),
        destinationPackId: String(body.destinationPackId || ""),
        mode,
        itemKey: String(body.itemKey || ""),
        evidence: String(body.evidence || ""),
      });
      if (result && result.ok === false) return NextResponse.json(result, { status: 422 });
      return NextResponse.json(result, { status: 201 });
    }

    if (action === "ACTIVATE") {
      if (!CORRIDOR_MODES.includes(mode)) {
        return NextResponse.json({ ok: false, error: "INVALID_MODE", reason: `mode must be one of ${CORRIDOR_MODES.join(", ")}.` }, { status: 422 });
      }
      const result = await activateCorridor({
        originPackId: String(body.originPackId || ""),
        destinationPackId: String(body.destinationPackId || ""),
        mode,
        commodityClasses: Array.isArray(body.commodityClasses) ? body.commodityClasses : undefined,
        approvers: body.approvers,
      });
      if (result && result.ok === false) return NextResponse.json(result, { status: 422 });
      return NextResponse.json(result, { status: 200 });
    }

    return NextResponse.json({ ok: false, error: "UNKNOWN_ACTION", reason: "action must be EVIDENCE or ACTIVATE." }, { status: 422 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  recordRouteActual,
  computeRouteCorrectionFactor,
  applyRouteCorrection,
  laneKeyFor,
} from "@/lib/sgtx/route-correction";

export const dynamic = "force-dynamic";

// POST /api/sgtx/logistics/route-correction — v6.3 "learned route-correction
// factors": record one planned-vs-actual observation on a lane. The raw
// learning input — never changes any live estimate by itself.
//
// Body:
//   { origin, destination, mode?, ustn?, plannedHours, actualHours,
//     plannedCost?, actualCost? }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const result = await recordRouteActual({
      origin: body.origin,
      destination: body.destination,
      mode: body.mode,
      ustn: body.ustn,
      plannedHours: Number(body.plannedHours),
      actualHours: Number(body.actualHours),
      plannedCost: body.plannedCost != null ? Number(body.plannedCost) : undefined,
      actualCost: body.actualCost != null ? Number(body.actualCost) : undefined,
    });
    if (result && result.ok === false && result.error) {
      return NextResponse.json(result, { status: 422 });
    }
    return NextResponse.json({ ok: true, observation: result }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/logistics/route-correction?origin=&destination=&plannedHours=
//   → learned factor + (when plannedHours given) the corrected estimate with
//     its provenance. Advisory only — the planned value stays authoritative.
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const origin = sp.get("origin");
    const destination = sp.get("destination");
    if (!origin || !destination) {
      return NextResponse.json(
        { error: "origin and destination query params are required" },
        { status: 400 },
      );
    }
    const laneKey = laneKeyFor(origin, destination);
    const plannedHours = sp.get("plannedHours");
    // AUDIT FIX (2026-11-10 s3): a caller that supplies a non-positive or
    // non-finite plannedHours is malformed — reject honestly with 422
    // instead of silently falling through to the factor-only branch
    // (silent-ignore hides caller bugs and drifts from the documented
    // "planned=0 → 422" behaviour in the workflow gap matrix row 2.16).
    if (plannedHours != null && !(Number.isFinite(Number(plannedHours)) && Number(plannedHours) > 0)) {
      return NextResponse.json(
        {
          ok: false,
          error: "INVALID_PLANNED_HOURS",
          reason: "plannedHours, when supplied, must be a positive finite number.",
        },
        { status: 422 },
      );
    }
    if (plannedHours != null) {
      const corrected = await applyRouteCorrection(laneKey, Number(plannedHours));
      return NextResponse.json({ ok: true, laneKey, ...corrected });
    }
    const factor = await computeRouteCorrectionFactor(laneKey);
    return NextResponse.json({ ok: true, laneKey, ...factor });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

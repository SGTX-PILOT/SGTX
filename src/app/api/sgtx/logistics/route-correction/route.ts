import { NextRequest, NextResponse } from "next/server";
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
    const body = await req.json();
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
    if (plannedHours != null && Number.isFinite(Number(plannedHours)) && Number(plannedHours) > 0) {
      const corrected = await applyRouteCorrection(laneKey, Number(plannedHours));
      return NextResponse.json({ ok: true, laneKey, ...corrected });
    }
    const factor = await computeRouteCorrectionFactor(laneKey);
    return NextResponse.json({ ok: true, laneKey, ...factor });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

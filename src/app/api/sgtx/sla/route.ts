import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { mapDomainError, missingRequiredField } from "@/lib/sgtx/http-error-map";

// GET /api/sgtx/sla — SLA metrics dashboard (blueprint Part 25)
export async function GET(req: NextRequest) {
  const window = req.nextUrl.searchParams.get("window") || "24h";
  const metrics = await db.slaMetric.findMany({
    where: { uptimeWindow: window },
    orderBy: { measuredAt: "desc" },
    take: 50,
  });
  const credits = await db.slaMetric.count({ where: { availabilityPct: { lt: 99.9 } } });
  return NextResponse.json({ metrics, creditsEligible: credits, window });
}

// POST /api/sgtx/sla — Record SLA metric (internal/admin)
// SESSION-12 FIX: an empty body previously reached the Prisma create with
// undefined required fields → invalid invocation → 500. Honest 400 first.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const missing = missingRequiredField(body, ["component", "availabilityPct"]);
    if (missing) return NextResponse.json({ ok: false, error: `${missing} is required` }, { status: 400 });
    if (typeof body.availabilityPct !== "number" || body.availabilityPct < 0 || body.availabilityPct > 100) {
      return NextResponse.json({ ok: false, error: "availabilityPct must be a number 0-100" }, { status: 400 });
    }
    const govResult = await requireGovernor(req, {
      action: "sgtx.sla.record",
      actorGtid: body?.actorGtid || body?.signerGtid,
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;
    const metric = await db.slaMetric.create({
      data: {
        component: body.component,
        availabilityPct: body.availabilityPct,
        p95LatencyMs: typeof body.p95LatencyMs === "number" ? body.p95LatencyMs : null,
        errorRatePct: typeof body.errorRatePct === "number" ? body.errorRatePct : null,
        uptimeWindow: body.uptimeWindow || "24h",
      },
    });
    // Create status page event if availability drops below threshold
    if (body.availabilityPct < 99.5) {
      await db.statusPageEvent.create({
        data: {
          component: body.component,
          status: body.availabilityPct < 95 ? "major_outage" : "degraded",
          message: `${body.component} availability at ${body.availabilityPct}% (${body.uptimeWindow || "24h"})`,
        },
      });
    }
    return NextResponse.json({ ok: true, metric });
  } catch (err: any) {
    const __mapped = mapDomainError(err);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

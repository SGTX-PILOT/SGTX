// POST /api/sgtx/reefer-power/calculate — Pure calculation endpoint.
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Runs `calculateReeferPower()` and returns the breakdown WITHOUT persisting.
// Useful for previewing cost before committing to a tracking record.
//
// Body:
//   {
//     containerNumber,
//     powerStartAt (ISO), powerEndAt? (ISO),
//     applicableTariff,             // per-day rate
//     monitoringCharge?,
//     additionalCharges?,
//     asOf? (ISO)                   // default now — for live accrual projection
//   }
//
// Response:
//   { ok, calc: { containerNumber, chargeableHours, chargeableDays, totalAmount, status, ... } }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { calculateReeferPower } from "@/lib/sgtx/reefer-power";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.reefer-power.calculate", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const {
      containerNumber,
      powerStartAt,
      powerEndAt,
      applicableTariff,
      monitoringCharge,
      additionalCharges,
      asOf,
    } = body || {};

    // Validate required fields
    const missing: string[] = [];
    if (!containerNumber) missing.push("containerNumber");
    if (!powerStartAt) missing.push("powerStartAt");
    if (typeof applicableTariff !== "number" || applicableTariff < 0) missing.push("applicableTariff");
    if (missing.length > 0) {
      return NextResponse.json(
        { error: `Missing required fields: ${missing.join(", ")}` },
        { status: 400 },
      );
    }

    const startDate = new Date(powerStartAt);
    if (isNaN(startDate.getTime())) {
      return NextResponse.json({ error: "Invalid powerStartAt" }, { status: 400 });
    }
    let endDate: Date | null = null;
    if (powerEndAt) {
      endDate = new Date(powerEndAt);
      if (isNaN(endDate.getTime())) {
        return NextResponse.json({ error: "Invalid powerEndAt" }, { status: 400 });
      }
    }

    const calc = calculateReeferPower({
      containerNumber,
      powerStartAt: startDate,
      powerEndAt: endDate,
      applicableTariff,
      monitoringCharge,
      additionalCharges,
      asOf,
    });

    return NextResponse.json({ ok: true, calc });
  } catch (e: any) {
    logger.error("[reefer-power/calculate] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

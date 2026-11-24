// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// DCSA Commercial Schedules API
import { NextRequest, NextResponse } from "next/server";
import { createCommercialSchedule, getCommercialSchedules } from "@/lib/sgtx/dcsa";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const filters: any = {};
    const carrierGtid = searchParams.get("carrierGtid");
    const polUnlocode = searchParams.get("polUnlocode");
    const podUnlocode = searchParams.get("podUnlocode");
    const scheduleStatus = searchParams.get("scheduleStatus");
    if (carrierGtid) filters.carrierGtid = carrierGtid;
    if (polUnlocode) filters.polUnlocode = polUnlocode;
    if (podUnlocode) filters.podUnlocode = podUnlocode;
    if (scheduleStatus) filters.scheduleStatus = scheduleStatus;
    const schedules = await getCommercialSchedules(filters);
    return NextResponse.json({ ok: true, schedules });
  } catch (err: any) {
    logger.error("[api/dcsa/schedules] GET failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.dcsa.schedules", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const idor = requireSameTenant(req, body?.carrierGtid); if (idor) return idor;
    const schedule = await createCommercialSchedule(body);
    return NextResponse.json({ ok: true, schedule });
  } catch (err: any) {
    logger.error("[api/dcsa/schedules] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

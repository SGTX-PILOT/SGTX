// @ts-nocheck
// POST /api/sgtx/driver-qualification — §12 driver/vehicle qualification check
// Body: DriverQualificationInput (+ optional ustn / corridorId / dispatchId /
// paymentAssurance { creditStanding, creditLimitUsd, outstandingUsd,
// plannedCostUsd }). Evaluates the §12 rules, persists a
// DriverQualificationCheck row (DQC-YYYYMMDD-NNNNN) and returns
// { checkRef, passed, failures, checks } (+ warnings / paymentAssurance).
//
// Auth: `x-tenant-gtid` header, injected by the middleware after JWT
// verification (mirrors /api/sgtx/logistics-intelligence). POST mutations
// additionally pass the middleware CSRF gate (X-CSRF-Token echoes the JWT
// csrf claim). 401 without a token is the expected behaviour.
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  runDriverQualificationCheck,
  listDriverQualificationChecks,
} from "@/lib/sgtx/driver-qualification";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) {
      return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    }
    const body = _sjd1 as any;
    if (!body?.driverId || !body?.licenceNumber || !body?.licenceExpiry) {
      return NextResponse.json(
        {
          ok: false,
          error: "MISSING_REQUIRED_FIELDS",
          reason: "driverId, licenceNumber and licenceExpiry are required (§12 driver qualification).",
        },
        { status: 422 },
      );
    }
    const result = await runDriverQualificationCheck(
      {
        driverId: String(body.driverId),
        driverName: body.driverName ? String(body.driverName) : undefined,
        licenceNumber: String(body.licenceNumber),
        licenceExpiry: body.licenceExpiry,
        visaCountry: body.visaCountry ? String(body.visaCountry) : undefined,
        visaValidUntil: body.visaValidUntil,
        borderCrossings: Array.isArray(body.borderCrossings) ? body.borderCrossings : undefined,
        dgCertificateNumber: body.dgCertificateNumber
          ? String(body.dgCertificateNumber)
          : undefined,
        dgCertificateValidUntil: body.dgCertificateValidUntil,
        cargoIsDangerousGoods:
          body.cargoIsDangerousGoods != null ? Boolean(body.cargoIsDangerousGoods) : undefined,
        medicalValidUntil: body.medicalValidUntil,
        hoursDrivenInPeriod:
          body.hoursDrivenInPeriod != null ? Number(body.hoursDrivenInPeriod) : undefined,
        restHoursTaken: body.restHoursTaken != null ? Number(body.restHoursTaken) : undefined,
        periodHours: body.periodHours != null ? Number(body.periodHours) : undefined,
        plannedLegHours: body.plannedLegHours != null ? Number(body.plannedLegHours) : undefined,
        vehicleId: body.vehicleId ? String(body.vehicleId) : undefined,
        reeferTrailer: body.reeferTrailer != null ? Boolean(body.reeferTrailer) : undefined,
        reeferPtiDone: body.reeferPtiDone != null ? Boolean(body.reeferPtiDone) : undefined,
      },
      {
        ustn: body.ustn ? String(body.ustn) : undefined,
        corridorId: body.corridorId ? String(body.corridorId) : undefined,
        dispatchId: body.dispatchId ? String(body.dispatchId) : undefined,
        paymentAssurance: body.paymentAssurance ?? undefined,
      },
    );
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.code, reason: result.reason },
        { status: 422 },
      );
    }
    logger.info("[api/driver-qualification] check recorded", {
      checkRef: result.checkRef,
      driverId: body.driverId,
      callerGtid,
    });
    return NextResponse.json(
      {
        ok: true,
        checkRef: result.checkRef,
        passed: result.result.passed,
        failures: result.result.failures,
        warnings: result.result.warnings,
        failuresDetailed: result.result.failuresDetailed,
        checks: result.result.checks,
        paymentAssurance: result.paymentAssurance,
        check: result.check,
      },
      { status: 201 },
    );
  } catch (e: any) {
    logger.error("[api/driver-qualification] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

// GET /api/sgtx/driver-qualification?driverId=&ustn=&limit=
// — latest §12 checks for a driver (newest first).
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const sp = req.nextUrl.searchParams;
    const driverId = sp.get("driverId");
    if (!driverId) {
      return NextResponse.json(
        { ok: false, error: "driverId query parameter is required" },
        { status: 400 },
      );
    }
    const checks = await listDriverQualificationChecks({
      driverId,
      ustn: sp.get("ustn") || undefined,
      limit: sp.get("limit") ? Number(sp.get("limit")) : undefined,
    });
    return NextResponse.json({ ok: true, count: checks.length, driverId, checks });
  } catch (e: any) {
    logger.error("[api/driver-qualification] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

// SGTX — LSP Dispatch Planner: driver registry management (Art 46 RoadDriver).
//
// GET  /api/sgtx/dispatch/driver?owner=<gtid>       → list drivers
// POST /api/sgtx/dispatch/driver
//        { ownerGtid, fullName, licenseNumber?, licenseValidUntil?,
//          passportNumber?, dgAuthorization?, internationalLicense? }
//      → creates a RoadDriver row (previously the planner showed a hardcoded
//        DEMO_DRIVERS list with no persistence at all).
import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

function optionalDate(v: unknown): Date | null {
  if (typeof v !== "string" || !v.trim()) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

export async function GET(req: NextRequest) {
  try {
    const owner = req.nextUrl.searchParams.get("owner") || "";
    if (!owner) {
      return NextResponse.json({ ok: false, error: "owner query param required" }, { status: 400 });
    }
    const drivers = await db.roadDriver.findMany({
      where: { ownerGtid: owner },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ ok: true, drivers });
  } catch (e: any) {
    logger.error("[dispatch/driver] GET failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: body, error: jsonErr } = await safeJsonBody(req);
    if (jsonErr) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const ownerGtid = String(body?.ownerGtid || "");
    const idor = requireSameTenant(req, ownerGtid); if (idor) return idor;
    const fullName = String(body?.fullName || "").trim();
    if (!ownerGtid || !fullName) {
      return NextResponse.json({ ok: false, error: "ownerGtid and fullName required" }, { status: 400 });
    }
    const licenseValidUntil = optionalDate(body?.licenseValidUntil);
    if (body?.licenseValidUntil && !licenseValidUntil) {
      return NextResponse.json({ ok: false, error: "licenseValidUntil is not a valid date" }, { status: 400 });
    }
    const driver = await db.roadDriver.create({
      data: {
        ownerGtid,
        fullName,
        passportNumber: body?.passportNumber ? String(body.passportNumber).trim() : null,
        licenseNumber: body?.licenseNumber ? String(body.licenseNumber).trim() : null,
        licenseValidUntil,
        dgAuthorization: body?.dgAuthorization === true,
        internationalLicense: body?.internationalLicense === true,
      },
    });
    return NextResponse.json({ ok: true, driver });
  } catch (e: any) {
    logger.error("[dispatch/driver] POST failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

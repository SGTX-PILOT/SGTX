// SGTX — SHIP Contract Rate Manager (Part 9.2).
// Carrier-managed private contract freight rates per shipper/route.
//
// GET    /api/sgtx/ship/contract-rates?carrier=<gtid>&includeInactive=1
// POST   /api/sgtx/ship/contract-rates
//          { carrierGtid, counterpartyGtid?, originPort, destPort,
//            containerType?, rateUsd, validUntil?, notes? }
// PATCH  /api/sgtx/ship/contract-rates
//          { id, carrierGtid, counterpartyGtid?, originPort?, destPort?,
//            containerType?, rateUsd?, validUntil?, notes?, active? }
// DELETE /api/sgtx/ship/contract-rates?id=<id>&carrier=<gtid>   (soft-deactivate)
//
// Replaces the SHIP portal's previously hardcoded demo rate table — every
// value on the "contract-rates" tab now comes from ShipContractRate rows.
import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

const CONTAINER_TYPES = ["20ST", "40HC", "40ST"];

function parseDate(v: unknown): Date | null | undefined {
  if (v === null) return null; // explicit clear
  if (typeof v !== "string" || !v.trim()) return undefined; // not provided
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
}

async function resolveCounterpartyName(gtid: string | null | undefined): Promise<string | null | undefined> {
  if (gtid === undefined) return undefined;
  if (!gtid) return null;
  const t = await db.tenant.findUnique({ where: { gtid }, select: { legalName: true } }).catch(() => null);
  return t?.legalName ?? gtid;
}

export async function GET(req: NextRequest) {
  try {
    const carrier = req.nextUrl.searchParams.get("carrier") || "";
    const includeInactive = req.nextUrl.searchParams.get("includeInactive") === "1";
    if (!carrier) {
      return NextResponse.json({ ok: false, error: "carrier query param required" }, { status: 400 });
    }
    const rates = await db.shipContractRate.findMany({
      where: { carrierGtid: carrier, ...(includeInactive ? {} : { active: true }) },
      orderBy: [{ active: "desc" }, { createdAt: "desc" }],
      take: 200,
    });
    return NextResponse.json({ ok: true, rates });
  } catch (e: any) {
    logger.error("[ship/contract-rates] GET failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: body, error: jsonErr } = await safeJsonBody(req);
    if (jsonErr) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const carrierGtid = String(body?.carrierGtid || "");
    const idor = requireSameTenant(req, carrierGtid); if (idor) return idor;
    const originPort = String(body?.originPort || "").trim().toUpperCase();
    const destPort = String(body?.destPort || "").trim().toUpperCase();
    const rateUsd = Number(body?.rateUsd);
    const counterpartyGtid = body?.counterpartyGtid ? String(body.counterpartyGtid).trim() : null;
    const containerType = CONTAINER_TYPES.includes(String(body?.containerType || "")) ? String(body.containerType) : "40HC";
    if (!carrierGtid || !originPort || !destPort) {
      return NextResponse.json({ ok: false, error: "carrierGtid, originPort, destPort required" }, { status: 400 });
    }
    if (!Number.isFinite(rateUsd) || rateUsd <= 0) {
      return NextResponse.json({ ok: false, error: "rateUsd must be a positive number" }, { status: 400 });
    }
    const validUntil = parseDate(body?.validUntil);
    if (body?.validUntil && validUntil === undefined) {
      return NextResponse.json({ ok: false, error: "validUntil is not a valid date" }, { status: 400 });
    }
    const rate = await db.shipContractRate.create({
      data: {
        carrierGtid,
        counterpartyGtid,
        counterpartyName: await resolveCounterpartyName(counterpartyGtid),
        originPort,
        destPort,
        containerType,
        rateUsd,
        currency: String(body?.currency || "USD"),
        validUntil: validUntil ?? null,
        notes: body?.notes ? String(body.notes).slice(0, 500) : null,
        createdByGtid: carrierGtid,
      },
    });
    return NextResponse.json({ ok: true, rate });
  } catch (e: any) {
    logger.error("[ship/contract-rates] POST failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { data: body, error: jsonErr } = await safeJsonBody(req);
    if (jsonErr) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const id = String(body?.id || "");
    const carrierGtid = String(body?.carrierGtid || "");
    const idor = requireSameTenant(req, carrierGtid); if (idor) return idor;
    if (!id || !carrierGtid) {
      return NextResponse.json({ ok: false, error: "id and carrierGtid required" }, { status: 400 });
    }
    const existing = await db.shipContractRate.findUnique({ where: { id } });
    if (!existing || existing.carrierGtid !== carrierGtid) {
      return NextResponse.json({ ok: false, error: "rate not found for this carrier" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (body?.originPort !== undefined) data.originPort = String(body.originPort).trim().toUpperCase();
    if (body?.destPort !== undefined) data.destPort = String(body.destPort).trim().toUpperCase();
    if (body?.containerType !== undefined && CONTAINER_TYPES.includes(String(body.containerType))) {
      data.containerType = String(body.containerType);
    }
    if (body?.rateUsd !== undefined) {
      const rateUsd = Number(body.rateUsd);
      if (!Number.isFinite(rateUsd) || rateUsd <= 0) {
        return NextResponse.json({ ok: false, error: "rateUsd must be a positive number" }, { status: 400 });
      }
      data.rateUsd = rateUsd;
    }
    if (body?.counterpartyGtid !== undefined) {
      const gtid = body.counterpartyGtid ? String(body.counterpartyGtid).trim() : null;
      data.counterpartyGtid = gtid;
      const name = await resolveCounterpartyName(gtid);
      if (name !== undefined) data.counterpartyName = name;
    }
    if (body?.validUntil !== undefined) {
      const validUntil = parseDate(body.validUntil);
      if (body.validUntil && validUntil === undefined) {
        return NextResponse.json({ ok: false, error: "validUntil is not a valid date" }, { status: 400 });
      }
      data.validUntil = validUntil ?? null;
    }
    if (body?.notes !== undefined) data.notes = body.notes ? String(body.notes).slice(0, 500) : null;
    if (body?.active !== undefined) data.active = body.active === true;

    if (Object.keys(data).length === 0) {
      return NextResponse.json({ ok: false, error: "no updatable fields provided" }, { status: 400 });
    }
    const rate = await db.shipContractRate.update({ where: { id }, data });
    return NextResponse.json({ ok: true, rate });
  } catch (e: any) {
    logger.error("[ship/contract-rates] PATCH failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const id = req.nextUrl.searchParams.get("id") || "";
    const carrier = req.nextUrl.searchParams.get("carrier") || "";
    const idor = requireSameTenant(req, carrier); if (idor) return idor;
    if (!id || !carrier) {
      return NextResponse.json({ ok: false, error: "id and carrier query params required" }, { status: 400 });
    }
    const existing = await db.shipContractRate.findUnique({ where: { id } });
    if (!existing || existing.carrierGtid !== carrier) {
      return NextResponse.json({ ok: false, error: "rate not found for this carrier" }, { status: 404 });
    }
    await db.shipContractRate.update({ where: { id }, data: { active: false } });
    return NextResponse.json({ ok: true, deactivated: id });
  } catch (e: any) {
    logger.error("[ship/contract-rates] DELETE failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

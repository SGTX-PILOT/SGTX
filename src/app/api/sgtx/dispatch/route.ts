// SGTX — LSP Dispatch Planner backend (Part 9 fleet operations).
//
// GET  /api/sgtx/dispatch?owner=<gtid>
//        → { ok, drivers: RoadDriver[], vehicles: RoadVehicle[],
//            assignments: shipments where carrierGtid=owner, non-terminal,
//            including driverName for confirmed assignments }
//
// POST /api/sgtx/dispatch
//        { shipmentId, driverName, truckNumber?, actorGtid? }
//        → persists the assignment on Shipment.driverName / .truckNumber
//          (real columns on the Shipment model — Phase 5 container-loaded
//          milestone prep) + an Activity row. Previously the Dispatch
//          Planner's "Assign driver" button only mutated local React state.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const owner = req.nextUrl.searchParams.get("owner") || "";
    if (!owner) {
      return NextResponse.json({ ok: false, error: "owner query param required" }, { status: 400 });
    }
    const [drivers, vehicles, assignments] = await Promise.all([
      db.roadDriver.findMany({
        where: { ownerGtid: owner },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.roadVehicle.findMany({
        where: { ownerGtid: owner },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      db.shipment.findMany({
        where: {
          carrierGtid: owner,
          status: { notIn: ["DELIVERED", "RELEASED"] },
        },
        include: { trade: { select: { ustn: true, coldChain: true, seller: { select: { legalName: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ]);
    return NextResponse.json({ ok: true, drivers, vehicles, assignments });
  } catch (e: any) {
    logger.error("[dispatch] GET failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: body, error: jsonErr } = await safeJsonBody(req);
    if (jsonErr) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const shipmentId = String(body?.shipmentId || "");
    const driverName = String(body?.driverName || "").trim();
    const truckNumber = body?.truckNumber ? String(body.truckNumber).trim() : undefined;
    const actorGtid = String(body?.actorGtid || "");
    if (!shipmentId || !driverName) {
      return NextResponse.json({ ok: false, error: "shipmentId and driverName required" }, { status: 400 });
    }
    const shipment = await db.shipment.findUnique({
      where: { id: shipmentId },
      include: { trade: { select: { id: true, ustn: true } } },
    });
    if (!shipment) {
      return NextResponse.json({ ok: false, error: "shipment not found" }, { status: 404 });
    }
    const updated = await db.shipment.update({
      where: { id: shipmentId },
      data: {
        driverName,
        ...(truckNumber ? { truckNumber } : {}),
      },
    });
    let activityId: string | undefined;
    try {
      const a = await db.activity.create({
        data: {
          tradeId: shipment.tradeId,
          actorGtid: actorGtid || shipment.carrierGtid || "LSP",
          action: "DRIVER_ASSIGNED",
          description: `Driver ${driverName} assigned to shipment ${shipment.containerNo || shipment.id.slice(-8)} (USTN ${shipment.ustn})${truckNumber ? ` · truck ${truckNumber}` : ""}`,
          type: "INFO",
        },
      });
      activityId = a.id;
    } catch {
      /* best-effort activity log */
    }
    return NextResponse.json({ ok: true, shipment: { id: updated.id, driverName: updated.driverName, truckNumber: updated.truckNumber }, activityId });
  } catch (e: any) {
    logger.error("[dispatch] POST failed", { error: e?.message });
    const mapped = mapDomainError(e);
    return NextResponse.json({ ok: false, error: mapped.message }, { status: mapped.status });
  }
}

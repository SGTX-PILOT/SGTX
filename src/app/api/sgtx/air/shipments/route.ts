// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/air/shipments
// Body: { ustn, shipperGtid?, consigneeGtid?, forwarderGtid?, originAirport,
//         destinationAirport, transitAirports?, serviceType?, totalPieces?,
//         totalGrossWeight?, totalVolume?, currency?, plannedDeparture?,
//         plannedArrival?, deliveryWindow?, cargoPieces? }
// Creates a new AirCargoShipment in AIR_DRAFT cargo status + BOOKING_PENDING booking status.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.air.shipments", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }
    if (!body?.originAirport || !body?.destinationAirport) {
      return NextResponse.json(
        { error: "originAirport and destinationAirport required" },
        { status: 400 },
      );
    }

    // Compute chargeable weight from cargo pieces if provided.
    // AUDIT-FIX (session-5, F-WIR-15): calculateChargeableWeight in the lib
    // takes (bookingId, options) and reads AirPiece rows from the DB — calling
    // it with {pieces} never worked, so chargeableWeight was silently null.
    // Compute inline with the same IATA formula instead:
    //   volumetric kg = L × W × H (cm) / 6000   (fallback: volumeCbm × 166.67)
    //   chargeable   = max(actual, volumetric)
    let chargeableWeight: number | null = null;
    let totalGrossWeight = Number(body.totalGrossWeight) || 0;
    if (Array.isArray(body.cargoPieces) && body.cargoPieces.length > 0) {
      let actualKg = 0;
      let volumetricKg = 0;
      for (const p of body.cargoPieces) {
        actualKg += Number(p.actualWeight ?? p.grossWeightKg ?? p.weightKg) || 0;
        const l = Number(p.length ?? p.lengthCm) || 0;
        const w = Number(p.width ?? p.widthCm) || 0;
        const h = Number(p.height ?? p.heightCm) || 0;
        if (l > 0 && w > 0 && h > 0) {
          volumetricKg += (l * w * h) / 6000;
        } else if (p.volumeCbm != null) {
          volumetricKg += Number(p.volumeCbm) * 166.67;
        }
      }
      totalGrossWeight = actualKg;
      chargeableWeight = Math.round(Math.max(actualKg, volumetricKg) * 100) / 100;
    }

    const shipment = await db.airCargoShipment.create({
      data: {
        ustn: body.ustn,
        shipperGtid: body.shipperGtid || null,
        consigneeGtid: body.consigneeGtid || null,
        forwarderGtid: body.forwarderGtid || null,
        originAirport: String(body.originAirport).toUpperCase(),
        destinationAirport: String(body.destinationAirport).toUpperCase(),
        transitAirports: body.transitAirports ? JSON.stringify(body.transitAirports) : null,
        serviceType: body.serviceType || "STANDARD",
        bookingStatus: "BOOKING_PENDING",
        cargoStatus: "AIR_DRAFT",
        customsStatus: "PENDING",
        securityStatus: "PENDING",
        deliveryStatus: "PENDING",
        totalPieces: Number(body.totalPieces) || (body.cargoPieces?.length || 0),
        totalGrossWeight,
        totalVolume: body.totalVolume != null ? Number(body.totalVolume) : null,
        chargeableWeight,
        currency: body.currency || "USD",
        plannedDeparture: body.plannedDeparture ? new Date(body.plannedDeparture) : null,
        plannedArrival: body.plannedArrival ? new Date(body.plannedArrival) : null,
        deliveryWindow: body.deliveryWindow ? JSON.stringify(body.deliveryWindow) : null,
      },
    });

    // Optionally persist cargo pieces
    if (Array.isArray(body.cargoPieces) && body.cargoPieces.length > 0) {
      for (let i = 0; i < body.cargoPieces.length; i++) {
        const p = body.cargoPieces[i];
        try {
          await db.cargoPiece.create({
            data: {
              shipmentId: shipment.id,
              ustn: body.ustn,
              pieceId: p.pieceId || `P-${i + 1}-${Date.now().toString(36).toUpperCase()}`,
              packageType: p.packageType || null,
              sscc: p.sscc || null,
              length: p.length != null ? Number(p.length) : null,
              width: p.width != null ? Number(p.width) : null,
              height: p.height != null ? Number(p.height) : null,
              actualWeight: p.actualWeight != null ? Number(p.actualWeight) : null,
              commodity: p.commodity || null,
              hsCode: p.hsCode || null,
              dgFlag: Boolean(p.dg || p.dgFlag),
              status: "EXPECTED",
            },
          });
        } catch (e: any) {
          logger.warn("[api/air/shipments] cargoPiece persist failed", {
            error: e?.message,
            index: i,
          });
        }
      }
    }

    logger.info("[api/air/shipments] POST created", {
      shipmentId: shipment.id,
      ustn: body.ustn,
    });
    return NextResponse.json({ shipment });
  } catch (err: any) {
    logger.error("[api/air/shipments] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

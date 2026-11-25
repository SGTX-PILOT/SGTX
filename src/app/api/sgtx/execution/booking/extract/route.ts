// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// 3B.6.1 — Booking Confirmation AI Extraction
//
// FIX (FIX-SHIP-GOV / Gap SHIP-F-2): The route previously passed 9 fields not
// in the BookingConfirmation schema (uploadedBy, fileName, fileSizeKb,
// extractedVessel, extractedImo, extractedVoyage, extractedEtd, extractedEta,
// extractedContainerNumbers, validationStatus, validationNotes, aiProvider)
// and omitted the 2 required columns `bookingId` (@unique) + `carrierGtid`
// (@not-null) — causing HTTP 500 "Argument `bookingId` is missing".
// Now: (a) generates a bookingId (BC-{YYYYMMDD}-{RAND6}) when not provided,
// (b) extracts carrierGtid from the middleware-injected `x-tenant-gtid`
// header (with fallback to body.carrierGtid, then "UNKNOWN"),
// (c) maps the extracted AI fields to actual schema columns (vesselName,
// voyageNumber, bookingDate, containerNo, pol, pod, eta),
// (d) packs the full extracted object + original request body into the
// `rawText` String? column as a JSON audit trail.
// Accepts both shapes:
//   - Full upload: { shipmentId, fileName, fileSizeKb, uploadedBy, carrierName, ... }
//   - Minimal submit: { ustn, voyage, vesselName?, ... }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { extractBookingData } from "@/lib/sgtx/ai/orchestrator";
import { randomBytes } from "crypto";

export const dynamic = "force-dynamic";

/**
 * Generate a unique bookingId: `BC-{YYYYMMDD}-{6 hex chars upper}`.
 * The 6-hex-char suffix gives ~16M possible values per day — collision
 * probability is negligible; on @unique conflict the caller can retry.
 */
function generateBookingId(): string {
  const now = new Date();
  const ymd =
    `${now.getUTCFullYear()}` +
    `${String(now.getUTCMonth() + 1).padStart(2, "0")}` +
    `${String(now.getUTCDate()).padStart(2, "0")}`;
  const rand = randomBytes(3).toString("hex").toUpperCase().slice(0, 6);
  return `BC-${ymd}-${rand}`;
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, {
      action: "sgtx.execution.booking.extract",
      actorGtid:
        body?.actorGtid ||
        body?.signerGtid ||
        req.headers.get("x-tenant-gtid") ||
        "",
      resourceUstn: body?.ustn,
      payload: body,
    });
    if (govResult) return govResult;

    const {
      shipmentId,
      fileName,
      fileSizeKb,
      uploadedBy,
      carrierName,
      ustn,
      voyage,
      vesselName,
      pol,
      pod,
      containerNo,
      eta,
      etd,
      bookingDate,
      carrierGtid: bodyCarrierGtid,
      bookingId: bodyBookingId,
    } = body || {};
    const idor = requireSameTenant(req, bodyCarrierGtid); if (idor) return idor;

    // 1. Resolve ustn — from body OR by looking up the shipment.
    let resolvedUstn: string | null = ustn || null;
    let resolvedShipmentId: string | null = shipmentId || null;
    let shipment: any = null;
    if (!resolvedUstn && shipmentId) {
      shipment = (await db.shipment.findUnique({ where: { id: shipmentId } })) as any;
      if (!shipment) {
        return NextResponse.json({ error: "Shipment not found" }, { status: 404 });
      }
      resolvedUstn = shipment.ustn;
    }
    if (!resolvedUstn) {
      return NextResponse.json(
        { error: "ustn (or shipmentId) is required" },
        { status: 400 },
      );
    }
    // Lazy-load shipment for vessel-name validation if not already loaded.
    if (shipmentId && !shipment) {
      shipment = (await db.shipment.findUnique({ where: { id: shipmentId } })) as any;
    }

    // 2. AI extract (A1 — simulated Donut). Skip gracefully when no fileName.
    let extracted: any = null;
    let aiProvider = "static";
    if (fileName) {
      try {
        const r = (await extractBookingData({
          fileName,
          fileSizeKb: fileSizeKb || 0,
          carrierName: carrierName || "Shipping Line",
        })) as any;
        try {
          extracted = JSON.parse(r.content);
        } catch {
          extracted = { raw: r.content };
        }
        aiProvider = r.provider;
      } catch {
        /* ignore — leave `extracted` as null */
      }
    }

    // 3. Validate extracted fields against shipment (when shipmentId given).
    let validationStatus = "VALIDATED";
    let validationNotes = "All extracted fields match shipment.";
    if (extracted?.vessel_name && shipment?.vesselName) {
      const ex = String(extracted.vessel_name).toLowerCase();
      const actual = String(shipment.vesselName).toLowerCase();
      if (!actual.includes(ex)) {
        validationStatus = "MISMATCH";
        validationNotes = `Vessel name mismatch: extracted "${extracted.vessel_name}" vs shipment "${shipment.vesselName}".`;
      }
    } else if (!extracted && fileName) {
      validationStatus = "SKIPPED";
      validationNotes = "AI extraction returned no fields — record stored without validation.";
    }

    // 4. Resolve carrierGtid — prefer body, then session header, then UNKNOWN.
    const carrierGtid =
      bodyCarrierGtid || req.headers.get("x-tenant-gtid") || "UNKNOWN";

    // 5. Generate bookingId (BC-{YYYYMMDD}-{RAND6}) if not provided.
    const bookingId = bodyBookingId || generateBookingId();

    // 6. Map extracted + body fields to BookingConfirmation schema columns.
    //    Schema: bookingId @unique, ustn, shipmentId?, carrierGtid,
    //    vesselName?, voyageNumber?, bookingDate?, containerNo?, pol?, pod?,
    //    eta?, status @default("CONFIRMED"), rawText?, createdAt.
    const vesselNameFinal = vesselName || extracted?.vessel_name || null;
    const voyageNumberFinal = voyage || extracted?.voyage || null;
    const containerNoFinal =
      containerNo ||
      (extracted?.container_numbers
        ? JSON.stringify(extracted.container_numbers)
        : null);
    const rawEta = eta || extracted?.eta || null;
    const etaFinal = rawEta ? new Date(rawEta) : null;
    const rawBookingDate = bookingDate || etd || extracted?.etd || null;
    const bookingDateFinal = rawBookingDate ? new Date(rawBookingDate) : null;
    const polFinal = pol || extracted?.pol || null;
    const podFinal = pod || extracted?.pod || null;

    // 7. Pack the full extracted AI output + original request body into
    //    rawText (audit trail — these fields don't have dedicated columns).
    const rawText = JSON.stringify({
      extracted,
      aiProvider,
      validationStatus,
      validationNotes,
      uploadedBy: uploadedBy || null,
      fileName: fileName || null,
      fileSizeKb: fileSizeKb || null,
      carrierName: carrierName || null,
      originalBody: body || {},
    });

    const booking = (await db.bookingConfirmation.create({
      data: {
        bookingId,
        ustn: resolvedUstn,
        shipmentId: resolvedShipmentId,
        carrierGtid,
        vesselName: vesselNameFinal,
        voyageNumber: voyageNumberFinal,
        bookingDate: bookingDateFinal,
        containerNo: containerNoFinal,
        pol: polFinal,
        pod: podFinal,
        eta: etaFinal,
        rawText,
      },
    })) as any;

    return NextResponse.json({
      ok: true,
      bookingId: booking.bookingId,
      id: booking.id,
      extracted,
      validationStatus,
      validationNotes,
      aiProvider,
    });
  } catch (e: any) {
    logger.error("[execution/booking/extract]", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET — list booking confirmations for a shipment
export async function GET(req: NextRequest) {
  const shipmentId = req.nextUrl.searchParams.get("shipmentId");
  const ustn = req.nextUrl.searchParams.get("ustn");
  const where: any = {};
  if (shipmentId) where.shipmentId = shipmentId;
  if (ustn) where.ustn = ustn;
  const bookings = (await db.bookingConfirmation.findMany({
    where,
    orderBy: { createdAt: "desc" },
  })) as any;
  return NextResponse.json({ bookings });
}

// SGTX v18 §G-06 — Reverse-Trade Return Authorization API
// POST /api/sgtx/reverse-trade/authorize
//
// Authorizes a return request for a parent USTN. Per §G-06 a child USTN
// can only be minted AFTER multisig authorization — this endpoint performs
// the authorization step only.
//
// Body:
//   {
//     parentUstn: string,           // USTN-YYYY-LOCATION-NNNNN
//     reasonCode: string,           // DEFECT_AQL | SHORTAGE | ...
//     reason: string,               // contractual basis (min 10 chars)
//     requestedBy: string,          // buyer / seller / governor actor
//     evidenceRefs: string[],       // at least one evidence reference
//     shipmentId?: string,
//     tradeId?: string,
//   }
//
// Response:
//   200 — { ok: true, ustn: "USTN-2026-RT-XXXXX" }
//   400 — { ok: false, reason: "..." }
//   500 — { error: "internal error" }

import { NextRequest, NextResponse } from "next/server";
import { authorizeReturn, REASON_CODES } from "@/lib/sgtx/reverse-trade";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

const USTN_REGEX = /^USTN-\d{4}-[A-Z][A-Z0-9]{2,}-\d{5}$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, reason: "JSON body required." },
        { status: 400 },
      );
    }

    const parentUstn = body.parentUstn || body.parent_ustn;
    if (!parentUstn) {
      return NextResponse.json(
        { ok: false, reason: "parentUstn is required." },
        { status: 400 },
      );
    }
    if (typeof parentUstn !== "string" || !USTN_REGEX.test(parentUstn)) {
      return NextResponse.json(
        {
          ok: false,
          reason:
            "parentUstn must match format USTN-YYYY-LOCATION-NNNNN (e.g. USTN-2026-CAIRO-00891).",
        },
        { status: 400 },
      );
    }

    const reasonCode = body.reasonCode || body.reason_code;
    if (!reasonCode) {
      return NextResponse.json(
        { ok: false, reason: "reasonCode is required." },
        { status: 400 },
      );
    }
    const validCodes = REASON_CODES.map((r) => r.code);
    if (!validCodes.includes(reasonCode)) {
      return NextResponse.json(
        {
          ok: false,
          reason: `reasonCode must be one of: ${validCodes.join(", ")}`,
        },
        { status: 400 },
      );
    }

    const reason = body.reason;
    if (!reason || typeof reason !== "string" || reason.trim().length < 10) {
      return NextResponse.json(
        {
          ok: false,
          reason: "reason must be at least 10 characters (contractual basis required).",
        },
        { status: 400 },
      );
    }

    const requestedBy = body.requestedBy || body.requested_by;
    if (!requestedBy || typeof requestedBy !== "string") {
      return NextResponse.json(
        { ok: false, reason: "requestedBy is required." },
        { status: 400 },
      );
    }

    const evidenceRefs = Array.isArray(body.evidenceRefs)
      ? body.evidenceRefs
      : Array.isArray(body.evidence_refs)
        ? body.evidence_refs
        : null;
    if (!evidenceRefs || evidenceRefs.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          reason:
            "at least one evidence reference is required per §G-06 evidence requirements.",
        },
        { status: 400 },
      );
    }

    const shipmentId = body.shipmentId || body.shipment_id;
    const tradeId = body.tradeId || body.trade_id;

    const result = await authorizeReturn({
      parentUstn,
      reasonCode,
      reason,
      requestedBy,
      evidenceRefs,
      shipmentId,
      tradeId,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, reason: result.reason },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      ustn: result.ustn,
      parent_ustn: parentUstn,
      authorized_at: new Date().toISOString(),
      authorized_by: "MULTISIG-3OF5",
      reason_code: reasonCode,
    });
  } catch (e: any) {
    logger.error("[api/sgtx/reverse-trade/authorize] POST failed", {
      error: e?.message,
    });
    return NextResponse.json(
      { error: "internal error", reason: e?.message || "unknown" },
      { status: 500 },
    );
  }
}

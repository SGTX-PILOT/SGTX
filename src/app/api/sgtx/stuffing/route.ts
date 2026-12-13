// @ts-nocheck
// §14 Stuffing operations API.
//
// POST   /api/sgtx/stuffing                 — create a stuffing operation
//        (422 on taxonomy / trucking / depot validation failures).
// GET    /api/sgtx/stuffing?ustn=           — timeline for a USTN.
// PATCH  /api/sgtx/stuffing                 — lifecycle transition:
//        body { opId, action, payload } where action is one of
//        "release-empty" | "empty-delivered" | "start" | "complete" |
//        "seal" | "gate-in" | "cancel" — dispatched to the matching
//        transition in src/lib/sgtx/stuffing/index.ts with 422 (validation),
//        409 (state conflicts / SEAL_MISMATCH) and 404 (unknown op / EIR)
//        mapped statuses.
//
// Auth: `x-tenant-gtid` header, injected by the middleware after JWT
// verification (mirrors /api/sgtx/logistics-intelligence). POST/PATCH
// mutations additionally pass the middleware CSRF gate (X-CSRF-Token echoes
// the JWT csrf claim). 401 without a token is the expected behaviour.
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  createStuffingOperation,
  getStuffingTimeline,
  releaseEmptyContainer,
  recordEmptyDelivered,
  startStuffing,
  completeStuffing,
  sealOperation,
  recordGateIn,
  cancelStuffing,
  planEmptyPickup,
} from "@/lib/sgtx/stuffing";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

// Status mapping for stuffing result codes:
//   STUFFING_OP_NOT_FOUND / EIR_NOT_FOUND → 404
//   SEAL_MISMATCH / INVALID_TRANSITION / INVALID_STATE /
//   GATED_IN_NOT_CANCELLABLE / ALREADY_CANCELLED → 409
//   everything else (validation) → 422
function statusForCode(code: string | undefined): number {
  if (code === "STUFFING_OP_NOT_FOUND" || code === "EIR_NOT_FOUND") return 404;
  if (
    code === "SEAL_MISMATCH" ||
    code === "INVALID_TRANSITION" ||
    code === "INVALID_STATE" ||
    code === "GATED_IN_NOT_CANCELLABLE" ||
    code === "ALREADY_CANCELLED"
  ) {
    return 409;
  }
  return 422;
}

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
    const result = await createStuffingOperation({
      ustn: body?.ustn ? String(body.ustn) : undefined,
      shipmentId: body?.shipmentId ? String(body.shipmentId) : undefined,
      bookingId: body?.bookingId ? String(body.bookingId) : undefined,
      locationType: body?.locationType ? String(body.locationType) : "",
      locationRef: body?.locationRef ? String(body.locationRef) : undefined,
      locationName: body?.locationName ? String(body.locationName) : undefined,
      palletTrucking: Boolean(body?.palletTrucking),
      containerTrucking: Boolean(body?.containerTrucking),
      emptyPickupDepotGtid: body?.emptyPickupDepotGtid
        ? String(body.emptyPickupDepotGtid)
        : undefined,
    });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.code, reason: result.reason, valid: result.valid },
        { status: 422 },
      );
    }
    logger.info("[api/stuffing] operation created", {
      operationRef: result.operation?.operationRef,
      callerGtid,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (e: any) {
    logger.error("[api/stuffing] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

// GET /api/sgtx/stuffing?ustn= — ordered timeline + current status summary.
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const sp = req.nextUrl.searchParams;
    const ustn = sp.get("ustn");
    if (!ustn) {
      return NextResponse.json(
        { ok: false, error: "ustn query parameter is required" },
        { status: 400 },
      );
    }
    const timeline = await getStuffingTimeline(ustn);
    if (timeline.ok === false) {
      return NextResponse.json(timeline, { status: 422 });
    }
    return NextResponse.json(timeline);
  } catch (e: any) {
    logger.error("[api/stuffing] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

const STUFFING_ACTIONS = [
  "release-empty",
  "empty-delivered",
  "start",
  "complete",
  "seal",
  "gate-in",
  "cancel",
  "plan-empty-pickup",
] as const;

// PATCH /api/sgtx/stuffing — body { opId, action, payload } → transition.
export async function PATCH(req: NextRequest) {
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
    const opId = body?.opId ? String(body.opId) : "";
    const action = body?.action ? String(body.action) : "";
    const payload = body?.payload || {};
    if (!opId) {
      return NextResponse.json({ ok: false, error: "opId required" }, { status: 400 });
    }
    if (!(STUFFING_ACTIONS as readonly string[]).includes(action)) {
      return NextResponse.json(
        {
          ok: false,
          error: "INVALID_ACTION",
          reason: `action must be one of: ${STUFFING_ACTIONS.join(" | ")}.`,
        },
        { status: 422 },
      );
    }

    let result;
    switch (action) {
      case "release-empty":
        result = await releaseEmptyContainer(opId, {
          eirId: payload.eirId ? String(payload.eirId) : "",
          containerRef: payload.containerRef ? String(payload.containerRef) : undefined,
        });
        break;
      case "empty-delivered":
        result = await recordEmptyDelivered(opId);
        break;
      case "start":
        result = await startStuffing(opId, payload.evidence);
        break;
      case "complete":
        result = await completeStuffing(opId, {
          sealNumber: payload.sealNumber ? String(payload.sealNumber) : undefined,
          evidence: payload.evidence,
        });
        break;
      case "seal":
        result = await sealOperation(opId, payload.sealNumber ? String(payload.sealNumber) : "");
        break;
      case "gate-in":
        result = await recordGateIn(opId, payload.evidence);
        break;
      case "cancel":
        result = await cancelStuffing(opId, payload.reason ? String(payload.reason) : "");
        break;
      case "plan-empty-pickup":
        result = await planEmptyPickup(opId, {
          depotGtid: payload.depotGtid ? String(payload.depotGtid) : "",
          releaseReference: payload.releaseReference ? String(payload.releaseReference) : "",
        });
        break;
      default:
        return NextResponse.json({ ok: false, error: "INVALID_ACTION" }, { status: 422 });
    }

    if (!result.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: result.code,
          reason: result.reason,
          operation: result.operation,
        },
        { status: statusForCode(result.code) },
      );
    }
    logger.info("[api/stuffing] transition applied", {
      opId,
      action,
      status: result.status,
      callerGtid,
    });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/stuffing] PATCH failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

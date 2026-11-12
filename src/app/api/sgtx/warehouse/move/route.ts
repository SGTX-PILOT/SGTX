// SGTX — §22 Warehouse: generic movement (pick/pack/cross-dock/dispatch/release/location-change).
// POST /api/sgtx/warehouse/move  body: {
//   receiptId, movementType: PICK|PACK|CROSS_DOCK|DISPATCH|RELEASE|LOCATION_CHANGE,
//   actorGtid, fromLocation?, toLocation?, quantity?, metadata?
// }
// Enforces the state machine: e.g. PICK requires PUT_AWAY, PACK requires PICKED,
// CROSS_DOCK requires RECEIVED (bypasses storage), DISPATCH requires PACKED (or
// RECEIVED via cross-dock), RELEASE requires DISPATCHED.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { performMovement } from "@/lib/sgtx/warehouse";

export const dynamic = "force-dynamic";

const VALID_TYPES = ["PICK", "PACK", "CROSS_DOCK", "DISPATCH", "RELEASE", "LOCATION_CHANGE"];

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const movementType = String(body?.movementType || "");
    if (!VALID_TYPES.includes(movementType)) {
      return NextResponse.json(
        { ok: false, error: `movementType must be one of: ${VALID_TYPES.join(", ")}` },
        { status: 400 },
      );
    }
    const result = await performMovement({
      receiptId: String(body?.receiptId || ""),
      movementType: movementType as "PICK" | "PACK" | "CROSS_DOCK" | "DISPATCH" | "RELEASE" | "LOCATION_CHANGE",
      actorGtid: String(body?.actorGtid || ""),
      fromLocation: body?.fromLocation ? String(body.fromLocation) : undefined,
      toLocation: body?.toLocation ? String(body.toLocation) : undefined,
      quantity: body?.quantity != null ? Number(body.quantity) : undefined,
      metadata: body?.metadata && typeof body.metadata === "object" ? body.metadata as Record<string, unknown> : undefined,
    });
    if (!result.ok) {
      const status = result.code === "NOT_FOUND" ? 404 : result.code === "INVALID_STATE" ? 409 : 400;
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/warehouse/move] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

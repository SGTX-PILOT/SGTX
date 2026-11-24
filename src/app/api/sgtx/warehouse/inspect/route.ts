// SGTX — §22 Warehouse: inspect + put-away (with quarantine routing).
// POST /api/sgtx/warehouse/inspect  body: {
//   receiptId, inspectorGtid, condition: GOOD|DAMAGED|SHORTAGE|SURPLUS,
//   quarantineReason?, putAwayLocation?
// }
// If quarantineReason is set → routes to QUARANTINED (cannot put away until
// re-inspected). Otherwise → INSPECTED → PUT_AWAY (creates inventory item).
import { NextRequest, NextResponse } from "next/server";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { inspectAndPutAway } from "@/lib/sgtx/warehouse";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const idor = requireSameTenant(req, body?.inspectorGtid); if (idor) return idor;
    const condition = String(body?.condition || "");
    if (!["GOOD", "DAMAGED", "SHORTAGE", "SURPLUS"].includes(condition)) {
      return NextResponse.json({ ok: false, error: "condition must be GOOD|DAMAGED|SHORTAGE|SURPLUS" }, { status: 400 });
    }
    const result = await inspectAndPutAway({
      receiptId: String(body?.receiptId || ""),
      inspectorGtid: String(body?.inspectorGtid || ""),
      condition: condition as "GOOD" | "DAMAGED" | "SHORTAGE" | "SURPLUS",
      quarantineReason: body?.quarantineReason ? String(body.quarantineReason) : undefined,
      putAwayLocation: body?.putAwayLocation ? String(body.putAwayLocation) : undefined,
    });
    if (!result.ok) {
      const status = result.code === "NOT_FOUND" ? 404 : result.code === "INVALID_STATE" ? 409 : 400;
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status });
    }
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/warehouse/inspect] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

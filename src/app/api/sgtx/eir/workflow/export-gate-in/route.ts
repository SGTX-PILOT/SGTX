// SGTX — §15 Workflow 2: EXPORT GATE IN — laden container admitted into the
// terminal (seal verified at gate). Composes the §15 gate event chain
// (GEOFENCE_ENTERED → ARRIVED_AT_GATE → GATE_CHECK_IN → GATE_IN_ACCEPTED)
// + the §14 EXPORT_GATE_IN EIR with seal fields. Idempotent per §27.
// POST /api/sgtx/eir/workflow/export-gate-in  body: {
//   ustn, equipmentRef, terminalGtid, bookingRef?, sealNumber?, sealCondition?,
//   driverId?, vehicleRef?, actorGtid
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { runExportGateInWorkflow } from "@/lib/sgtx/eir";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await runExportGateInWorkflow({
      ustn: String(body?.ustn || ""),
      equipmentRef: String(body?.equipmentRef || ""),
      terminalGtid: String(body?.terminalGtid || ""),
      bookingRef: body?.bookingRef ? String(body.bookingRef) : undefined,
      sealNumber: body?.sealNumber ? String(body.sealNumber) : undefined,
      sealCondition: body?.sealCondition ? String(body.sealCondition) : undefined,
      driverId: body?.driverId ? String(body.driverId) : undefined,
      vehicleRef: body?.vehicleRef ? String(body.vehicleRef) : undefined,
      actorGtid: String(body?.actorGtid || ""),
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/eir/workflow/export-gate-in] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

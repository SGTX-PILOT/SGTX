// SGTX — §15 Workflow 3: IMPORT GATE OUT — laden container released out of
// the terminal to the consignee side. Composes the §15 gate event chain
// (ARRIVED_AT_GATE → GATE_CHECK_IN → GATE_OUT_ACCEPTED →
// CUSTODY_TRANSFER_CONFIRMED) + the §14 IMPORT_GATE_OUT EIR (metadata carries
// {doReference, customsStatus}). Idempotent per §27.
// POST /api/sgtx/eir/workflow/import-gate-out  body: {
//   ustn, equipmentRef, terminalGtid, doReference?, customsStatus?,
//   driverId?, vehicleRef?, actorGtid
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { runImportGateOutWorkflow } from "@/lib/sgtx/eir";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await runImportGateOutWorkflow({
      ustn: String(body?.ustn || ""),
      equipmentRef: String(body?.equipmentRef || ""),
      terminalGtid: String(body?.terminalGtid || ""),
      doReference: body?.doReference ? String(body.doReference) : undefined,
      customsStatus: body?.customsStatus ? String(body.customsStatus) : undefined,
      driverId: body?.driverId ? String(body.driverId) : undefined,
      vehicleRef: body?.vehicleRef ? String(body.vehicleRef) : undefined,
      actorGtid: String(body?.actorGtid || ""),
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/eir/workflow/import-gate-out] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

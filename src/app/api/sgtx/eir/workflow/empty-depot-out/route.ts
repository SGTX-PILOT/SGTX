// SGTX — §15 Workflow 1: EMPTY DEPOT OUT — empty container released by the
// depot to the trucking party. Composes the §15 gate event chain
// (APPROACHING_GATE → ARRIVED_AT_GATE → GATE_CHECK_IN → GATE_OUT_ACCEPTED)
// + the §14 EMPTY_DEPOT_OUT EIR. Idempotent per §27 (deterministic runId).
// POST /api/sgtx/eir/workflow/empty-depot-out  body: {
//   ustn, equipmentRef, depotGtid, driverId?, vehicleRef?, condition?,
//   damageNotes?, actorGtid
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { runEmptyDepotOutWorkflow } from "@/lib/sgtx/eir";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await runEmptyDepotOutWorkflow({
      ustn: String(body?.ustn || ""),
      equipmentRef: String(body?.equipmentRef || ""),
      depotGtid: String(body?.depotGtid || ""),
      driverId: body?.driverId ? String(body.driverId) : undefined,
      vehicleRef: body?.vehicleRef ? String(body.vehicleRef) : undefined,
      condition: body?.condition ? String(body.condition) : undefined,
      damageNotes: body?.damageNotes ? String(body.damageNotes) : undefined,
      actorGtid: String(body?.actorGtid || ""),
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/eir/workflow/empty-depot-out] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

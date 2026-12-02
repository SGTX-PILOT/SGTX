import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { advancePackState, PACK_STATES, type PackState } from "@/lib/sgtx/jurisdiction-pack";

export const dynamic = "force-dynamic";

// POST /api/sgtx/jurisdiction-pack/advance — Class A lifecycle move (§27.2)
// Body: { packId, targetState, approvers: [gtid, gtid], evidence? }
// The multisig is a v1.1.1 PoC simulation (provenance SIMULATED_CLASS_A) —
// honestly labelled, never claims real governance authority.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const target = String(body.targetState || "").toUpperCase() as PackState;
    if (!PACK_STATES.includes(target)) {
      return NextResponse.json(
        { ok: false, error: "INVALID_STATE", reason: `targetState must be one of ${PACK_STATES.join(", ")}.` },
        { status: 422 },
      );
    }
    const result = await advancePackState({
      packId: String(body.packId || ""),
      targetState: target,
      approvers: body.approvers,
      evidence: body.evidence,
    });
    if (result && result.ok === false) return NextResponse.json(result, { status: 422 });
    return NextResponse.json(result, { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

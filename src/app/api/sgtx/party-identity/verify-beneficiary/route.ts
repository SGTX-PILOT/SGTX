// SGTX — §1 Party Identity: verify the BENEFICIARY on a scope (§1.3).
// POST /api/sgtx/party-identity/verify-beneficiary  body: {
//   scopeType, scopeId, verifiedByGtid
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { verifyBeneficiary } from "@/lib/sgtx/party-identity";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await verifyBeneficiary({
      scopeType: String(body?.scopeType || ""),
      scopeId: String(body?.scopeId || ""),
      verifiedByGtid: String(body?.verifiedByGtid || ""),
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/party-identity/verify-beneficiary] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

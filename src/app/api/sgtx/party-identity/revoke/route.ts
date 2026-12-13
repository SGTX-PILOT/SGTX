// SGTX — §1 Party Identity: revoke a role assignment (ACTIVE → REVOKED,
// append + revoke — history is never deleted).
// POST /api/sgtx/party-identity/revoke  body: {
//   partyGtid, role, scopeType, scopeId, revokedByGtid, reason?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { revokeRole } from "@/lib/sgtx/party-identity";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await revokeRole({
      partyGtid: String(body?.partyGtid || ""),
      role: String(body?.role || ""),
      scopeType: String(body?.scopeType || ""),
      scopeId: String(body?.scopeId || ""),
      revokedByGtid: String(body?.revokedByGtid || ""),
      reason: body?.reason ? String(body.reason) : undefined,
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/party-identity/revoke] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

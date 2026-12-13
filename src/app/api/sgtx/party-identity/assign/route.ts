// SGTX — §1 Party Identity: assign a party role on a scope.
// POST /api/sgtx/party-identity/assign  body: {
//   partyGtid, role, scopeType, scopeId, ustn?, legalNameSnapshot?,
//   authorityProof?, authorityExpiresAt?, effectiveUntil?, actorGtid?
// }
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { assignRole } from "@/lib/sgtx/party-identity";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await assignRole({
      partyGtid: String(body?.partyGtid || ""),
      role: String(body?.role || ""),
      scopeType: String(body?.scopeType || ""),
      scopeId: String(body?.scopeId || ""),
      ustn: body?.ustn ? String(body.ustn) : undefined,
      legalNameSnapshot: body?.legalNameSnapshot ? String(body.legalNameSnapshot) : undefined,
      authorityProof: body?.authorityProof ? String(body.authorityProof) : undefined,
      authorityExpiresAt: body?.authorityExpiresAt ? String(body.authorityExpiresAt) : undefined,
      effectiveUntil: body?.effectiveUntil ? String(body.effectiveUntil) : undefined,
      actorGtid: body?.actorGtid ? String(body.actorGtid) : undefined,
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/party-identity/assign] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

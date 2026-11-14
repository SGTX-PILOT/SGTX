// SGTX — §1 Party Identity: delegated authority (POA/MANDATE/APPOINTMENT/
// SUBSTITUTION) — grant and check.
// POST /api/sgtx/party-identity/delegated-authority  body: {
//   principalGtid, delegateGtid, authorityType, scopeDescription,
//   limitations?, grantedByGtid, validUntil?, metadata?
// }
// GET /api/sgtx/party-identity/delegated-authority?delegateGtid=X
//   → checkDelegatedAuthority (expiry evaluation + parsed limitations)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { grantDelegatedAuthority, checkDelegatedAuthority } from "@/lib/sgtx/party-identity";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const delegateGtid = url.searchParams.get("delegateGtid") || "";
    if (!delegateGtid) {
      return NextResponse.json({ ok: false, error: "delegateGtid query param required" }, { status: 400 });
    }
    const result = await checkDelegatedAuthority({ delegateGtid });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/party-identity/delegated-authority] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const result = await grantDelegatedAuthority({
      principalGtid: String(body?.principalGtid || ""),
      delegateGtid: String(body?.delegateGtid || ""),
      authorityType: String(body?.authorityType || ""),
      scopeDescription: String(body?.scopeDescription || ""),
      limitations: (body?.limitations ?? undefined) as any,
      grantedByGtid: String(body?.grantedByGtid || ""),
      validUntil: body?.validUntil ? String(body.validUntil) : undefined,
      metadata: (body?.metadata ?? undefined) as any,
    });
    if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/party-identity/delegated-authority] POST failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

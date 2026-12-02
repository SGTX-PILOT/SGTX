// SGTX — §1 Party Identity: public reference catalog.
// GET /api/sgtx/party-identity/catalog
// Returns the 18 party roles, the 6 role scope types and the 4 delegated
// authority types (no auth requirement — demo mode reference).
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { PARTY_ROLES, ROLE_SCOPE_TYPES, AUTHORITY_TYPES } from "@/lib/sgtx/party-identity";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    return NextResponse.json({
      ok: true,
      roles: PARTY_ROLES,
      roleCount: PARTY_ROLES.length,
      scopeTypes: ROLE_SCOPE_TYPES,
      scopeTypeCount: ROLE_SCOPE_TYPES.length,
      authorityTypes: AUTHORITY_TYPES,
      authorityTypeCount: AUTHORITY_TYPES.length,
    });
  } catch (e: any) {
    logger.error("[api/party-identity/catalog] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

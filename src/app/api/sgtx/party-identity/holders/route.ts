// SGTX — §1 Party Identity: role-holder queries.
// GET /api/sgtx/party-identity/holders?role=&scopeType=&scopeId=
//   → who holds role X on scope Y (ACTIVE only)
// GET /api/sgtx/party-identity/holders?partyGtid=&ustn=
//   → all ACTIVE roles a party holds (optionally filtered by ustn)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getRoleHolders, resolvePartyRoles } from "@/lib/sgtx/party-identity";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const role = url.searchParams.get("role") || "";
    const scopeType = url.searchParams.get("scopeType") || "";
    const scopeId = url.searchParams.get("scopeId") || "";
    const partyGtid = url.searchParams.get("partyGtid") || "";
    const ustn = url.searchParams.get("ustn") || undefined;

    // Mode 1: resolve all roles held by one party.
    if (partyGtid) {
      const result = await resolvePartyRoles({ partyGtid, ustn });
      if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
      return NextResponse.json(result);
    }

    // Mode 2: who holds role X on scope Y (all three params together).
    if (role || scopeType || scopeId) {
      if (!role || !scopeType || !scopeId) {
        return NextResponse.json(
          { ok: false, error: "role, scopeType and scopeId are required together" },
          { status: 400 },
        );
      }
      const result = await getRoleHolders({ role, scopeType, scopeId });
      if (!result.ok) return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: 400 });
      return NextResponse.json(result);
    }

    return NextResponse.json(
      { ok: false, error: "provide role+scopeType+scopeId (holders) or partyGtid (resolve)" },
      { status: 400 },
    );
  } catch (e: any) {
    logger.error("[api/party-identity/holders] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

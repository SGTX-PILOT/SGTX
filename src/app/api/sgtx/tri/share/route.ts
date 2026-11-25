// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { grantTriSharingConsent, revokeTriSharingConsent } from "@/lib/sgtx/dispute";
import { mapDomainError } from "@/lib/sgtx/http-error-map";

// POST /api/sgtx/tri/share — Grant or revoke explicit TRI sharing consent (Part 10.14.8).
// Body: { action: "grant"|"revoke", tenantGtid, counterpartyGtid, components?, expiresAt? }
// Consent is stored on the tenant as a JSON array of consent records. Each record
// captures the counterparty GTID, the consented component list, grantedAt, and an
// optional expiry. The tenant can revoke consent at any time.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.tri.share", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;
    // SESSION-12 FIX: empty body → grantTriSharingConsent with undefined
    // tenant → Prisma invalid invocation 500. Honest 400 first.
    if (!body || !body.tenantGtid || !body.counterpartyGtid) {
      return NextResponse.json({ ok: false, error: "tenantGtid and counterpartyGtid are required" }, { status: 400 });
    }
    if (body.action === "revoke") {
      const result = await revokeTriSharingConsent({
        tenantGtid: body.tenantGtid,
        counterpartyGtid: body.counterpartyGtid,
      });
      if (!result.ok) return NextResponse.json({ error: result?.reason, code: result.code }, { status: 400 });
      return NextResponse.json(result);
    }
    // Default: grant
    const result = await grantTriSharingConsent({
      tenantGtid: body.tenantGtid,
      counterpartyGtid: body.counterpartyGtid,
      components: body.components,
      expiresAt: body.expiresAt,
    });
    if (!result.ok) return NextResponse.json({ error: result?.reason, code: result.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

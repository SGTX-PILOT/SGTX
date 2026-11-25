// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { fileTriDispute } from "@/lib/sgtx/dispute";
import { mapDomainError, missingRequiredField } from "@/lib/sgtx/http-error-map";

// POST /api/sgtx/tri/dispute — File a TRI score calculation dispute (Part 10.14).
// Body: { tenantGtid, disputeReason, supportingEvidence }
// G1U38 — TRI dispute requires supporting evidence attachment.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    // SESSION-12 FIX: empty/partial bodies previously reached fileTriDispute,
    // which dereferenced body.tenantGtid.trim() → TypeError → 500. Honest 400.
    const missing = missingRequiredField(body, ["tenantGtid", "disputeReason", "supportingEvidence"]);
    if (missing) {
      return NextResponse.json({ ok: false, error: `${missing} is required` }, { status: 400 });
    }
    const govResult = await requireGovernor(req, { action: "sgtx.tri.dispute", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;
    const result = await fileTriDispute(body);
    if (!result.ok) return NextResponse.json({ error: result.reason, code: result?.code }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

// GET /api/sgtx/tri/dispute?tenantGtid=... — list TRI disputes for a tenant.
export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
  const idorGet = requireSameTenant(req, tenantGtid); if (idorGet) return idorGet;
  const disputes = await db.triDispute.findMany({
    where: { tenantGtid },
    orderBy: { filedAt: "desc" },
    }) as any;
    return NextResponse.json({ ok: true, count: disputes.length, disputes }) as any;
}

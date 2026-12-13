// SGTX — Party financial standing + service hold endpoint (Master Logistics Baseline §4).
// GET  /api/sgtx/party-standing?gtid=SGTX-EG-TRD-002139-7F3A
//   → 11-state standing assessment + §4.2 service-hold effects matrix.
// POST /api/sgtx/party-standing  body: { action: "assert-not-on-hold", gtid, actionKind }
//   → per-action hold gate (NEW_REQUEST | NEW_QUOTE | ... ).
// POST body: { action: "approve-extension", invoiceId, approverGtid, newDueDate, reason, contractReference? }
//   → §4.1 beneficiary-only extension authority.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { assessPartyStanding, assertNotOnServiceHold, approveBeneficiaryExtension } from "@/lib/sgtx/party-standing";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const gtid = req.nextUrl.searchParams.get("gtid");
    if (!gtid) {
      return NextResponse.json({ error: "gtid query parameter required" }, { status: 400 });
    }
    const horizonDays = Number(req.nextUrl.searchParams.get("horizonDays")) || 7;
    const assessment = await assessPartyStanding(gtid, horizonDays);
    return NextResponse.json(assessment, {
      status: assessment.onServiceHold ? 200 : 200, // assessment is informational; the hold gates are per-action
    });
  } catch (e: any) {
    logger.error("[api/party-standing] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

const HOLD_ACTION_KINDS = new Set([
  "NEW_REQUEST", "NEW_QUOTE", "NEW_COMMERCIAL_COMMITMENT", "NEW_TRANSPORT_ORDER",
  "NEW_DISPATCH", "NEW_CREDIT_UTILIZATION", "NEW_RELEASE_ELIGIBILITY",
]);

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    const action = body?.action;

    if (action === "assert-not-on-hold") {
      const gtid = String(body?.gtid || "");
      const kind = String(body?.actionKind || "");
      if (!gtid || !HOLD_ACTION_KINDS.has(kind)) {
        return NextResponse.json({ error: "gtid + actionKind required (NEW_REQUEST|NEW_QUOTE|NEW_COMMERCIAL_COMMITMENT|NEW_TRANSPORT_ORDER|NEW_DISPATCH|NEW_CREDIT_UTILIZATION|NEW_RELEASE_ELIGIBILITY)" }, { status: 400 });
      }
      const gate = await assertNotOnServiceHold(gtid, kind as any);
      if (!gate.allowed) {
        return NextResponse.json({ allowed: false, reason: gate.reason, standing: gate.standing }, { status: 423 }); // 423 Locked — service hold
      }
      return NextResponse.json({ allowed: true });
    }

    if (action === "approve-extension") {
      const result = await approveBeneficiaryExtension({
        invoiceId: String(body?.invoiceId || ""),
        approverGtid: String(body?.approverGtid || ""),
        newDueDate: body?.newDueDate ? new Date(String(body.newDueDate)) : new Date(),
        reason: String(body?.reason || ""),
        contractReference: body?.contractReference ? String(body.contractReference) : undefined,
      });
      if (!result.ok) {
        const status = result.code === "EXTENSION_AUTHORITY_DENIED" ? 403 : 400;
        return NextResponse.json({ error: result.reason, code: result.code }, { status });
      }
      return NextResponse.json(result);
    }

    return NextResponse.json({ error: "action must be assert-not-on-hold | approve-extension" }, { status: 400 });
  } catch (e: any) {
    logger.error("[api/party-standing] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

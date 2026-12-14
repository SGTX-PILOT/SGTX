// 3B.7.4 — Deferred Government Fees (list only; trigger retired under v21.2.10 §20.2)
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  const ustn = req.nextUrl.searchParams.get("ustn");
  const status = req.nextUrl.searchParams.get("status");
  const where: any = {};
  if (tenantGtid) where.OR = [{ payerGtid: tenantGtid }, { payeeGtid: tenantGtid }];
  if (ustn) where.ustn = ustn;
  if (status) where.status = status;
  const fees = await db.deferredFee.findMany({ where, orderBy: { createdAt: "desc" } });
  return NextResponse.json({ fees, total: fees.length });
}

// RETIRED (v21.2.10 §20.2, 2026-12-14 audit FA-6): no fee calculation,
// collection or remittance is active in the synthetic MVP. The fee stack is
// gated behind the §20.2 activation process (versioned change request + legal
// review). GET (read-only fee ledger) remains available.
export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/deferred-fees",
    blueprintRef: "v21.2.10 §20.1-§20.2 / §2.5 scope-change rule",
    reason:
      "Fee triggering/collection is disabled in the synthetic MVP; the D-1 1.5% baseline is a recorded policy reference, not an active entitlement.",
    alternative:
      "Fee activation requires the §20.2 gate (legal/tax/accounting review + explicit commercial acceptance) — none exists yet.",
  });
}

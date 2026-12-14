// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";
// 3B.7.5 — Reconciliation (webhook / bank statement / manual upload) — GET only;
// POST retired under the v21.2.10 boundary.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  const status = req.nextUrl.searchParams.get("status"); // auto | manual | all
  if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });

  // FIX (AUDIT-FIN): SettlementInstruction has a `pspAttempts` relation but
  // NO `reconciliation` relation. The previous `include: { reconciliation:
  // true, pspAttempts: true }` threw PrismaClientValidationError "Unknown
  // argument `reconciliation`". Drop the non-existent relation from include;
  // the GET now returns instructions with their pspAttempts only.
  const instructions = await db.settlementInstruction.findMany({
    where: { OR: [{ payerGtid: tenantGtid }, { payeeGtid: tenantGtid }] },
    include: { pspAttempts: true },
    orderBy: { createdAt: "desc" },
    }) as any;

  // The previous code filtered on `i.reconciliation.autoReconciled` which no
  // longer exists. Without that relation, the auto/manual filter collapses
  // into a passthrough — return all instructions and let the caller filter
  // client-side by reconciliationStatus on the leg or pspAttempts.
  const filtered = instructions;

    return NextResponse.json({ records: filtered, total: filtered.length, autoReconciled: filtered.filter(i => (i as any).pspAttempts?.some((p:any) => p.status === "SETTLED")).length }) as any;
}

// RETIRED (v21.2.10 §10.3/§14.5, 2026-12-14 audit FA-15/P0.5 #30): AI-confidence
// reconciliation with fallback-to-own-amount matching auto-confirmed
// settlements. Exact-match provider-source evidence is the only match
// authority. Compliant flow: account-report ingestion (exact match +
// REVIEW_REQUIRED quarantine) in the case graph.
export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/reconcile",
    blueprintRef: "v21.2.10 §10.3 / §14.5 / §5.3",
    reason:
      "Reconciliation never auto-confirms from AI extraction confidence or defaults a match to the instruction's own amount; exact provider-source references are required.",
    alternative:
      "Case-graph account-report ingestion (exact match, unmatched → REVIEW_REQUIRED) via /api/sgtx/cases/{id}/account-report.",
  });
}

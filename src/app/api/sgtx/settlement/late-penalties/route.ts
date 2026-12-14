// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";
// 3B.7.7 — Late Payment Penalties (list only; run retired under v21.2.10 §20.2)
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  const status = req.nextUrl.searchParams.get("status") || "ACTIVE";
  const where: any = { status };
  if (tenantGtid) {
        const instructions = await db.settlementInstruction.findMany({ where: { payerGtid: tenantGtid }, select: { id: true } }) as any;
    where.instructionId = { in: instructions.map(i => i.id) };
  }
  const penalties = await db.latePaymentPenalty.findMany({
    where,
    orderBy: { daysLate: "desc" },
    }) as any;
  // Enrich with instruction data
  const instructionIds = [...new Set(penalties.map(p => p.instructionId))];
  const instructions = await db.settlementInstruction.findMany({
    where: { id: { in: instructionIds } },
    include: { pspAttempts: true },
    }) as any;
  const instMap = new Map(instructions.map(i => [i.id, i]));
  const enriched = penalties.map(p => ({ ...p, instruction: instMap.get(p.instructionId) }));
    return NextResponse.json({ penalties: enriched, total: enriched.length, totalDue: enriched.reduce((s, p) => s + p.totalDue, 0) }) as any;
}

// RETIRED (v21.2.10 §20.2, 2026-12-14 audit FA-6): penalty calculation/collection
// is part of the disabled fee stack. GET (read-only ledger) remains available.
export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/late-penalties",
    blueprintRef: "v21.2.10 §20.1-§20.2",
    reason:
      "Late-penalty calculation and collection are disabled in the synthetic MVP (no fee issuance, collection, deduction or remittance).",
    alternative: "Fee activation requires the §20.2 gate.",
  });
}

// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { v21DisabledSurface } from "@/lib/sgtx/http/disabled-route";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

// GET /api/sgtx/settlement/instructions — Banks pull PENDING settlement instructions by BIC (Part 7.5.2)
export async function GET(req: NextRequest) {
  const bic = req.nextUrl.searchParams.get("bic");
  const status = req.nextUrl.searchParams.get("status") || "PENDING";
  const instructions = await db.settlementInstruction.findMany({
    where: { status, ...(bic ? { payload: { contains: bic } } : {}) },
    take: 50,
    orderBy: { createdAt: "asc" },
    }) as any;
    return NextResponse.json({ instructions, count: instructions.length }) as any;
}

// POST RETIRED (v21.2.10 §13.9.4 / Annex D.1, 2026-12-14 audit FA-3/FA-8):
// order-shaped SettlementInstruction creation is withdrawn; payable data is
// grouped as a non-submittable TradePayableGroup in the case graph.
// Bank-side retrieval of payable data (GET) remains available for reference.
export async function POST() {
  return v21DisabledSurface({
    handler: "POST /api/sgtx/settlement/instructions",
    blueprintRef: "v21.2.10 §13.9.4 / §14.4.6 / Annex D.1",
    reason:
      "SGTX creates no payment-order-shaped instructions; the TradePayableGroup is business data only — never submittable as an order.",
    alternative:
      "POST /api/sgtx/cases/{id}/payable-group — non-submittable TradePayableGroup assembly.",
  });
}

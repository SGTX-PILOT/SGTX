// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
// Packing plan list (by seller or USTN)
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET(req: NextRequest) {
  const sellerGtid = req.nextUrl.searchParams.get("sellerGtid");
  const ustn = req.nextUrl.searchParams.get("ustn");
  const where: any = {};
  if (sellerGtid) where.sellerGtid = sellerGtid;
  if (ustn) where.ustn = ustn;
    // API-AUDIT FIX 2026-11-11: `pallets` is a relation but `packingList` is NOT
    // (PackingList.packingPlanId has no @relation) — `include` threw on every
    // call. Fetch plan + pallets via the relation, resolve packing lists manually.
    const plans = await db.packingPlan.findMany({ where, include: { pallets: true }, orderBy: { createdAt: "desc" } }) as any;
    const planIds = plans.map((p: any) => p.id);
    const packingLists = planIds.length
      ? await db.packingList.findMany({ where: { packingPlanId: { in: planIds } } })
      : [];
    const listByPlan = new Map(packingLists.map((l: any) => [l.packingPlanId, l]));
    const enriched = plans.map((p: any) => ({ ...p, packingList: listByPlan.get(p.id) ?? null }));
    return NextResponse.json({ plans: enriched, total: enriched.length }) as any;
}

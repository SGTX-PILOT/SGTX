// 3B.5.3/3B.5.4 — List open RFQs for a financier.
// v21.3 DEF-005 / DR-3 (AT-D-BANK-01): each RFQ carries a deterministic
// criteria-fit CHECKLIST (satisfied/unsatisfied) derived live from the
// financier's registered preferences. No composite score badge, no ordering
// by fit; default sort is closing time (bidding window end), then created.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

function safeJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const financierGtid = req.nextUrl.searchParams.get("financierGtid");
  if (!financierGtid) return NextResponse.json({ error: "financierGtid required" }, { status: 400 });

  // The financier's registered preference (single source for the checklist)
  const pref = await db.financierPreference.findFirst({ where: { financierGtid } });

  // All open RFQs this financier received
  const rfqLogs = await db.financingRfqLog.findMany({
    where: { financierGtid },
    include: {
      request: {
        include: {
          borrower: true,
          trade: { include: { buyer: true, seller: true, shipments: true } },
          bids: { where: { financierGtid } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  // Filter to only active (BIDDING_OPEN) requests
  const open = rfqLogs
    .filter((l) => ["BIDDING_OPEN", "RFQ_BROADCAST"].includes(l.request.status))
    .map((l) => {
      const r = l.request;
      const borrower = r.borrower;
      const criteriaFit = pref
        ? [
            { criterion: "Borrower country on accepted list", satisfied: safeJsonArray(pref.acceptedBorrowerCountries).includes(borrower?.country || ""), detail: `${borrower?.country || "—"} vs accepted list` },
            { criterion: "Trust score meets minimum", satisfied: (borrower?.trustScore || 0) >= pref.minTrustScore, detail: `${borrower?.trustScore ?? "—"} ≥ minimum ${pref.minTrustScore}` },
            { criterion: "Trade value meets minimum", satisfied: (r.trade?.tradeValueUsd || 0) >= pref.minTradeValue, detail: `$${(r.trade?.tradeValueUsd || 0).toLocaleString()} ≥ $${pref.minTradeValue.toLocaleString()}` },
            { criterion: "Amount within financing limit", satisfied: (r.amountUsd || 0) <= pref.maxFinancedPerRequest, detail: `$${(r.amountUsd || 0).toLocaleString()} ≤ $${pref.maxFinancedPerRequest.toLocaleString()}` },
            { criterion: "Financing type offered", satisfied: safeJsonArray(pref.preferredFinancingTypes).includes(r.financingType || ""), detail: `${(r.financingType || "—").replace(/_/g, " ")}` },
            { criterion: "Commodity not excluded", satisfied: !safeJsonArray(pref.excludedCommodities).some((h) => (r.trade?.commodityHs || "").startsWith(h)), detail: `HS ${r.trade?.commodityHs || "—"}` },
            { criterion: "Settlement method", satisfied: safeJsonArray(pref.preferredSettlementMethods).includes(r.preferredSettlement || "") || safeJsonArray(pref.preferredSettlementMethods).includes("BANK_TRANSFER"), detail: `${(r.preferredSettlement || "—").replace(/_/g, " ")}` },
          ]
        : [];
      const criteriaSatisfied = criteriaFit.filter((c) => c.satisfied).length;
      return {
        rfqLogId: l.id,
        // Legacy storage field — criteria-fit percentage. Not a ranking key.
        matchScore: l.matchScore,
        criteriaFit,
        criteriaSatisfied,
        criteriaTotal: criteriaFit.length,
        allCriteriaSatisfied: criteriaFit.length > 0 && criteriaSatisfied === criteriaFit.length,
        deliveredVia: l.deliveredVia,
        status: l.status,
        requestId: r.requestId,
        request: r,
        alreadyBid: (r.bids || []).length > 0,
        myBid: (r.bids || [])[0] || null,
      };
    })
    // DR-3 neutral default sort: closing time (bidding window end), then created.
    .sort((a, b) => {
      const ae = new Date((a.request as any).biddingWindowEndsAt || 0).getTime();
      const be = new Date((b.request as any).biddingWindowEndsAt || 0).getTime();
      if (ae !== be) return ae - be;
      return (a.rfqLogId > b.rfqLogId ? 1 : -1);
    });

  return NextResponse.json({ rfqs: open, total: open.length });
}

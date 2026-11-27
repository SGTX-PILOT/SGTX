// ═══════════════════════════════════════════════════════════════════════════
// SGTX — N6 AI Document Compliance Checker API
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/doc-compliance
//   → network stats + recent checks
//
// GET  /api/sgtx/doc-compliance?ustn=SGTX-…
//   → all persisted document checks for one trade
//
// POST /api/sgtx/doc-compliance  body: { action: "check", ustn, docType? }
//   → runs the rule battery (+ optional 5-provider consensus adjudication of
//     WARN findings) and persists DocumentCheck rows per doc type.
//     docType (optional): INVOICE | BILL_OF_LADING | CERT_OF_ORIGIN |
//     PACKING_LIST (common aliases accepted). Omitted → full 4-doc check.
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  docStats,
  listChecks,
  checksForTrade,
  runFullCheck,
  normalizeDocType,
  DOC_TYPES,
} from "@/lib/sgtx/doc-compliance";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const checks = await checksForTrade(ustn);
      const { db } = await import("@/lib/db");
      const trade = await db.trade.findUnique({
        where: { ustn },
        select: {
          ustn: true,
          status: true,
          tradeValueUsd: true,
          currency: true,
          buyerGtid: true,
          sellerGtid: true,
          incoterm: true,
          originCountry: true,
          destCountry: true,
        },
      });
      if (!trade && checks.length === 0) {
        return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
      }
      return NextResponse.json({
        ok: true,
        ustn,
        trade,
        checks,
      });
    }

    const [stats, recentChecks] = await Promise.all([docStats(), listChecks(20)]);
    return NextResponse.json({
      ok: true,
      stats,
      recentChecks,
    });
  } catch (e: any) {
    logger.error("[api/doc-compliance] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });

    const action = body?.action;
    if (action !== "check") {
      return NextResponse.json({ error: 'action must be "check"' }, { status: 400 });
    }

    const ustn = String(body?.ustn || "");
    if (!ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }

    let docType: ReturnType<typeof normalizeDocType> | undefined;
    if (body?.docType !== undefined && body?.docType !== null && String(body?.docType).trim() !== "") {
      docType = normalizeDocType(body?.docType);
    }

    const report = await runFullCheck(ustn, docType);

    return NextResponse.json({
      ok: true,
      ustn,
      checkedDocTypes: report.results.map((r) => r.docType),
      availableDocTypes: DOC_TYPES,
      trade: report.trade,
      provider: report.provider,
      adjudication: report.adjudication,
      results: report.results,
      aggregate: report.aggregate,
    });
  } catch (e: any) {
    logger.error("[api/doc-compliance] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

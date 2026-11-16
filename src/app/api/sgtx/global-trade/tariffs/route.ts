// GET /api/sgtx/global-trade/tariffs — product-tariff database
//   ?reporter=EGY (required) &product=01-05_Animal|Total|220300 &year=&indicator=&scope=SECTION|HS6
//   Without product: latest-year section profile
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const reporter = sp.get("reporter")?.trim().toUpperCase();
    if (!reporter) {
      return NextResponse.json({ ok: false, error: "query parameter 'reporter' (ISO3) is required" }, { status: 400 });
    }
    const product = sp.get("product")?.trim();
    const indicator = sp.get("indicator")?.trim();
    const year = sp.get("year") ? parseInt(sp.get("year")!, 10) : null;
    const scope = sp.get("scope")?.trim() ?? "SECTION";
    const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(200, Math.max(1, parseInt(sp.get("pageSize") ?? "50", 10) || 50));

    const where: any = { reporterIso3: reporter, scope };
    if (product) where.productCode = product;
    if (indicator) where.indicator = indicator;
    if (year != null && !isNaN(year)) where.year = year;

    const total = await db.productTariffRule.count({ where });
    const rows = await db.productTariffRule.findMany({
      where,
      orderBy: [{ year: "desc" }, { productCode: "asc" }, { indicator: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return NextResponse.json({
      ok: true, count: total, page, pageSize,
      tariffs: rows.map((r) => ({
        reporterIso3: r.reporterIso3, partnerIso3: r.partnerIso3, scope: r.scope,
        productCode: r.productCode, productName: r.productName, year: r.year,
        indicator: r.indicator, value: r.value, unit: r.unit,
        dataSource: r.dataSource, source: r.source, syncedAt: r.syncedAt,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

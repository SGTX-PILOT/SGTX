// GET /api/sgtx/global-trade/needs — what each jurisdiction imports (product needs)
//   ?country=EGY [&year=] [&direction=IMPORT|EXPORT] [&top=N]
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const country = sp.get("country")?.trim().toUpperCase();
    const direction = sp.get("direction")?.trim().toUpperCase() === "EXPORT" ? "EXPORT" : "IMPORT";
    const top = Math.min(20, Math.max(1, parseInt(sp.get("top") ?? "16", 10) || 16));

    if (!country) {
      // aggregate view: latest-year total import values across the registry
      const rows = await db.countryTradeNeed.findMany({
        where: { direction: "IMPORT", productCode: "Total" },
        orderBy: { valueUsd1000: "desc" },
        take: 250,
      });
      const seen = new Set<string>();
      const latest = rows.filter((r) => {
        if (seen.has(r.countryIso3)) return false;
        seen.add(r.countryIso3);
        return true;
      });
      return NextResponse.json({
        ok: true,
        count: latest.length,
        needs: latest.map((r) => ({
          countryIso3: r.countryIso3, year: r.year, valueUsd1000: r.valueUsd1000,
          valueUsd: Math.round(r.valueUsd1000 * 1000),
        })),
      });
    }

    const yearParam = sp.get("year") ? parseInt(sp.get("year")!, 10) : null;
    const latestTotal = await db.countryTradeNeed.findFirst({
      where: { countryIso3: country, direction, productCode: "Total" },
      orderBy: { year: "desc" },
    });
    const year = (yearParam != null && !isNaN(yearParam)) ? yearParam : latestTotal?.year;
    if (year == null) {
      return NextResponse.json({ ok: true, countryIso3: country, year: null, needs: [] });
    }

    const rows = await db.countryTradeNeed.findMany({
      where: { countryIso3: country, year, direction, productCode: { not: "Total" } },
      orderBy: { valueUsd1000: "desc" },
      take: top,
    });
    return NextResponse.json({
      ok: true,
      countryIso3: country, year, direction,
      totalUsd1000: latestTotal?.year === year ? latestTotal.valueUsd1000 : null,
      needs: rows.map((r) => ({
        productCode: r.productCode, productName: r.productName,
        valueUsd1000: r.valueUsd1000, valueUsd: Math.round(r.valueUsd1000 * 1000),
        sharePct: r.sharePct, source: r.source,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/global-trade/taxes — worldwide consumption-tax rules
//   ?country=EG (ISO2) → full history for one jurisdiction
//   ?current=true      → current standard rate per jurisdiction (compact map)
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const country = sp.get("country")?.trim().toUpperCase();
    const current = sp.get("current") === "true";
    const taxType = sp.get("taxType")?.trim();

    if (current) {
      // current standard rates per jurisdiction — read latest standard row per country
      const rows = await db.countryTaxRule.findMany({
        where: { taxType: taxType ?? "VAT_GST", rateType: "standard" },
        orderBy: [{ countryIso2: "asc" }, { effectiveFrom: "desc" }],
      });
      const latest = new Map<string, any>();
      for (const r of rows) {
        const key = r.countryIso2;
        const prev = latest.get(key);
        // prefer open-ended (effectiveTo null) then latest effectiveFrom.
        // effectiveFrom is nullable — an undated rule never outranks a dated one.
        const better = !prev ||
          (prev.effectiveTo !== null && r.effectiveTo === null) ||
          (prev.effectiveTo === r.effectiveTo && (r.effectiveFrom?.getTime() ?? 0) > (prev.effectiveFrom?.getTime() ?? 0));
        if (better) latest.set(key, r);
      }
      return NextResponse.json({
        ok: true,
        count: latest.size,
        rates: [...latest.entries()].map(([iso2, r]) => ({
          countryIso2: iso2, countryIso3: r.countryIso3, rate: r.rate,
          effectiveFrom: r.effectiveFrom, source: r.source,
        })),
      });
    }

    const where: any = {};
    if (country) where.countryIso2 = country;
    if (taxType) where.taxType = taxType;
    const rows = await db.countryTaxRule.findMany({
      where,
      orderBy: [{ countryIso2: "asc" }, { effectiveFrom: "desc" }],
      take: country ? 60 : 400,
    });
    return NextResponse.json({
      ok: true,
      count: rows.length,
      taxes: rows.map((r) => ({
        countryIso2: r.countryIso2, countryIso3: r.countryIso3,
        taxType: r.taxType, rateType: r.rateType, rate: r.rate,
        currency: r.currency, effectiveFrom: r.effectiveFrom, effectiveTo: r.effectiveTo,
        notes: r.notes, source: r.source,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

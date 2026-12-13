// GET /api/sgtx/global-trade/countries/{iso3} — full jurisdiction dossier:
// registry profile + macro + taxes + tariffs + needs + treaties + corridors
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

function safeJson(s: string | null, fallback: any = null) {
  if (!s) return fallback;
  try { return JSON.parse(s); } catch { return fallback; }
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ iso3: string }> },
) {
  try {
    const { iso3: raw } = await params;
    const iso3 = raw.toUpperCase();
    const country = await db.globalCountry.findUnique({ where: { iso3 } });
    if (!country) {
      return NextResponse.json({ ok: false, error: `jurisdiction ${iso3} not found in registry` }, { status: 404 });
    }

    // Latest tariff profile (all products) across available years
    const tariffs = await db.productTariffRule.findMany({
      where: { reporterIso3: iso3, scope: "SECTION", productCode: "Total" },
      orderBy: { year: "desc" },
      take: 48,
    });
    // Section-level applied tariffs for the latest available year
    const latestYear = tariffs.find((t) => t.indicator === "AHS-SMPL-AVRG")?.year ?? null;
    const sectionTariffs = latestYear
      ? await db.productTariffRule.findMany({
          where: { reporterIso3: iso3, year: latestYear, indicator: "AHS-SMPL-AVRG", productCode: { not: "Total" } },
          orderBy: { productCode: "asc" },
        })
      : [];

    // Latest-year import needs (product sections, descending value)
    const needLatest = await db.countryTradeNeed.findFirst({
      where: { countryIso3: iso3, direction: "IMPORT", productCode: "Total" },
      orderBy: { year: "desc" },
    });
    const needs = needLatest
      ? await db.countryTradeNeed.findMany({
          where: { countryIso3: iso3, year: needLatest.year, direction: "IMPORT", productCode: { not: "Total" } },
          orderBy: { valueUsd1000: "desc" },
        })
      : [];
    const exportsTotal = await db.countryTradeNeed.findFirst({
      where: { countryIso3: iso3, direction: "EXPORT", productCode: "Total" },
      orderBy: { year: "desc" },
    });

    // Current consumption-tax rules
    const taxes = await db.countryTaxRule.findMany({
      where: { countryIso2: country.iso2 },
      orderBy: [{ rateType: "asc" }, { effectiveFrom: "desc" }],
      take: 20,
    });
    const currentStandard = taxes.find((t) => t.rateType === "standard" && t.effectiveTo === null)
      ?? taxes.find((t) => t.rateType === "standard");

    // Treaties this jurisdiction belongs to
    const treaties = await db.tradeTreaty.findMany({
      where: { members: { contains: `"${iso3}"` } },
      orderBy: { entryForceYear: "desc" },
      take: 40,
      select: { destaNumber: true, name: true, entryForceYear: true, typememb: true, wtoListed: true, memberCount: true, regioncon: true },
    });

    // Corridor relations (treaties in force with other jurisdictions)
    const corridorsFrom = await db.corridorRelation.findMany({
      where: { fromIso3: iso3 },
      select: { toIso3: true, treatyName: true, relationType: true, entryForceYear: true },
      take: 200,
    });
    const corridorCount = await db.corridorRelation.count({ where: { fromIso3: iso3 } });
    const partnerCount = new Set(corridorsFrom.map((c) => c.toIso3)).size;

    return NextResponse.json({
      ok: true,
      country: {
        iso2: country.iso2, iso3: country.iso3, unM49: country.unM49,
        name: country.name, officialName: country.officialName,
        region: country.region, subregion: country.subregion, capital: country.capital,
        currencies: safeJson(country.currencies, []), languages: safeJson(country.languages, {}),
        borders: safeJson(country.borders, []), areaKm2: country.areaKm2,
        population: country.population, flagEmoji: country.flagEmoji,
        unMember: country.unMember, memberOf: safeJson(country.memberOf, {}),
        macro: safeJson(country.macro, null),
        source: country.source, syncedAt: country.syncedAt,
      },
      tariffs: {
        latestYear,
        total: tariffs.map((t) => ({ year: t.year, indicator: t.indicator, value: t.value, unit: t.unit })),
        sections: sectionTariffs.map((t) => ({ productCode: t.productCode, productName: t.productName, value: t.value })),
      },
      taxes: {
        currentStandardRate: currentStandard?.rate ?? null,
        currentStandardEffectiveFrom: currentStandard?.effectiveFrom ?? null,
        rules: taxes.map((t) => ({
          taxType: t.taxType, rateType: t.rateType, rate: t.rate,
          effectiveFrom: t.effectiveFrom, effectiveTo: t.effectiveTo, notes: t.notes, source: t.source,
        })),
      },
      needs: {
        year: needLatest?.year ?? null,
        importsTotalUsd1000: needLatest?.valueUsd1000 ?? null,
        exportsTotalUsd1000: exportsTotal?.valueUsd1000 ?? null,
        topImportSections: needs.map((n) => ({
          productCode: n.productCode, productName: n.productName,
          valueUsd1000: n.valueUsd1000, sharePct: n.sharePct,
        })),
      },
      treaties,
      corridors: {
        treatyPartnerCount: partnerCount,
        relationRows: corridorCount,
        sample: corridorsFrom.slice(0, 60),
      },
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

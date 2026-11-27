// GET /api/sgtx/global-trade/lookup — CORRIDOR INTELLIGENCE
// One query answers: what treaty governs from→to, which tariff applies (both
// directions), what consumption taxes both sides charge, and what the importer
// needs. This is the endpoint the corridor planner consumes.
//   ?from=EGY&to=DEU [&product=01-05_Animal] [&year=]
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

function safeJson(s: string | null, fallback: any = null) {
  if (!s) return fallback;
  try { return JSON.parse(s); } catch { return fallback; }
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const from = sp.get("from")?.trim().toUpperCase();
    const to = sp.get("to")?.trim().toUpperCase();
    const product = sp.get("product")?.trim() || null;
    const year = sp.get("year") ? parseInt(sp.get("year")!, 10) : null;
    if (!from || !to || !/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
      return NextResponse.json({ ok: false, error: "query parameters 'from' and 'to' (ISO3) are required" }, { status: 400 });
    }

    const [fromC, toC] = await Promise.all([
      db.globalCountry.findUnique({ where: { iso3: from } }),
      db.globalCountry.findUnique({ where: { iso3: to } }),
    ]);
    if (!fromC || !toC) {
      const missing = !fromC ? from : to;
      return NextResponse.json({ ok: false, error: `jurisdiction ${missing} not found in registry` }, { status: 404 });
    }

    // 1. treaty relations binding the corridor (both storage directions)
    const relations = await db.corridorRelation.findMany({
      where: { fromIso3: from, toIso3: to },
      orderBy: { entryForceYear: "desc" },
      take: 20,
    });

    // 2. tariffs: importer side (from importing from to) and reverse corridor
    const tariffWhereFrom = (p: string | null) => ({
      reporterIso3: from,
      scope: "SECTION" as const,
      ...(p ? { productCode: p } : { productCode: "Total" }),
    });
    const tariffWhereTo = (p: string | null) => ({
      reporterIso3: to,
      scope: "SECTION" as const,
      ...(p ? { productCode: p } : { productCode: "Total" }),
    });
    const [fromTariffs, toTariffs] = await Promise.all([
      db.productTariffRule.findMany({ where: tariffWhereFrom(product), orderBy: { year: "desc" }, take: 24 }),
      db.productTariffRule.findMany({ where: tariffWhereTo(product), orderBy: { year: "desc" }, take: 24 }),
    ]);
    const pickLatest = (rows: typeof fromTariffs, indicator: string) => {
      const sorted = rows.filter((r) => r.indicator === indicator).sort((a, b) => b.year - a.year);
      return sorted[0] ?? null;
    };

    // 3. current VAT/GST both sides
    const [fromTax, toTax] = await Promise.all([
      db.countryTaxRule.findMany({ where: { countryIso2: fromC.iso2, rateType: "standard" }, orderBy: { effectiveFrom: "desc" }, take: 1 }),
      db.countryTaxRule.findMany({ where: { countryIso2: toC.iso2, rateType: "standard" }, orderBy: { effectiveFrom: "desc" }, take: 1 }),
    ]);

    // 4. needs: latest total import values both sides
    const [fromNeed, toNeed] = await Promise.all([
      db.countryTradeNeed.findFirst({ where: { countryIso3: from, direction: "IMPORT", productCode: "Total" }, orderBy: { year: "desc" } }),
      db.countryTradeNeed.findFirst({ where: { countryIso3: to, direction: "IMPORT", productCode: "Total" }, orderBy: { year: "desc" } }),
    ]);

    // 5. WTO membership + blocs
    const fromMember = safeJson(fromC.memberOf, {});
    const toMember = safeJson(toC.memberOf, {});

    // Verdict: preferential treatment assessment
    const preferentialTreatment = relations.length > 0
      ? {
          eligible: true,
          strongest: relations[0]?.relationType ?? "PTA",
          treatyName: relations[0]?.treatyName ?? null,
          entryForceYear: relations[0]?.entryForceYear ?? null,
          note: "A preferential trade agreement binds this corridor — claim preference (e.g. EUR1/FORM-A certificate of origin) where rules of origin are met.",
        }
      : {
          eligible: false,
          strongest: "WTO_MFN",
          treatyName: null,
          entryForceYear: null,
          note: `No preferential treaty in the DESTA registry binds ${from}→${to}; MFN rates apply.`,
        };

    return NextResponse.json({
      ok: true,
      corridor: {
        from: {
          iso3: from, iso2: fromC.iso2, name: fromC.name, region: fromC.region,
          flagEmoji: fromC.flagEmoji, wtoMember: !!fromMember.wto,
          macro: safeJson(fromC.macro, null),
          vatGst: fromTax[0]?.rate ?? null,
          importNeedUsd1000: fromNeed?.valueUsd1000 ?? null, needYear: fromNeed?.year ?? null,
        },
        to: {
          iso3: to, iso2: toC.iso2, name: toC.name, region: toC.region,
          flagEmoji: toC.flagEmoji, wtoMember: !!toMember.wto,
          macro: safeJson(toC.macro, null),
          vatGst: toTax[0]?.rate ?? null,
          importNeedUsd1000: toNeed?.valueUsd1000 ?? null, needYear: toNeed?.year ?? null,
        },
        product,
        year: year ?? fromTariffs[0]?.year ?? toTariffs[0]?.year ?? null,
        tariffs: {
          // from-side: importing goods from `to`
          fromSide: {
            appliedSimpleAvg: pickLatest(fromTariffs, "AHS-SMPL-AVRG"),
            mfnSimpleAvg: pickLatest(fromTariffs, "MFN-SMPL-AVRG"),
            appliedWeightedAvg: pickLatest(fromTariffs, "AHS-WGHTD-AVRG"),
          },
          toSide: {
            appliedSimpleAvg: pickLatest(toTariffs, "AHS-SMPL-AVRG"),
            mfnSimpleAvg: pickLatest(toTariffs, "MFN-SMPL-AVRG"),
            appliedWeightedAvg: pickLatest(toTariffs, "AHS-WGHTD-AVRG"),
          },
        },
        treaties: relations.map((r) => ({
          relationType: r.relationType, treatyNumber: r.treatyNumber,
          treatyName: r.treatyName, entryForceYear: r.entryForceYear,
          wtoListed: r.wtoListed, regionBridge: r.regionBridge,
        })),
        preferentialTreatment,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/global-trade/countries — worldwide trading-jurisdiction registry
// Filters: ?q= (name/iso search), ?region=, ?subregion=, ?wto=true|false,
//          ?unMember=true, ?page= &pageSize= (default 1/24, max 300), ?sort=name|population|gdp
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
    const q = (sp.get("q") ?? "").trim().toLowerCase();
    const region = sp.get("region")?.trim();
    const subregion = sp.get("subregion")?.trim();
    const wto = sp.get("wto");
    const unMemberOnly = sp.get("unMember") === "true";
    const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(300, Math.max(1, parseInt(sp.get("pageSize") ?? "24", 10) || 24));
    const sort = sp.get("sort") ?? "name";

    const where: any = {};
    if (region) where.region = region;
    if (subregion) where.subregion = subregion;
    if (q) where.OR = [
      { name: { contains: q } },
      { officialName: { contains: q } },
      { iso2: { contains: q.toUpperCase() } },
      { iso3: { contains: q.toUpperCase() } },
    ];
    // unMemberOnly and WTO filtering need JSON evaluation — apply post-read
    const orderBy: any =
      sort === "population" ? { population: "desc" } :
      sort === "name" ? { name: "asc" } :
      sort === "area" ? { areaKm2: "desc" } : { name: "asc" };

    const total = await db.globalCountry.count({ where });
    const rows = await db.globalCountry.findMany({
      where,
      orderBy,
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    const mapped = rows
      .map((r: any) => ({
        iso2: r.iso2,
        iso3: r.iso3,
        unM49: r.unM49,
        name: r.name,
        officialName: r.officialName,
        region: r.region,
        subregion: r.subregion,
        capital: r.capital,
        currencies: safeJson(r.currencies, []),
        borders: safeJson(r.borders, []),
        languages: safeJson(r.languages, {}),
        areaKm2: r.areaKm2,
        population: r.population,
        flagEmoji: r.flagEmoji,
        unMember: r.unMember,
        memberOf: safeJson(r.memberOf, {}),
        macro: safeJson(r.macro, null),
        syncedAt: r.syncedAt,
        source: r.source,
      }))
      .filter((c: any) => {
        if (unMemberOnly && !c.unMember) return false;
        if (wto === "true" && !c.memberOf?.wto) return false;
        if (wto === "false" && c.memberOf?.wto) return false;
        return true;
      });

    return NextResponse.json({ ok: true, count: total, page, pageSize, countries: mapped });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

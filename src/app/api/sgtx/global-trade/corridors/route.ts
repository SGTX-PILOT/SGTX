// GET /api/sgtx/global-trade/corridors — treaty relations between trade corridors
//   ?from=EGY&to=DEU  → all treaties binding this corridor (both directions)
//   ?from=EGY         → every preferential relation from EGY (paged)
//   ?relationType=    → filter by CUSTOMS_UNION | BILATERAL_PTA | ...
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const from = sp.get("from")?.trim().toUpperCase();
    const to = sp.get("to")?.trim().toUpperCase();
    const relationType = sp.get("relationType")?.trim();
    const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(sp.get("pageSize") ?? "50", 10) || 50));

    if (!from) {
      return NextResponse.json({ ok: false, error: "query parameter 'from' (ISO3) is required" }, { status: 400 });
    }

    const where: any = { fromIso3: from };
    if (to) where.toIso3 = to;
    if (relationType) where.relationType = relationType;

    const total = await db.corridorRelation.count({ where });
    const rows = await db.corridorRelation.findMany({
      where,
      orderBy: [{ entryForceYear: "desc" }, { treatyNumber: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    // Corridor summary when both endpoints are given
    let summary: any = null;
    if (to) {
      const [fromC, toC] = await Promise.all([
        db.globalCountry.findUnique({ where: { iso3: from }, select: { name: true, region: true, flagEmoji: true } }),
        db.globalCountry.findUnique({ where: { iso3: to }, select: { name: true, region: true, flagEmoji: true } }),
      ]);
      summary = {
        from: { iso3: from, name: fromC?.name, region: fromC?.region, flag: fromC?.flagEmoji },
        to: { iso3: to, name: toC?.name, region: toC?.region, flag: toC?.flagEmoji },
        treatyCount: total,
        earliestEntryForceYear: rows.length ? Math.min(...rows.map((r) => r.entryForceYear ?? 9999)) : null,
        latestEntryForceYear: rows.length ? Math.max(...rows.map((r) => r.entryForceYear ?? 0)) : null,
        hasCustomsUnion: rows.some((r) => r.relationType === "CUSTOMS_UNION"),
        relationTypes: [...new Set(rows.map((r) => r.relationType))],
      };
    }

    return NextResponse.json({
      ok: true, count: total, page, pageSize, summary,
      relations: rows.map((r) => ({
        fromIso3: r.fromIso3, toIso3: r.toIso3, relationType: r.relationType,
        treatyNumber: r.treatyNumber, treatyName: r.treatyName,
        entryForceYear: r.entryForceYear, preferential: r.preferential,
        wtoListed: r.wtoListed, regionBridge: r.regionBridge,
        source: r.source, syncedAt: r.syncedAt,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

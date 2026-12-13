// GET /api/sgtx/global-trade/treaties — worldwide trade-treaty browser
// Filters: ?q=, ?member=ISO3, ?typememb=, ?yearFrom=, ?yearTo=, ?wtoListed=true, ?page=&pageSize=
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const q = (sp.get("q") ?? "").trim();
    const member = sp.get("member")?.trim().toUpperCase();
    const typememb = sp.get("typememb") ? parseInt(sp.get("typememb")!, 10) : null;
    const yearFrom = sp.get("yearFrom") ? parseInt(sp.get("yearFrom")!, 10) : null;
    const yearTo = sp.get("yearTo") ? parseInt(sp.get("yearTo")!, 10) : null;
    const wtoListed = sp.get("wtoListed") === "true";
    const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(sp.get("pageSize") ?? "25", 10) || 25));

    const where: any = {};
    if (q) where.name = { contains: q };
    if (member) where.members = { contains: `"${member}"` };
    if (typememb != null && !isNaN(typememb)) where.typememb = typememb;
    if (yearFrom != null && !isNaN(yearFrom)) where.entryForceYear = { gte: yearFrom };
    if (yearTo != null && !isNaN(yearTo)) {
      where.entryForceYear = where.entryForceYear ? { ...where.entryForceYear, lte: yearTo } : { lte: yearTo };
    }
    if (wtoListed) where.wtoListed = true;

    const total = await db.tradeTreaty.count({ where });
    const rows = await db.tradeTreaty.findMany({
      where,
      orderBy: [{ entryForceYear: "desc" }, { destaNumber: "asc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return NextResponse.json({
      ok: true,
      count: total, page, pageSize,
      treaties: rows.map((t) => ({
        destaNumber: t.destaNumber, name: t.name, entryType: t.entryType,
        year: t.year, entryForceYear: t.entryForceYear, typememb: t.typememb,
        regioncon: t.regioncon, wtoListed: t.wtoListed, wtoName: t.wtoName,
        members: JSON.parse(t.members || "[]"), memberCount: t.memberCount,
        source: t.source, syncedAt: t.syncedAt,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/sgtx/packaging/hs-codes?search=strawberries&chapter=8&limit=20
// Returns HS codes matching the search (keyword, description, or code)
export async function GET(req: NextRequest) {
  try {
    const search = req.nextUrl.searchParams.get("search") || "";
    const chapter = req.nextUrl.searchParams.get("chapter");
    const limit = Math.min(Number(req.nextUrl.searchParams.get("limit") || "50"), 200);

    const where: any = {};
    if (chapter) where.chapter = Number(chapter);
    if (search) {
      where.OR = [
        { hs: { contains: search } },
        { description: { contains: search } },
        { category: { contains: search } },
        { keywords: { contains: search } },
      ];
    }

    const codes = await db.hsCode.findMany({
      where,
      take: limit,
      orderBy: { hs: "asc" },
      select: {
        hs: true,
        description: true,
        chapter: true,
        section: true,
        category: true,
        unit: true,
        dutyRateGeneral: true,
      },
    });

    return NextResponse.json({ count: codes.length, codes });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

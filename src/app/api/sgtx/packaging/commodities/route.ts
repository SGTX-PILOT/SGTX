import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/sgtx/packaging/commodities — list all commodity packing defaults
// Returns packaging defaults (tare, cartons/pallet, etc.) for each commodity
export async function GET(req: NextRequest) {
  try {
    const commodities = await db.commodityPackingDefault.findMany({
      orderBy: { commodityName: "asc" },
    });
    return NextResponse.json({ count: commodities.length, commodities });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

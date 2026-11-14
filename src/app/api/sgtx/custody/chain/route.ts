// SGTX — §7 Custody: the ordered custody chain for a ustn with computed
// currentHolderGtid (last CONFIRMED transfer's toPartyGtid). CARGO and
// EQUIPMENT are returned as SEPARATE chains.
// GET /api/sgtx/custody/chain?ustn=...&custodyType=CARGO|EQUIPMENT
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getCustodyChain } from "@/lib/sgtx/custody";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url);
    const ustn = url.searchParams.get("ustn") || "";
    const custodyType = url.searchParams.get("custodyType") || undefined;
    if (!ustn) {
      return NextResponse.json({ ok: false, error: "ustn query param required" }, { status: 400 });
    }
    const result = await getCustodyChain({ ustn, custodyType });
    if (!result.ok)
      return NextResponse.json(
        { ok: false, error: result.reason, code: result.code },
        { status: result.code === "INVALID_TRANSITION" || result.code === "STOPS_INCOMPLETE" ? 409 : 400 }
      );
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[api/custody/chain] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

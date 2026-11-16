// GET /api/sgtx/global-trade/tariffs/hs6 — LIVE 6-digit HS tariff lookup
// against WITS Tariff-TRAINS (free, no key). Result is cached into
// ProductTariffRule (scope=HS6) so repeat lookups are instant.
//   ?reporter=EGY&product=220300 [&partner=000|WLD] [&year=]
import { NextRequest, NextResponse } from "next/server";
import { lookupHs6Tariff } from "@/lib/sgtx/global-trade-registry";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const reporter = sp.get("reporter")?.trim().toUpperCase();
    const product = sp.get("product")?.trim();
    if (!reporter || !/^[A-Z]{3}$/.test(reporter)) {
      return NextResponse.json({ ok: false, error: "query parameter 'reporter' (ISO3) is required" }, { status: 400 });
    }
    if (!product || !/^\d{4,10}$/.test(product)) {
      return NextResponse.json({ ok: false, error: "query parameter 'product' (HS code, 4+ digits) is required" }, { status: 400 });
    }
    const year = sp.get("year") ? parseInt(sp.get("year")!, 10) : undefined;
    const partner = sp.get("partner")?.trim();

    const result = await lookupHs6Tariff(reporter, product, {
      partner: partner && /^\d{3}$/.test(partner) ? partner : undefined,
      year: isNaN(year as number) ? undefined : year,
    });
    if (result.results.length === 0) {
      return NextResponse.json({
        ok: true, cached: false, note: "no TRAINS lines for this reporter/product/year combination",
        ...result,
      });
    }
    return NextResponse.json({ ok: true, cached: true, ...result });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 502 });
  }
}

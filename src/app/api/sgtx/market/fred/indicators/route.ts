import { NextRequest, NextResponse } from "next/server";
import {
  fetchFredSeries,
  getTradeFinanceIndicators,
  getFredCacheStatus,
  isFredConfigured,
  FRED_SERIES,
} from "@/lib/sgtx/market/fred-client";

// GET /api/sgtx/market/fred/indicators
// Curated FRED trade-finance indicators (SOFR, T-bills, USD index, WTI).
//
//   no params            → latest snapshot of all curated indicators
//   ?series=SOFR&limit=30 → full observation history for one series
//   ?status=true          → cache/config diagnostics (no secrets)
//
// Public data, unauthenticated — same convention as /api/sgtx/global-market/*.

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const seriesParam = searchParams.get("series");
  const statusParam = searchParams.get("status");

  if (statusParam === "true") {
    return NextResponse.json({ ok: true, cache: getFredCacheStatus() });
  }

  if (!isFredConfigured()) {
    return NextResponse.json(
      {
        ok: false,
        error: "FRED_API_KEY not configured",
        availableSeries: FRED_SERIES.map((s) => s.id),
      },
      { status: 503 },
    );
  }

  if (seriesParam) {
    const seriesId = seriesParam.toUpperCase().trim();
    const limit = Math.min(Number(searchParams.get("limit") ?? 30) || 30, 100);
    const known = FRED_SERIES.find((s) => s.id === seriesId);
    // Curated series are safe identifiers; arbitrary IDs are still passed
    // through to FRED (public data), but validated as alphanumeric.
    if (!/^[A-Z0-9]{1,20}$/.test(seriesId)) {
      return NextResponse.json({ error: "Invalid series id" }, { status: 400 });
    }
    const data = await fetchFredSeries(seriesId, limit);
    if (!data) {
      return NextResponse.json(
        { ok: false, error: "Series unavailable (check id or try later)" },
        { status: 404 },
      );
    }
    return NextResponse.json({
      ok: true,
      seriesId,
      label: known?.label ?? seriesId,
      description: known?.description ?? null,
      unit: known?.unit ?? null,
      count: data.observations.length,
      fetchedAt: data.fetchedAt,
      observations: data.observations,
    });
  }

  const indicators = await getTradeFinanceIndicators();
  return NextResponse.json({
    ok: true,
    source: "FRED — Federal Reserve Economic Data (api.stlouisfed.org)",
    count: indicators.length,
    indicators,
    fetchedAt: new Date().toISOString(),
  });
}

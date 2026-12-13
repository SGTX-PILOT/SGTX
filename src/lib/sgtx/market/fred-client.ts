// SGTX FRED Client — Federal Reserve Economic Data integration
// Provides US benchmark rates & macro indicators used in trade-finance
// pricing (SOFR for USD financing cost, Treasury yields for discounting,
// USD trade-weighted index for FX exposure, WTI for freight fuel surcharge).
//
// API docs: https://fred.stlouisfed.org/docs/api/
// Auth: FRED_API_KEY (env, git-ignored — never hardcoded; see CERT-32).
//
// Design:
//   - In-memory per-series cache (TTL 1h) — FRED updates daily; repeated
//     calls within an hour are served from memory.
//   - globalThis guard for Next.js dev hot-reload safety.
//   - FRED uses "." for missing observations — those rows are skipped.

import { logger } from "@/lib/sgtx/logger";

const FRED_BASE = "https://api.stlouisfed.org/fred/series/observations";
const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour

export interface FredObservation {
  date: string;
  value: number;
}

export interface FredSeriesData {
  seriesId: string;
  observations: FredObservation[]; // ascending by date
  fetchedAt: string;
}

export interface TradeFinanceIndicator {
  seriesId: string;
  label: string;
  description: string;
  unit: "%" | "index" | "USD/bbl";
  relevance: string;
  latestDate: string;
  latestValue: number;
  previousValue: number | null;
  delta: number | null;
  direction: "up" | "down" | "flat" | null;
}

// ─── Curated series for trade-finance pricing ─────────────────────────────────

export const FRED_SERIES: {
  id: string;
  label: string;
  description: string;
  unit: "%" | "index" | "USD/bbl";
  relevance: string;
}[] = [
  {
    id: "SOFR",
    label: "SOFR",
    description: "Secured Overnight Financing Rate",
    unit: "%",
    relevance: "USD trade-finance & LC pricing benchmark (LIBOR replacement, ARR CRR)",
  },
  {
    id: "DTB3",
    label: "3M T-Bill",
    description: "3-Month Treasury Bill secondary-market rate",
    unit: "%",
    relevance: "Short-end discounting benchmark for usance / deferred-payment terms",
  },
  {
    id: "DGS10",
    label: "10Y Treasury",
    description: "10-Year Treasury constant-maturity yield",
    unit: "%",
    relevance: "Long-end discounting for multi-year supply-chain finance",
  },
  {
    id: "DTWEXBGS",
    label: "USD Index (Broad)",
    description: "Trade-weighted broad USD index (daily)",
    unit: "index",
    relevance: "FX exposure gauge for USD-denominated trade flows",
  },
  {
    id: "DCOILWTICO",
    label: "WTI Crude",
    description: "WTI crude oil spot price (daily)",
    unit: "USD/bbl",
    relevance: "Bunker fuel proxy — drives carrier fuel surcharges (BAF)",
  },
];

// ─── Cache ────────────────────────────────────────────────────────────────────

const g = globalThis as unknown as { __sgtxFredCache?: Map<string, FredSeriesData> };
if (!g.__sgtxFredCache) g.__sgtxFredCache = new Map();

export function isFredConfigured(): boolean {
  return Boolean(process.env.FRED_API_KEY);
}

// ─── Core fetch ───────────────────────────────────────────────────────────────

/** Fetch a FRED series (ascending observations, newest `limit` rows). */
export async function fetchFredSeries(seriesId: string, limit = 30): Promise<FredSeriesData | null> {
  const key = process.env.FRED_API_KEY;
  if (!key) return null;

  const cacheKey = `${seriesId}:${limit}`;
  const cached = g.__sgtxFredCache?.get(cacheKey);
  if (cached && Date.now() - Date.parse(cached.fetchedAt) < CACHE_TTL_MS) return cached;

  try {
    const url =
      `${FRED_BASE}?series_id=${encodeURIComponent(seriesId)}` +
      `&api_key=${encodeURIComponent(key)}&file_type=json` +
      `&sort_order=desc&limit=${Math.min(Math.max(limit, 1), 100)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) {
      logger.warn("fred-client: HTTP " + res.status + " for series " + seriesId);
      return null;
    }
    const data = (await res.json()) as { observations?: { date: string; value: string }[] };
    const observations = (data.observations ?? [])
      .filter((o) => o.value !== "." && o.value !== "")
      .map((o) => ({ date: o.date, value: Number(o.value) }))
      .filter((o) => Number.isFinite(o.value))
      .reverse(); // ascending
    if (observations.length === 0) return null;
    const out: FredSeriesData = { seriesId, observations, fetchedAt: new Date().toISOString() };
    g.__sgtxFredCache?.set(cacheKey, out);
    return out;
  } catch (e) {
    logger.warn("fred-client: fetch failed for " + seriesId, { error: String(e) });
    return null;
  }
}

// ─── Curated snapshot ─────────────────────────────────────────────────────────

/** Latest + previous value for each curated trade-finance indicator. */
export async function getTradeFinanceIndicators(): Promise<TradeFinanceIndicator[]> {
  const out: TradeFinanceIndicator[] = [];
  for (const s of FRED_SERIES) {
    const series = await fetchFredSeries(s.id, 5);
    if (!series || series.observations.length === 0) continue;
    const latest = series.observations[series.observations.length - 1];
    const previous = series.observations.length > 1 ? series.observations[series.observations.length - 2] : null;
    const delta = previous ? Number((latest.value - previous.value).toFixed(4)) : null;
    out.push({
      seriesId: s.id,
      label: s.label,
      description: s.description,
      unit: s.unit,
      relevance: s.relevance,
      latestDate: latest.date,
      latestValue: latest.value,
      previousValue: previous?.value ?? null,
      delta,
      direction: delta === null ? null : delta > 0 ? "up" : delta < 0 ? "down" : "flat",
    });
  }
  return out;
}

/** Cache stats for diagnostics (no secrets). */
export function getFredCacheStatus(): { entries: number; configured: boolean } {
  return { entries: g.__sgtxFredCache?.size ?? 0, configured: isFredConfigured() };
}

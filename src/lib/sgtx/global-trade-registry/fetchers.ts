// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — GLOBAL TRADE REGISTRY: fetchers + sync engine
// ═══════════════════════════════════════════════════════════════════════════════
// Every function is IDEMPOTENT (upsert-keyed) so re-runs converge to the same
// state. Every run is recorded in TradeDataSyncRun (auditable) and the
// OpenDataSource registry (lastSyncAt / lastSyncStatus / lastSyncRows).
// ═══════════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import {
  DESTA_DYADS_URL,
  DESTA_TREATIES_URL,
  SOURCE_CATALOG,
  TAX_FOUNDATION_VAT_URL,
  TRADE_BLOCS,
  VAT_RATES_URL,
  WB_INDICATORS,
  WITS_BASE,
  WITS_SECTIONS,
  WITS_TARIFF_INDICATORS,
  WTO_MEMBERS_ISO3,
  WORLD_COUNTRIES_URL,
} from "./sources";

// ── small typed helpers ───────────────────────────────────────────────────────

export interface SyncStats {
  ingested: number;
  updated: number;
  skipped: number;
  status: "OK" | "PARTIAL" | "FAILED";
  error?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// SQLite (even in WAL mode) serialises writers — when several sync worker
// processes run in parallel, brief SQLITE_BUSY / Prisma P1008 timeouts can
// surface. Retrying with backoff is safe: every write here is an idempotent
// upsert or a bookkeeping row.
async function withDbRetry<T>(fn: () => Promise<T>, attempts = 6): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e: any) {
      const msg = `${e?.code ?? ""} ${e?.message ?? ""}`;
      const transient = /P1008|P2034|SQLITE_BUSY|busy|locked|timed? ?out|timeout/i.test(msg);
      if (i < attempts - 1 && transient) {
        await sleep(1500 * (i + 1));
        continue;
      }
      throw e;
    }
  }
}

async function fetchText(url: string, timeoutMs = 45_000, retries = 2): Promise<string> {
  let lastErr: unknown = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: ctrl.signal,
        headers: { "user-agent": "SGTX-GlobalTradeRegistry/1.0 (open-data sync)" },
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`HTTP ${res.status} ${res.statusText} :: ${body.slice(0, 160)}`);
      }
      return await res.text();
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await sleep(1200 * (attempt + 1));
    } finally {
      clearTimeout(t);
    }
  }
  throw new Error(`fetch failed after ${retries + 1} attempts: ${url} :: ${(lastErr as Error)?.message ?? ""}`);
}

async function fetchJson<T = any>(url: string, timeoutMs = 45_000): Promise<T> {
  return JSON.parse(await fetchText(url, timeoutMs)) as T;
}

// ── quoted-CSV parser (handles embedded quotes/commas/newlines) ───────────────

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  const s = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ",") {
      row.push(field); field = "";
    } else if (c === "\n") {
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((f) => f.trim() !== ""));
}

function csvRecords(text: string): Record<string, string>[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.replace(/^"|"$/g, "").trim());
  return rows.slice(1).map((r) => {
    const rec: Record<string, string> = {};
    header.forEach((h, i) => { rec[h] = (r[i] ?? "").replace(/^"|"$/g, "").trim(); });
    return rec;
  });
}

// ── SDMX GenericData parser (WITS NSI v5 response) ────────────────────────────

export interface SdmxObs {
  year: number;
  value: number;
  attributes: Record<string, string>;
}
export interface SdmxSeries {
  dims: Record<string, string>; // FREQ/REPORTER/PARTNER/PRODUCTCODE/INDICATOR etc.
  obs: SdmxObs[];
}

export function parseSdmxGeneric(xml: string): SdmxSeries[] {
  const out: SdmxSeries[] = [];
  if (!xml.includes("<generic:Series")) return out;
  const seriesRe = /<generic:Series>([\s\S]*?)<\/generic:Series>/g;
  let sm: RegExpExecArray | null;
  while ((sm = seriesRe.exec(xml)) !== null) {
    const body = sm[1];
    const dims: Record<string, string> = {};
    const dimRe = /<generic:Value id="([^"]+)" value="([^"]*)" \/>/g;
    let dm: RegExpExecArray | null;
    while ((dm = dimRe.exec(body)) !== null) dims[dm[1]] = dm[2];
    // Only match values that belong to SeriesKey (before first Obs)
    const keyEnd = body.indexOf("<generic:Obs");
    const keyPart = body.slice(0, keyEnd < 0 ? body.length : keyEnd);
    const keyDims: Record<string, string> = {};
    const keyRe = /<generic:Value id="([^"]+)" value="([^"]*)" \/>/g;
    while ((dm = keyRe.exec(keyPart)) !== null) keyDims[dm[1]] = dm[2];
    const obs: SdmxObs[] = [];
    const obsRe = /<generic:Obs>([\s\S]*?)<\/generic:Obs>/g;
    let om: RegExpExecArray | null;
    while ((om = obsRe.exec(body)) !== null) {
      const ob = om[1];
      const time = ob.match(/<generic:ObsDimension id="([^"]*)" value="([^"]*)" \/>/) ||
        ob.match(/<generic:ObsDimension value="([^"]*)" \/>/);
      const val = ob.match(/<generic:ObsValue value="([^"]*)" \/>/);
      const attrs: Record<string, string> = {};
      const attrRe = /<generic:Value id="([^"]+)" value="([^"]*)" \/>/g;
      let am: RegExpExecArray | null;
      const attrPart = ob.slice(ob.indexOf("<generic:Attributes>"));
      while ((am = attrRe.exec(attrPart)) !== null) attrs[am[1]] = am[2];
      if (time && val) {
        const year = parseInt(time[time.length - 1], 10);
        const value = parseFloat(val[1]);
        if (!isNaN(year) && !isNaN(value)) obs.push({ year, value, attributes: attrs });
      }
    }
    if (obs.length > 0) out.push({ dims: keyDims, obs });
  }
  return out;
}

// ── sync-run bookkeeping ──────────────────────────────────────────────────────

async function beginRun(sourceKey: string, mode: string): Promise<string> {
  const run = await withDbRetry(() => db.tradeDataSyncRun.create({ data: { sourceKey, mode } }));
  return run.id;
}

async function finishRun(id: string, sourceKey: string, stats: SyncStats, startedAt: number): Promise<void> {
  await withDbRetry(() =>
    db.tradeDataSyncRun.update({
    where: { id },
    data: {
      finishedAt: new Date(),
      status: stats.status,
      ingested: stats.ingested,
      updated: stats.updated,
      skipped: stats.skipped,
      durationMs: Date.now() - startedAt,
      error: stats.error?.slice(0, 1000) ?? null,
    },
    }),
  );
  await db.openDataSource.update({
    where: { key: sourceKey },
    data: {
      lastSyncAt: new Date(),
      lastSyncStatus: stats.status,
      lastSyncRows: stats.ingested + stats.updated,
      lastSyncError: stats.error?.slice(0, 500) ?? null,
    },
  }).catch(() => { /* catalog row may not exist yet */ });
}

async function upsertSourceCatalog(): Promise<number> {
  for (const s of SOURCE_CATALOG) {
    await db.openDataSource.upsert({
      where: { key: s.key },
      create: {
        key: s.key, name: s.name, category: s.category, kind: s.kind,
        baseUrl: s.baseUrl ?? null, docsUrl: s.docsUrl ?? null, license: s.license ?? null,
        refreshCron: s.refreshCron ?? null, cadenceLabel: s.cadenceLabel ?? null,
        coverageNotes: s.coverageNotes ?? null, notes: s.notes ?? null,
        lastSyncStatus: "NEVER",
      },
      update: {
        name: s.name, category: s.category, kind: s.kind,
        baseUrl: s.baseUrl ?? null, docsUrl: s.docsUrl ?? null, license: s.license ?? null,
        refreshCron: s.refreshCron ?? null, cadenceLabel: s.cadenceLabel ?? null,
        coverageNotes: s.coverageNotes ?? null, notes: s.notes ?? null,
      },
    });
  }
  return SOURCE_CATALOG.length;
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 1 — Country registry (world-countries + WTO membership + blocs)
// ═══════════════════════════════════════════════════════════════════════════

interface WorldCountryRow {
  name: { common: string; official: string };
  cca2: string; ccn3?: string; cca3: string;
  currencies?: Record<string, { name: string; symbol?: string }>;
  capital?: string[];
  region?: string; subregion?: string;
  languages?: Record<string, string>;
  latlng?: number[]; landlocked?: boolean; borders?: string[];
  area?: number; population?: number; gini?: number;
  flag?: string; independent?: boolean; unMember?: boolean;
}

export async function syncCountries(): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("world-countries", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  try {
    const countries = await fetchJson<WorldCountryRow[]>(WORLD_COUNTRIES_URL, 60_000);
    // bloc membership lookup: iso3 → blocs containing it
    const blocOf: Record<string, string[]> = {};
    for (const [bloc, members] of Object.entries(TRADE_BLOCS)) {
      for (const m of members) (blocOf[m] ||= []).push(bloc.toUpperCase());
    }
    for (const c of countries) {
      if (!c.cca2 || !c.cca3) { stats.skipped++; continue; }
      const memberOf: Record<string, any> = {
        wto: WTO_MEMBERS_ISO3.has(c.cca3),
        wtoListedName: WTO_MEMBERS_ISO3.has(c.cca3) ? "WTO Member" : null,
        blocs: blocOf[c.cca3] ?? [],
      };
      const currencies = c.currencies
        ? Object.entries(c.currencies).map(([code, v]) => ({ code, name: v?.name ?? code, symbol: v?.symbol ?? null }))
        : [];
      const data = {
        iso2: c.cca2,
        iso3: c.cca3,
        unM49: c.ccn3 ?? null,
        name: c.name?.common ?? c.cca3,
        officialName: c.name?.official ?? null,
        region: c.region ?? null,
        subregion: c.subregion ?? null,
        capital: c.capital?.[0] ?? null,
        currencies: JSON.stringify(currencies),
        languages: c.languages ? JSON.stringify(c.languages) : null,
        borders: c.borders ? JSON.stringify(c.borders) : null,
        areaKm2: typeof c.area === "number" ? c.area : null,
        population: typeof c.population === "number" ? Math.min(Math.trunc(c.population), 2_147_483_647) : null,
        gini: typeof c.gini === "number" ? c.gini : null,
        lat: Array.isArray(c.latlng) ? c.latlng[0] ?? null : null,
        lng: Array.isArray(c.latlng) ? c.latlng[1] ?? null : null,
        flagEmoji: c.flag ?? null,
        independent: c.independent ?? true,
        unMember: c.unMember ?? false,
        memberOf: JSON.stringify(memberOf),
        source: "world-countries@5",
      };
      const existing = await db.globalCountry.findUnique({ where: { iso2: c.cca2 }, select: { id: true, macro: true } });
      await db.globalCountry.upsert({
        where: { iso2: c.cca2 },
        create: data,
        update: { ...data, macro: existing?.macro ?? undefined },
      });
      if (existing) stats.updated++; else stats.ingested++;
    }
    await finishRun(runId, "world-countries", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "world-countries", stats2, t0);
    return stats2;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 2 — World Bank macro indicators (mrnev: most recent non-empty)
// ═══════════════════════════════════════════════════════════════════════════

export async function syncMacro(): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("worldbank-indicators", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  try {
    // 2a. income levels + regions from the country endpoint
    const incomeByIso3: Record<string, string> = {};
    const wbCountries = await fetchJson<any[]>(
      "https://api.worldbank.org/v2/country?format=json&per_page=400", 60_000,
    );
    for (const c of Array.isArray(wbCountries?.[1]) ? wbCountries[1] : []) {
      const iso3 = c?.id; const income = c?.incomeLevel?.value;
      if (iso3 && income && income !== "Aggregates") incomeByIso3[iso3] = income;
    }
    // 2b. indicators with mrnev=1
    const macroByIso3: Record<string, any> = {};
    for (const ind of WB_INDICATORS) {
      const payload = await fetchJson<any[]>(
        `https://api.worldbank.org/v2/country/all/indicator/${ind.code}?format=json&per_page=400&mrnev=1`,
        60_000,
      );
      const rows = Array.isArray(payload?.[1]) ? payload[1] : [];
      for (const r of rows) {
        const iso3 = r?.countryiso3code || r?.country?.id;
        const value = r?.value;
        if (!iso3 || value == null) continue;
        (macroByIso3[iso3] ||= {})[ind.key] = Number(value);
        (macroByIso3[iso3] ||= {})[`${ind.key}__year`] = r.date ? Number(r.date) : undefined;
      }
      await sleep(400);
    }
    // 2c. merge into GlobalCountry.macro
    const all = await db.globalCountry.findMany({ select: { id: true, iso3: true, macro: true } });
    for (const gc of all) {
      const m = macroByIso3[gc.iso3] ?? {};
      const income = incomeByIso3[gc.iso3] ?? null;
      const macro = {
        ...(gc.macro ? JSON.parse(gc.macro) : {}),
        ...Object.fromEntries(Object.entries(m).filter(([, v]) => v != null)),
        incomeLevel: income,
      };
      const year = (m as any)["gdpUsd__year"] ?? (m as any)["tradePctGdp__year"] ?? null;
      if (year) macro.year = year;
      // world-countries@5 carries NO population — mirror SP.POP.TOTL into the
      // GlobalCountry.population column. Prisma Int is 32-bit signed, so clamp
      // (e.g. India ≈ 1.4B fits, but guard the bound anyway).
      const popWb = (m as any)["populationWb"];
      const population = typeof popWb === "number" && Number.isFinite(popWb)
        ? Math.min(Math.trunc(popWb), 2_147_483_647)
        : null;
      await db.globalCountry.update({
        where: { id: gc.id },
        data: {
          macro: JSON.stringify(macro),
          macroSyncedAt: new Date(),
          ...(population != null ? { population } : {}),
        },
      });
      stats.updated++;
    }
    await finishRun(runId, "worldbank-indicators", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "worldbank-indicators", stats2, t0);
    return stats2;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 3 — WITS TradeStats-Tariff (HS-section tariffs, all reporters)
// ═══════════════════════════════════════════════════════════════════════════

const SECTION_NAME: Record<string, string> = Object.fromEntries(WITS_SECTIONS.map((s) => [s.code, s.name]));
const TARIFF_IND: Record<string, string> = Object.fromEntries(WITS_TARIFF_INDICATORS.map((s) => [s.code, s.unit]));
const SECTION_ONLY = WITS_SECTIONS.filter((s) => s.code !== "Total").map((s) => s.code);

// Tier-1 reporters get full HS-section granularity; everyone else gets the
// jurisdiction-level (All Products) profile. Kept to ~95 key trading
// jurisdictions so the whole worldwide sync stays well-mannered (≤ ~4K requests).
const TIER1_REPORTERS: ReadonlySet<string> = new Set([
  // Americas
  "USA","CAN","MEX","BRA","ARG","CHL","COL","PER","ECU","URY","PRY","BOL",
  // Europe
  "GBR","DEU","FRA","ITA","ESP","NLD","BEL","LUX","IRL","DNK","SWE","FIN","AUT","POL","CZE","PRT","GRC","HUN","ROU","BGR","HRV","SVK","SVN","EST","LVA","LTU","CHE","NOR","ISL","TUR","UKR","BLR","MDA","SRB","BIH","ALB","MKD",
  // Middle East & North Africa
  "EGY","MAR","DZA","TUN","LBY","JOR","LBN","IRQ","SAU","ARE","KWT","QAT","BHR","OMN","YEM","ISR","PSE","SYR",
  // Asia-Pacific
  "CHN","JPN","KOR","TWN","HKG","SGP","MYS","THA","VNM","IDN","PHL","IND","BGD","PAK","LKA","NPL","MMR","KHM","LAO","MNG","KAZ","UZB","AZE","GEO","ARM","TKM","KGZ","TJK",
  // Sub-Saharan Africa
  "ZAF","NGA","KEN","ETH","TZA","UGA","GHA","CIV","SEN","ZMB","ZWE","MOZ","AGO","CMR","SDN","SSD","RWA","MWI","MDG",
  // Oceania
  "AUS","NZL","FJI",
]);

function witsUrlSingle(flow: string, reporter: string, partner: string, product: string, indicator: string, startYear: number, endYear: number): string {
  // NOTE: this NSI deployment (v5.2.3) rejects OR-selection (+) in keys —
  // every dimension must carry exactly ONE value. Multi-year batching via
  // startperiod/endperiod IS supported and is how we amortise request cost.
  return `${WITS_BASE}/data/${flow}/.${reporter}.${partner}.${product}.${indicator}?startperiod=${startYear}&endperiod=${endYear}`;
}

export async function syncTariffs(opts: { reporters?: string[]; startYear?: number; endYear?: number; delayMs?: number } = {}): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("wits-tariffs", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  const startYear = opts.startYear ?? new Date().getFullYear() - 10;
  const endYear = opts.endYear ?? new Date().getFullYear();
  const delay = opts.delayMs ?? 350;
  try {
    const reporters = opts.reporters?.length
      ? opts.reporters
      : (await db.globalCountry.findMany({ select: { iso3: true } })).map((c) => c.iso3);
    const pendingUpserts: any[] = [];
    let done = 0;
    for (const reporter of reporters) {
      // Per-reporter request plan: tier-1 gets section-level applied tariffs +
      // the full Total profile; everyone else gets the Total profile only.
      const plan: Array<[string, string]> = [];
      if (TIER1_REPORTERS.has(reporter)) {
        for (const p of SECTION_ONLY) plan.push([p, "AHS-SMPL-AVRG"]);
        plan.push(["Total", "AHS-SMPL-AVRG"], ["Total", "MFN-SMPL-AVRG"], ["Total", "AHS-WGHTD-AVRG"], ["Total", "AHS-MXMM-RT"]);
      } else {
        plan.push(["Total", "AHS-SMPL-AVRG"], ["Total", "MFN-SMPL-AVRG"]);
      }
      for (const [product, indicator] of plan) {
        try {
          const xml = await fetchText(
            witsUrlSingle("DF_WITS_TradeStats_Tariff", reporter, "WLD", product, indicator, startYear, endYear),
            45_000, 1,
          );
          collectTariffRows(xml, reporter, pendingUpserts);
        } catch { stats.skipped++; }
        await sleep(delay);
      }
      if (pendingUpserts.length >= 500) await flushTariff(pendingUpserts, stats);
      done++;
      if (done % 25 === 0) console.log(`[wits-tariffs] ${done}/${reporters.length} reporters…`);
    }
    await flushTariff(pendingUpserts, stats);
    if (stats.ingested + stats.updated === 0 && stats.skipped > 0) stats.status = "PARTIAL";
    await finishRun(runId, "wits-tariffs", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "wits-tariffs", stats2, t0);
    return stats2;
  }
}

function collectTariffRows(xml: string, reporter: string, out: any[]): void {
  const series = parseSdmxGeneric(xml);
  for (const s of series) {
    const product = s.dims.PRODUCTCODE;
    if (!product || product === "999999") continue;
    const indicator = s.dims.INDICATOR;
    if (!indicator || !(indicator in TARIFF_IND)) continue;
    for (const o of s.obs) {
      out.push({
        where: {
          reporterIso3_partnerIso3_productCode_year_indicator: {
            reporterIso3: reporter, partnerIso3: "WLD", productCode: product, year: o.year, indicator,
          },
        },
        create: {
          reporterIso3: reporter, partnerIso3: "WLD", scope: "SECTION",
          productCode: product, productName: SECTION_NAME[product] ?? product,
          year: o.year, indicator, value: o.value, unit: TARIFF_IND[indicator],
          dataSource: o.attributes.DATASOURCE ?? null, source: "wits-tradestats-tariff",
        },
        update: { value: o.value, syncedAt: new Date(), dataSource: o.attributes.DATASOURCE ?? null },
      });
    }
  }
}

async function flushTariff(pending: any[], stats: SyncStats): Promise<void> {
  while (pending.length > 0) {
    const chunk = pending.splice(0, 200);
    await withDbRetry(() =>
      db.$transaction(
        chunk.map((u) => db.productTariffRule.upsert(u) as any),
        { timeout: 60_000 },
      ),
    );
    stats.updated += chunk.length;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 4 — WITS TradeStats-Trade (country NEEDS: import/export by section)
// ═══════════════════════════════════════════════════════════════════════════

export async function syncNeeds(opts: { reporters?: string[]; startYear?: number; endYear?: number; delayMs?: number } = {}): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("wits-trade", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  const startYear = opts.startYear ?? new Date().getFullYear() - 10;
  const endYear = opts.endYear ?? new Date().getFullYear();
  const delay = opts.delayMs ?? 350;
  try {
    const reporters = opts.reporters?.length
      ? opts.reporters
      : (await db.globalCountry.findMany({ select: { iso3: true } })).map((c) => c.iso3);
    let done = 0;
    for (const reporter of reporters) {
      // Tier-1 gets import values per HS section + Total import/export;
      // everyone else gets jurisdiction-level total imports (the "need").
      const plan: Array<[string, string]> = [];
      if (TIER1_REPORTERS.has(reporter)) {
        for (const p of SECTION_ONLY) plan.push([p, "MPRT-TRD-VL"]);
        plan.push(["Total", "MPRT-TRD-VL"], ["Total", "XPRT-TRD-VL"]);
      } else {
        plan.push(["Total", "MPRT-TRD-VL"]);
      }
      let anyOk = false;
      for (const [product, indicator] of plan) {
        try {
          const xml = await fetchText(
            witsUrlSingle("DF_WITS_TradeStats_Trade", reporter, "WLD", product, indicator, startYear, endYear),
            45_000, 1,
          );
          const n = await ingestTradeRows(xml, reporter);
          anyOk = anyOk || n > 0;
          stats.updated += n;
        } catch { stats.skipped++; }
        await sleep(delay);
      }
      if (!anyOk) stats.skipped++;
      done++;
      if (done % 25 === 0) console.log(`[wits-trade] ${done}/${reporters.length} reporters…`);
    }
    await finishRun(runId, "wits-trade", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "wits-trade", stats2, t0);
    return stats2;
  }
}

async function ingestTradeRows(xml: string, reporter: string): Promise<number> {
  const series = parseSdmxGeneric(xml);
  if (series.length === 0) return 0;
  // merge indicator values into one row per (direction, product, year)
  const acc = new Map<string, { year: number; productCode: string; direction: string; valueUsd1000?: number; sharePct?: number; attr?: string }>();
  for (const s of series) {
    const product = s.dims.PRODUCTCODE;
    const indicator = s.dims.INDICATOR;
    if (!product || product === "999999" || !indicator) continue;
    const direction = indicator.startsWith("XPRT") ? "EXPORT" : "IMPORT";
    for (const o of s.obs) {
      const key = `${direction}|${product}|${o.year}`;
      const row = acc.get(key) ?? { year: o.year, productCode: product, direction };
      if (indicator === "MPRT-TRD-VL" || indicator === "XPRT-TRD-VL") row.valueUsd1000 = o.value;
      if (indicator === "MPRT-PRDCT-SHR" || indicator === "XPRT-PRDCT-SHR") row.sharePct = o.value;
      row.attr = o.attributes.DATASOURCE ?? row.attr;
      acc.set(key, row);
    }
  }
  let n = 0;
  const rows = [...acc.values()];
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    await withDbRetry(() =>
      db.$transaction(
        chunk.map((r) =>
          db.countryTradeNeed.upsert({
          where: {
            countryIso3_year_direction_productCode_partnerIso3: {
              countryIso3: reporter, year: r.year, direction: r.direction,
              productCode: r.productCode, partnerIso3: "WLD",
            },
          },
          create: {
            countryIso3: reporter, year: r.year, direction: r.direction,
            productCode: r.productCode, productName: SECTION_NAME[r.productCode] ?? r.productCode,
            valueUsd1000: r.valueUsd1000 ?? 0, partnerIso3: "WLD",
            sharePct: r.sharePct ?? null, source: "wits-tradestats-trade",
          },
          update: { valueUsd1000: r.valueUsd1000 ?? undefined, sharePct: r.sharePct ?? undefined, syncedAt: new Date() },
        }) as any,
        ),
        { timeout: 60_000 },
      ),
    );
    n += chunk.length;
  }
  return n;
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 5 — DESTA treaties + corridor dyads
// ═══════════════════════════════════════════════════════════════════════════

const M49_TO_EU27: string = "973"; // European Union aggregate M49
const TYPEMEMB_LABEL: Record<number, string> = {
  1: "BILATERAL_PTA",
  2: "PLURILATERAL_PTA",
  3: "SECTORAL_PTA",
  4: "CUSTOMS_UNION",
  5: "FRAMEWORK_AGREEMENT",
  6: "NON_PREFERENTIAL",
  7: "EU_ASSOCIATION",
  8: "FTA",
};

export async function syncTreaties(): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("desta-treaties", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  try {
    const treatiesText = await fetchText(DESTA_TREATIES_URL, 90_000);
    const dyadsText = await fetchText(DESTA_DYADS_URL, 90_000);
    const treatyRows = csvRecords(treatiesText);
    const dyadRows = csvRecords(dyadsText);

    // M49 → ISO3 map from the country registry
    const countries = await db.globalCountry.findMany({ select: { iso3: true, unM49: true, region: true } });
    const m49ToIso3 = new Map<string, string>();
    const regionOf = new Map<string, string>();
    for (const c of countries) { if (c.unM49) m49ToIso3.set(c.unM49, c.iso3); regionOf.set(c.iso3, c.region ?? "?"); }
    const euMembers = TRADE_BLOCS.eu;

    // 5a. TradeTreaty rows
    for (const r of treatyRows) {
      const number = parseInt(r["number"], 10);
      if (isNaN(number)) { stats.skipped++; continue; }
      const memberM49s: string[] = [];
      for (let i = 1; i <= 91; i++) {
        const v = r[`c${i}`];
        if (v && v.trim() !== "") memberM49s.push(v.trim());
      }
      let members: string[] = [];
      let unresolved = 0;
      for (const m of memberM49s) {
        if (m === M49_TO_EU27) { members = members.concat(euMembers); continue; }
        const iso3 = m49ToIso3.get(m);
        if (iso3) members.push(iso3); else unresolved++;
      }
      members = [...new Set(members)];
      const data = {
        destaNumber: number,
        name: r["name"] ?? `Treaty ${number}`,
        baseTreaty: r["base_treaty"] ? parseInt(r["base_treaty"], 10) || null : null,
        entryType: r["entry_type"] ?? null,
        year: r["year"] ? parseInt(r["year"], 10) || null : null,
        entryForceYear: r["entryforceyear"] ? parseInt(r["entryforceyear"], 10) || null : null,
        language: r["language"] ?? null,
        typememb: r["typememb"] ? parseInt(r["typememb"], 10) || null : null,
        regioncon: r["regioncon"] ?? null,
        wtoListed: r["wto_listed"] === "1" || r["wto_listed"] === "1.0",
        wtoName: r["wto_name"] ?? null,
        members: JSON.stringify(members),
        memberCount: members.length,
        depth: JSON.stringify({ unresolvedM49: unresolved }),
        source: "desta/list-of-treaties-02_03",
      };
      await db.tradeTreaty.upsert({
        where: { destaNumber: number },
        create: data,
        update: data,
      });
      stats.updated++;
    }

    // 5b. CorridorRelation dyads (skip withdrawals/consolidations)
    const validTreaty = new Map<number, { name: string; typememb: number | null }>();
    for (const r of treatyRows) {
      const n = parseInt(r["number"], 10);
      if (!isNaN(n)) validTreaty.set(n, { name: r["name"] ?? "", typememb: r["typememb"] ? parseInt(r["typememb"], 10) || null : null });
    }
    const relationOps: any[] = [];
    for (const r of dyadRows) {
      const number = parseInt(r["number"], 10);
      // DESTA dyads iso1/iso2 are UN M49 NUMERIC codes (e.g. 4=Afghanistan,
      // 356=India, 818=Egypt). Resolve them to ISO3 via the country registry;
      // fall back to the country-name table for anything the registry lacks.
      const rawIso1 = (r["iso1"] ?? "").trim();
      const rawIso2 = (r["iso2"] ?? "").trim();
      const iso1 = /^[A-Z]{3}$/i.test(rawIso1) ? rawIso1.toUpperCase() : (m49ToIso3.get(rawIso1) ?? null);
      const iso2 = /^[A-Z]{3}$/i.test(rawIso2) ? rawIso2.toUpperCase() : (m49ToIso3.get(rawIso2) ?? null);
      const entryType = r["entry_type"] ?? "";
      if (isNaN(number) || !iso1 || !iso2) { stats.skipped++; continue; }
      if (/withdrawal|consolidated/i.test(entryType)) { stats.skipped++; continue; }
      const treaty = validTreaty.get(number);
      const relType = treaty?.typememb ? (TYPEMEMB_LABEL[treaty.typememb] ?? `PTA_T${treaty.typememb}`) : "PTA";
      const entryForceYear = r["entryforceyear"] ? parseInt(r["entryforceyear"], 10) || null : null;
      const regionBridge = `${regionOf.get(iso1) ?? "?"}↔${regionOf.get(iso2) ?? "?"}`;
      const base = {
        treatyNumber: number,
        treatyName: treaty?.name ?? r["name"] ?? null,
        entryForceYear,
        relationType: relType,
        preferential: true,
        wtoListed: r["wto_listed"] === "1" || r["wto_listed"] === "1.0",
        regionBridge,
        source: "desta-dyads/02_03",
      };
      relationOps.push({ from: iso1, to: iso2, ...base });
      relationOps.push({ from: iso2, to: iso1, ...base });
    }
    for (let i = 0; i < relationOps.length; i += 400) {
      const chunk = relationOps.slice(i, i + 400);
      await db.$transaction(
        chunk.map((rel) =>
          db.corridorRelation.upsert({
            where: {
              fromIso3_toIso3_treatyNumber: { fromIso3: rel.from, toIso3: rel.to, treatyNumber: rel.treatyNumber },
            },
            create: { fromIso3: rel.from, toIso3: rel.to, ...stripUpdate(rel) },
            update: stripUpdate(rel),
          }) as any,
        ),
        { timeout: 120_000 },
      );
      stats.updated += chunk.length;
    }
    await finishRun(runId, "desta-treaties", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "desta-treaties", stats2, t0);
    return stats2;
  }
}

function stripUpdate(rel: any) {
  const { from, to, ...rest } = rel;
  return rest;
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 6 — Worldwide VAT/GST (kdeldycke/vat_rates.csv)
// ═══════════════════════════════════════════════════════════════════════════

const SENTINEL_DATE = new Date("1970-01-01T00:00:00.000Z");

export async function syncTaxes(): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("vat-rates", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  try {
    const csv = await fetchText(VAT_RATES_URL, 60_000);
    const rows = csvRecords(csv);
    const iso2To3 = new Map<string, string>();
    for (const c of await db.globalCountry.findMany({ select: { iso2: true, iso3: true } })) {
      iso2To3.set(c.iso2, c.iso3);
    }
    for (const r of rows) {
      const territory = (r["territory_codes"] ?? "").trim();
      // keep only whole-country ISO 3166-1 alpha-2 (skip sub-territories like DE-87491)
      if (!/^[A-Z]{2}$/.test(territory)) { stats.skipped++; continue; }
      const rate = parseFloat(r["rate"]);
      if (isNaN(rate)) { stats.skipped++; continue; }
      const rateType = (r["rate_type"] ?? "standard").trim() || "standard";
      const startRaw = r["start_date"] ?? "";
      const stopRaw = r["stop_date"] ?? "";
      const effFrom = startRaw ? new Date(`${startRaw}T00:00:00.000Z`) : SENTINEL_DATE;
      const effTo = stopRaw ? new Date(`${stopRaw}T00:00:00.000Z`) : null;
      if (isNaN(effFrom.getTime())) continue;
      const data = {
        countryIso2: territory,
        countryIso3: iso2To3.get(territory) ?? null,
        taxType: "VAT_GST",
        rateType,
        rate: Math.round(rate * 100 * 10000) / 10000, // fraction → percent (e.g. 0.2 → 20)
        currency: r["currency_code"] ?? null,
        effectiveFrom: effFrom,
        effectiveTo: effTo && !isNaN(effTo.getTime()) ? effTo : null,
        notes: r["description"] || null,
        source: "kdeldycke/vat-rates",
      };
      await db.countryTaxRule.upsert({
        where: {
          countryIso2_taxType_rateType_effectiveFrom: {
            countryIso2: territory, taxType: "VAT_GST", rateType, effectiveFrom: effFrom,
          },
        },
        create: data,
        update: data,
      });
      stats.updated++;
    }
    await finishRun(runId, "vat-rates", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "vat-rates", stats2, t0);
    return stats2;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 6b — Tax Foundation supplement (VAT/GST standard-rate gap-filler)
// ═══════════════════════════════════════════════════════════════════════════
// kdeldycke/vat-rates is EU-centric: it only carries ~50 plain-ISO territories,
// and rows like "GB\nUK\nIM" (multi-code territories) or "DE-87491" (sub-national)
// are deliberately skipped by syncTaxes. The Tax Foundation consumption-taxes
// series (vat_rates_1967_2020.csv) provides standard VAT rates with ISO codes
// for ~36 mostly-OECD countries — we use it ONLY to fill gaps: a country gets a
// rule here iff it has NO current standard rule (effectiveTo null) from the
// primary source. Existing kdeldycke rows are NEVER overwritten.

export async function syncTaxesSupplement(): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("taxfoundation-vat", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  try {
    const csv = await fetchText(TAX_FOUNDATION_VAT_URL, 60_000);
    const rows = csvRecords(csv);
    // Collect the per-year standard-rate series for each ISO2 country.
    const seriesByIso: Record<string, Array<{ year: number; rate: number }>> = {};
    for (const r of rows) {
      const iso2 = (r["iso_2"] ?? "").trim().toUpperCase();
      if (!/^[A-Z]{2}$/.test(iso2)) continue;
      const rateRaw = (r["standard_vat_rate"] ?? "").trim();
      if (rateRaw === "" || /^(na|n\/a|-|null|none)$/i.test(rateRaw)) continue; // no rate that year
      const rate = parseFloat(rateRaw);
      const year = parseInt((r["year"] ?? "").trim(), 10);
      if (isNaN(rate) || isNaN(year)) continue;
      (seriesByIso[iso2] ||= []).push({ year, rate });
    }
    const iso2To3 = new Map<string, string>();
    for (const c of await db.globalCountry.findMany({ select: { iso2: true, iso3: true } })) {
      iso2To3.set(c.iso2, c.iso3);
    }
    for (const [iso2, series0] of Object.entries(seriesByIso)) {
      // Gap-fill only: skip countries that already have a current standard rule
      // from the primary (kdeldycke) source — never overwrite the primary.
      const existing = await db.countryTaxRule.findFirst({
        where: { countryIso2: iso2, taxType: "VAT_GST", rateType: "standard", effectiveTo: null },
      });
      if (existing) { stats.skipped++; continue; }
      // Most recent year with a rate (mrnev semantics) + the earliest year of the
      // consecutive run holding that same rate → effectiveFrom.
      const series = series0.sort((a, b) => a.year - b.year);
      const latest = series[series.length - 1];
      let fromYear = latest.year;
      for (let i = series.length - 1; i >= 0 && series[i].rate === latest.rate; i--) fromYear = series[i].year;
      const effectiveFrom = new Date(`${fromYear}-01-01T00:00:00.000Z`);
      const data = {
        countryIso2: iso2,
        countryIso3: iso2To3.get(iso2) ?? null,
        taxType: "VAT_GST",
        rateType: "standard",
        rate: latest.rate, // already percent in this dataset
        currency: null,
        effectiveFrom,
        effectiveTo: null,
        notes: `Tax Foundation standard rate ${latest.rate}% (latest data year ${latest.year}; rate in force since ${fromYear}) — gap-filler for territories absent from kdeldycke/vat-rates`,
        source: "taxfoundation/consumption-taxes",
      };
      await db.countryTaxRule.upsert({
        where: {
          countryIso2_taxType_rateType_effectiveFrom: {
            countryIso2: iso2, taxType: "VAT_GST", rateType: "standard", effectiveFrom,
          },
        },
        create: data,
        update: data,
      });
      stats.ingested++;
    }
    await finishRun(runId, "taxfoundation-vat", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "taxfoundation-vat", stats2, t0);
    return stats2;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 6c — Curated VAT/GST baseline (gap-filler of last resort)
// ═══════════════════════════════════════════════════════════════════════════
// Both open tax sources are incomplete outside the OECD: kdeldycke/vat-rates
// is EU-centric (~50 plain-ISO territories) and the Tax Foundation series
// covers ~36 mostly-OECD countries. That leaves most of the GCC, Africa,
// South/Southeast Asia and Latin America without ANY current standard rate.
// This sync ingests a SMALL, clearly-labeled set of well-established public
// rates (standard VAT/GST on imports) — but ONLY as a gap-filler of last
// resort: a curated row is written iff the jurisdiction has NO current
// standard rule (rateType "standard", effectiveTo null, taxType "VAT_GST")
// from either open source. Existing open-source rows are NEVER overwritten.
// Every row carries source="curated-vat-baseline" so provenance is auditable;
// re-runs converge (the guard skips already-covered jurisdictions).

interface CuratedVatEntry {
  iso2: string;
  iso3: string;
  rate: number; // percent (14 → 14%, NOT 0.14)
  effectiveFrom: string; // "YYYY-MM-DD"
  notes: string;
  taxType?: "VAT_GST" | "SALES_TAX"; // default "VAT_GST"; US is the SALES_TAX special case
}

const CURATED_VAT_BASELINE: readonly CuratedVatEntry[] = [
  // ── Middle East / GCC ────────────────────────────────────────────────────
  { iso2: "EG", iso3: "EGY", rate: 14, effectiveFrom: "2021-01-01", notes: "VAT (Egypt) — curated baseline; verify with Egyptian Tax Authority" },
  { iso2: "SA", iso3: "SAU", rate: 15, effectiveFrom: "2020-07-01", notes: "VAT 15% since 2020-07-01 — curated baseline; verify with ZATCA" },
  { iso2: "AE", iso3: "ARE", rate: 5, effectiveFrom: "2018-01-01", notes: "VAT 5% since 2018-01-01 — curated baseline; verify with UAE Federal Tax Authority" },
  { iso2: "QA", iso3: "QAT", rate: 10, effectiveFrom: "2024-01-01", notes: "Qatar introduced VAT at 10% (2024) — curated baseline" },
  { iso2: "KW", iso3: "KWT", rate: 10, effectiveFrom: "2025-01-01", notes: "Kuwait VAT 2025 introduction — curated baseline" },
  { iso2: "BH", iso3: "BHR", rate: 10, effectiveFrom: "2022-01-01", notes: "VAT 10% since 2022-01-01 — curated baseline; verify with Bahrain NBR" },
  { iso2: "OM", iso3: "OMN", rate: 5, effectiveFrom: "2021-04-16", notes: "VAT 5% since 2021-04-16 — curated baseline; verify with Oman Tax Authority" },
  // IQ (Iraq) deliberately absent — announced VAT not yet implemented.
  { iso2: "LB", iso3: "LBN", rate: 11, effectiveFrom: "2018-01-01", notes: "VAT 11% — curated baseline (rate in force since 2018; verify with Lebanese Ministry of Finance)" },
  { iso2: "JO", iso3: "JOR", rate: 16, effectiveFrom: "2023-01-01", notes: "GST 16% — curated baseline; verify with Jordanian Income & Sales Tax Department" },
  { iso2: "SY", iso3: "SYR", rate: 11, effectiveFrom: "2017-01-01", notes: "VAT 11% — curated baseline; verify with Syrian Ministry of Finance" },
  { iso2: "YE", iso3: "YEM", rate: 5, effectiveFrom: "2015-07-01", notes: "GST 5% — curated baseline; verify with Yemeni tax authority" },
  { iso2: "IR", iso3: "IRN", rate: 9, effectiveFrom: "2017-10-01", notes: "VAT standard (reduced tiers exist)" },
  // ── Asia ──────────────────────────────────────────────────────────────────
  { iso2: "CN", iso3: "CHN", rate: 13, effectiveFrom: "2019-04-01", notes: "standard VAT rate (was 16%)" },
  { iso2: "IN", iso3: "IND", rate: 18, effectiveFrom: "2017-07-01", notes: "GST standard slab (5/12/18/28%)" },
  { iso2: "RU", iso3: "RUS", rate: 20, effectiveFrom: "2019-01-01", notes: "VAT 20% since 2019-01-01 — curated baseline; verify with Russian FNS" },
  { iso2: "KZ", iso3: "KAZ", rate: 12, effectiveFrom: "2024-01-01", notes: "VAT 12% since 2024-01-01 — curated baseline; verify with Kazakh Ministry of Finance" },
  { iso2: "UZ", iso3: "UZB", rate: 12, effectiveFrom: "2020-01-01", notes: "VAT 12% — curated baseline; verify with Uzbek Tax Committee" },
  { iso2: "AZ", iso3: "AZE", rate: 18, effectiveFrom: "2019-01-01", notes: "VAT 18% — curated baseline; verify with Azerbaijani tax authority" },
  { iso2: "ID", iso3: "IDN", rate: 11, effectiveFrom: "2022-04-01", notes: "VAT 11% since 2022-04-01 — curated baseline; verify with DJP" },
  { iso2: "TH", iso3: "THA", rate: 7, effectiveFrom: "2019-09-01", notes: "VAT 7% (long-standing reduced rate, repeatedly extended) — curated baseline; verify with Thai Revenue Department" },
  { iso2: "VN", iso3: "VNM", rate: 10, effectiveFrom: "2014-06-01", notes: "VAT 10% — curated baseline; verify with Vietnam General Department of Taxation" },
  { iso2: "PH", iso3: "PHL", rate: 12, effectiveFrom: "2018-01-01", notes: "VAT 12% since 2018-01-01 (TRAIN law) — curated baseline; verify with Philippine BIR" },
  { iso2: "PK", iso3: "PAK", rate: 17, effectiveFrom: "2014-06-01", notes: "GST 17% standard — curated baseline; verify with FBR" },
  { iso2: "BD", iso3: "BGD", rate: 15, effectiveFrom: "2019-07-01", notes: "VAT 15% standard (VAT & SD Act 2012) — curated baseline; verify with Bangladesh NBR" },
  { iso2: "LK", iso3: "LKA", rate: 18, effectiveFrom: "2022-01-01", notes: "VAT 18% since 2022-01-01 — curated baseline; verify with Sri Lankan IRD" },
  { iso2: "MM", iso3: "MMR", rate: 5, effectiveFrom: "2020-10-01", notes: "VAT 5% — curated baseline; verify with Myanmar Internal Revenue Department" },
  { iso2: "KH", iso3: "KHM", rate: 10, effectiveFrom: "2014-04-01", notes: "VAT 10% — curated baseline; verify with Cambodia GDCE" },
  { iso2: "TW", iso3: "TWN", rate: 5, effectiveFrom: "2010-01-01", notes: "VAT 5% — curated baseline; verify with Taiwan MOF" },
  { iso2: "HK", iso3: "HKG", rate: 0, effectiveFrom: "2018-01-01", notes: "no VAT/GST — curated baseline" },
  { iso2: "SG", iso3: "SGP", rate: 9, effectiveFrom: "2024-01-01", notes: "GST 9% since 2024-01-01 — curated baseline (only ingested if missing); verify with IRAS" },
  { iso2: "MY", iso3: "MYS", rate: 10, effectiveFrom: "2025-07-01", notes: "Sales tax (SST) — curated" },
  // ── Africa ────────────────────────────────────────────────────────────────
  { iso2: "NG", iso3: "NGA", rate: 7.5, effectiveFrom: "2020-02-01", notes: "VAT 7.5% since 2020-02-01 (Finance Act 2019) — curated baseline; verify with FIRS" },
  { iso2: "KE", iso3: "KEN", rate: 16, effectiveFrom: "2024-01-01", notes: "VAT 16% standard — curated baseline; verify with KRA" },
  { iso2: "ET", iso3: "ETH", rate: 15, effectiveFrom: "2021-01-01", notes: "VAT 15% standard — curated baseline; verify with Ethiopian Ministry of Revenue" },
  { iso2: "GH", iso3: "GHA", rate: 15, effectiveFrom: "2010-01-01", notes: "VAT 15% standard — curated baseline; verify with Ghana GRA" },
  { iso2: "TZ", iso3: "TZA", rate: 18, effectiveFrom: "2024-01-01", notes: "standard VAT (was 18% earlier; reconfirmed 2024)" },
  { iso2: "UG", iso3: "UGA", rate: 18, effectiveFrom: "2012-07-01", notes: "VAT 18% standard — curated baseline; verify with URA" },
  { iso2: "SD", iso3: "SDN", rate: 17, effectiveFrom: "2016-07-01", notes: "VAT 17% — curated baseline; verify with Sudanese tax authority" },
  { iso2: "LY", iso3: "LBY", rate: 15, effectiveFrom: "2013-01-01", notes: "VAT 15% (statutory) — curated baseline; verify with Libyan tax authority" },
  // ── North Africa (Maghreb) ─────────────────────────────────────────────────
  { iso2: "MA", iso3: "MAR", rate: 20, effectiveFrom: "2014-01-01", notes: "VAT 20% — curated baseline; verify with Moroccan DGI (fill-only: skipped when kdeldycke covers MA)" },
  { iso2: "DZ", iso3: "DZA", rate: 19, effectiveFrom: "2017-03-01", notes: "VAT 19% since 2017-03-01 — curated baseline; verify with Algerian DGI" },
  { iso2: "TN", iso3: "TUN", rate: 19, effectiveFrom: "2018-01-01", notes: "VAT 19% since 2018-01-01 — curated baseline; verify with Tunisian DGI" },
  // ── Americas ──────────────────────────────────────────────────────────────
  { iso2: "BR", iso3: "BRA", rate: 18, effectiveFrom: "2018-01-01", notes: "ICMS state-level standard (17-20%) — curated baseline" },
  { iso2: "AR", iso3: "ARG", rate: 21, effectiveFrom: "2018-01-01", notes: "VAT 21% since 2018-01-01 — curated baseline; verify with ARCA" },
  { iso2: "MX", iso3: "MEX", rate: 16, effectiveFrom: "2010-01-01", notes: "VAT 16% — curated baseline (only ingested if missing; Tax Foundation usually provides)" },
  // ── Anglosphere / already-covered fallbacks (fill-only, rarely fire) ───────
  { iso2: "US", iso3: "USA", rate: 0, effectiveFrom: "2018-01-01", taxType: "SALES_TAX", notes: "No federal VAT; state-level sales taxes 0-10.25% — curated baseline" },
  { iso2: "CA", iso3: "CAN", rate: 5, effectiveFrom: "2010-01-01", notes: "GST 5% (provinces add PST/HST) — curated baseline" },
  { iso2: "AU", iso3: "AUS", rate: 10, effectiveFrom: "2016-07-01", notes: "GST 10% — curated baseline (only ingested if missing)" },
  { iso2: "NZ", iso3: "NZL", rate: 15, effectiveFrom: "2010-10-01", notes: "GST 15% since 2010-10-01 — curated baseline (only ingested if missing)" },
];

export async function syncCuratedVatBaseline(): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("curated-vat-baseline", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  try {
    for (const e of CURATED_VAT_BASELINE) {
      const taxType = e.taxType ?? "VAT_GST";
      // Gap-fill ONLY: skip jurisdictions that already have a current standard
      // rule from either open source — never overwrite the open-source rows.
      // For the US SALES_TAX special case, ANY current standard row (VAT_GST
      // or SALES_TAX) counts as coverage.
      const existing = await db.countryTaxRule.findFirst({
        where: {
          countryIso2: e.iso2,
          rateType: "standard",
          effectiveTo: null,
          taxType: taxType === "SALES_TAX" ? { in: ["VAT_GST", "SALES_TAX"] } : "VAT_GST",
        },
      });
      if (existing) { stats.skipped++; continue; }
      const effectiveFrom = new Date(`${e.effectiveFrom}T00:00:00.000Z`);
      const data = {
        countryIso2: e.iso2,
        countryIso3: e.iso3,
        taxType,
        rateType: "standard",
        rate: e.rate, // percent, as in the other tax syncs
        currency: null,
        effectiveFrom,
        effectiveTo: null,
        notes: e.notes,
        source: "curated-vat-baseline",
      };
      await db.countryTaxRule.upsert({
        where: {
          countryIso2_taxType_rateType_effectiveFrom: {
            countryIso2: e.iso2, taxType, rateType: "standard", effectiveFrom,
          },
        },
        create: data,
        update: data,
      });
      stats.ingested++;
    }
    await finishRun(runId, "curated-vat-baseline", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "curated-vat-baseline", stats2, t0);
    return stats2;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// SYNC 7 — FX reference rates (Frankfurter / ECB)
// ═══════════════════════════════════════════════════════════════════════════

export async function syncFx(): Promise<SyncStats> {
  const t0 = Date.now();
  const runId = await beginRun("frankfurter-fx", "manual");
  const stats: SyncStats = { ingested: 0, updated: 0, skipped: 0, status: "OK" };
  try {
    const payload = await fetchJson<{ base: string; date: string; rates: Record<string, number> }>(
      "https://api.frankfurter.dev/v1/latest?base=USD", 30_000,
    );
    const ops: any[] = [];
    for (const [quote, rate] of Object.entries(payload.rates ?? {})) {
      const data = { base: "USD", quote, rate, source: "frankfurter-ecb" };
      ops.push(
        db.fxRate.upsert({
          where: { base_quote_source: { base: "USD", quote, source: "frankfurter-ecb" } },
          create: data,
          update: { rate, syncedAt: new Date() },
        }) as any,
      );
    }
    // also EUR base (derive from USD pairs for convenience)
    if (payload.rates?.EUR) {
      const eurUsd = 1 / payload.rates.EUR;
      for (const [quote, rate] of Object.entries(payload.rates ?? {})) {
        if (quote === "EUR") continue;
        const data = { base: "EUR", quote, rate: Number((rate * eurUsd).toFixed(6)), source: "frankfurter-ecb" };
        ops.push(
          db.fxRate.upsert({
            where: { base_quote_source: { base: "EUR", quote, source: "frankfurter-ecb" } },
            create: data,
            update: { rate: data.rate, syncedAt: new Date() },
          }) as any,
        );
      }
    }
    await db.$transaction(ops, { timeout: 30_000 });
    stats.updated = ops.length;
    await finishRun(runId, "frankfurter-fx", stats, t0);
    return stats;
  } catch (e: any) {
    const stats2: SyncStats = { ...stats, status: "FAILED", error: e?.message };
    await finishRun(runId, "frankfurter-fx", stats2, t0);
    return stats2;
  }
}

// ═══════════════════════════════════════════════════════════════════════════
// On-demand HS6 tariff lookup (WITS TRAINS, live-fetch + cache)
// ═══════════════════════════════════════════════════════════════════════════

export async function lookupHs6Tariff(reporterIso3: string, hs6: string, opts: { partner?: string; year?: number } = {}) {
  const partner = opts.partner ?? "000";
  const year = opts.year ?? new Date().getFullYear() - 2;
  // WITS TRAINS uses M49 numeric reporters; resolve via registry
  const country = await db.globalCountry.findUnique({ where: { iso3: reporterIso3 }, select: { unM49: true, name: true } });
  if (!country?.unM49) throw new Error(`reporter ${reporterIso3} not found in country registry`);
  const url = `${WITS_BASE}/data/DF_WITS_Tariff_TRAINS/.${country.unM49}.${partner}.${hs6}.reported/?startperiod=${year}&endperiod=${year}`;
  const xml = await fetchText(url, 45_000, 1);
  const series = parseSdmxGeneric(xml);
  // TRAINS response uses attribute-style values; fall back to generic parse
  const results: Array<{ year: number; tariffType: string; measure: string; value: number; min: number; max: number; nomen: string }> = [];
  const attrSeries = [...xml.matchAll(/<generic:Series>([\s\S]*?)<\/generic:Series>/g)];
  for (const sm of attrSeries) {
    const body = sm[1];
    const attrs: Record<string, string> = {};
    const are = /<generic:Value id="([^"]+)" value="([^"]*)" \/>/g;
    let am: RegExpExecArray | null;
    while ((am = are.exec(body)) !== null) attrs[am[1]] = am[2];
    const val = body.match(/<generic:ObsValue value="([^"]*)" \/>/)?.[1];
    const time = body.match(/<generic:ObsDimension value="([^"]*)" \/>/)?.[1];
    if (val == null) continue;
    results.push({
      year: parseInt(time ?? String(year), 10) || year,
      tariffType: attrs.TARIFFTYPE ?? "N/A",
      measure: attrs.OBS_VALUE_MEASURE ?? "Rate",
      value: parseFloat(val),
      min: attrs.MIN_RATE ? parseFloat(attrs.MIN_RATE) : NaN,
      max: attrs.MAX_RATE ? parseFloat(attrs.MAX_RATE) : NaN,
      nomen: attrs.NOMENCODE ?? "N/A",
    });
  }
  // cache into ProductTariffRule (scope HS6). TRAINS OBS_VALUE is the ad-valorem
  // percent (specific duties carry their own measure label; we store raw values
  // and expose the measure name so callers can interpret).
  for (const r of results) {
    await db.productTariffRule.upsert({
      where: {
        reporterIso3_partnerIso3_productCode_year_indicator: {
          reporterIso3, partnerIso3: opts.partner ?? "WLD", productCode: hs6, year: r.year, indicator: `TRAINS-${r.tariffType}`,
        },
      },
      create: {
        reporterIso3, partnerIso3: opts.partner ?? "WLD", scope: "HS6", productCode: hs6,
        productName: r.measure, year: r.year, indicator: `TRAINS-${r.tariffType}`, value: r.value, unit: "PCT",
        dataSource: `TRAINS ${r.nomen}`, source: "wits-trains",
      },
      update: { value: r.value, syncedAt: new Date() },
    }).catch(() => {});
  }
  return { reporter: reporterIso3, hs6, results, seriesCount: series.length };
}

// ═══════════════════════════════════════════════════════════════════════════
// Orchestrator
// ═══════════════════════════════════════════════════════════════════════════

export type SourceKey =
  | "sources" | "world-countries" | "worldbank-indicators" | "wits-tariffs"
  | "wits-trade" | "desta-treaties" | "vat-rates" | "taxfoundation-vat"
  | "curated-vat-baseline" | "frankfurter-fx" | "all";

export async function runSourceSync(
  source: SourceKey,
  opts: { reporters?: string[]; mode?: string } = {},
): Promise<Record<string, SyncStats>> {
  const out: Record<string, SyncStats> = {};
  if (source === "sources" || source === "all") {
    await upsertSourceCatalog();
    if (source === "sources") return { "sources": { ingested: SOURCE_CATALOG.length, updated: 0, skipped: 0, status: "OK" } };
  }
  const seq: SourceKey[] = source === "all"
    ? ["world-countries", "worldbank-indicators", "vat-rates", "taxfoundation-vat", "curated-vat-baseline", "desta-treaties", "frankfurter-fx", "wits-tariffs", "wits-trade"]
    : [source];
  for (const s of seq) {
    switch (s) {
      case "world-countries": out[s] = await syncCountries(); break;
      case "worldbank-indicators": out[s] = await syncMacro(); break;
      case "vat-rates": out[s] = await syncTaxes(); break;
      case "taxfoundation-vat": out[s] = await syncTaxesSupplement(); break;
      case "curated-vat-baseline": out[s] = await syncCuratedVatBaseline(); break;
      case "desta-treaties": out[s] = await syncTreaties(); break;
      case "frankfurter-fx": out[s] = await syncFx(); break;
      case "wits-tariffs": out[s] = await syncTariffs({ reporters: opts.reporters }); break;
      case "wits-trade": out[s] = await syncNeeds({ reporters: opts.reporters }); break;
      default: break;
    }
  }
  return out;
}

// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/sgtx/reference/hub
//
// Unified World Trade Reference Hub — one-stop query for all SGTX reference
// databases. Backed by the actual Prisma DB (populated by
// scripts/sync-world-reference.ts) — NOT in-memory constants.
//
// Usage:
//   GET /api/sgtx/reference/hub                       → returns catalog of all 18 DBs with counts + last sync
//   GET /api/sgtx/reference/hub?db=countries&q=EG     → returns country EG
//   GET /api/sgtx/reference/hub?db=countries          → returns all 250 countries (limit 50)
//   GET /api/sgtx/reference/hub?db=ports&q=EGALX      → returns port EGALX
//   GET /api/sgtx/reference/hub?db=fx&q=USD-EGP      → returns FX rate USD→EGP
//   GET /api/sgtx/reference/hub?db=sanctions-ofac&q=Iran  → returns sanctions matching "Iran"
//   GET /api/sgtx/reference/hub?db=airports&q=CAI     → returns airport CAI
//   GET /api/sgtx/reference/hub?db=hs-tariff&hs=0805.10&country=EG  → returns tariff
//   GET /api/sgtx/reference/hub?db=codex-mrl&pesticide=1&commodity=0805.10  → returns MRL
//   GET /api/sgtx/reference/hub?db=fta&origin=EG&dest=EU  → returns FTA preferences
//   GET /api/sgtx/reference/hub?db=insurers           → returns cargo insurance providers
//   GET /api/sgtx/reference/hub?db=labs               → returns inspection agencies
//   GET /api/sgtx/reference/hub?db=worldbank&country=EG  → returns World Bank indicators for EG
//   GET /api/sgtx/reference/hub?db=jurisdictions&q=EG → returns jurisdiction EG
//
// All queries are READ-ONLY and PUBLIC (rate-limited).
// ═══════════════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// IP rate limiter — 60 req/min per IP for public reference queries
const ipRateMap = new Map<string, { count: number; windowStart: number }>();
const RATE_LIMIT = 60;
const RATE_WINDOW = 60_000;

function checkRateLimit(ip: string): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const entry = ipRateMap.get(ip);
  if (!entry || now - entry.windowStart > RATE_WINDOW) {
    ipRateMap.set(ip, { count: 1, windowStart: now });
    return { allowed: true, remaining: RATE_LIMIT - 1 };
  }
  if (entry.count >= RATE_LIMIT) return { allowed: false, remaining: 0 };
  entry.count++;
  return { allowed: true, remaining: RATE_LIMIT - entry.count };
}

function getClientIp(req: NextRequest): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || "unknown";
}

// Catalog of all reference databases — returned when no `db` param is provided
const REFERENCE_CATALOG = [
  { db: "countries",       table: "countryData",                     label: "ISO 3166 Countries",              desc: "249 countries + territories with currencies, languages, capitals, coordinates",   queryField: "countryCode" },
  { db: "ports",           table: "port",                            label: "World Seaports",                   desc: "Major container + bulk ports with UN/LOCODE",                                       queryField: "unlocode" },
  { db: "unlocode",        table: "unlocodeEntry",                   label: "UN/LOCODE Entries",                desc: "Full UN location codes with country + function + coordinates",                     queryField: "unlocode" },
  { db: "airports",        table: "airport",                         label: "World Cargo Airports",             desc: "Major air cargo airports with IATA/ICAO + capabilities",                           queryField: "iataCode" },
  { db: "fx",              table: "fxRate",                          label: "Live FX Rates",                    desc: "USD + EUR base rates to 166+ currencies (open.er-api.com)",                        queryField: "base-quote" },
  { db: "worldbank",       table: "worldBankPrice",                  label: "World Bank Indicators",            desc: "GDP, GDP per capita, population, trade % of GDP for 50+ countries",                  queryField: "country" },
  { db: "hs-tariff",       table: "hsTariffRate",                    label: "HS Tariff Rates",                  desc: "Tariff rates by HS code × country (with preferential rates)",                       queryField: "hsCode-countryCode" },
  { db: "fta",             table: "ftaPreference",                   label: "Free Trade Agreements",            desc: "30+ major FTAs with preference rates + document requirements",                      queryField: "originCountry-destinationCountry" },
  { db: "insurers",        table: "insuranceProvider",               label: "Cargo Insurance Providers",        desc: "20+ major global cargo insurers with coverage types + currencies",                 queryField: "providerCode" },
  { db: "labs",            table: "inspectionAgencyAccreditation",   label: "Inspection Agency Accreditations", desc: "15+ major QC labs (SGS, Intertek, BV, TÜV) with ISO 17025 + GFSI accreditations",  queryField: "agencyGtid" },
  { db: "sanctions-ofac",  table: "ofacSdnEntry",                   label: "OFAC SDN Entries",                desc: "Specially Designated Nationals (US Treasury sanctions list)",                       queryField: "sdnId/name" },
  { db: "sanctions-un",    table: "unSanctionsEntry",                label: "UN Consolidated Sanctions",        desc: "UN Security Council Consolidated Sanctions List",                                   queryField: "unId/name" },
  { db: "sanctions-eu",    table: "euSanctionsEntry",                label: "EU Sanctions",                     desc: "EU Financial Sanctions + restrictive measures",                                       queryField: "euId/name" },
  { db: "codex-commodity", table: "codexCommodity",                  label: "Codex Commodities",                desc: "Codex Alimentarius commodity codes (food safety)",                                  queryField: "cmCode" },
  { db: "codex-pesticide", table: "codexPesticide",                  label: "Codex Pesticides",                 desc: "Codex Alimentarius pesticide database",                                              queryField: "pId/name" },
  { db: "codex-mrl",       table: "codexMrl",                        label: "Codex MRL (Maximum Residue Limits)", desc: "Pesticide × commodity residue limits (mg/kg)",                                    queryField: "pesticideId-commodityCmCode" },
  { db: "jurisdictions",   table: "jurisdiction",                    label: "Jurisdictions",                   desc: "Country-as-jurisdiction with DeFi + PSP policy flags",                               queryField: "countryCode" },
  { db: "reg-profiles",   table: "countryRegulatoryProfile",         label: "Country Regulatory Profiles",      desc: "Per-country regulatory profiles (CBAM, sanctions, data localization, etc.)",         queryField: "countryCode" },
  { db: "country-docs",   table: "countryRequiredDocument",          label: "Country Required Import Documents", desc: "Per-country required import/export documents (commercial invoice, CO, phytosanitary, B/L, etc.)", queryField: "countryCode-documentType" },
  { db: "port-congestion", table: "portCongestionPrediction",         label: "Port Congestion Predictions",       desc: "Real-time-ish port congestion predictions for major container ports",               queryField: "portUnlocode" },
];

export async function GET(req: NextRequest) {
  // Rate limit
  const ip = getClientIp(req);
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded (60 req/min). Try again later.", code: "RATE_LIMIT" },
      { status: 429, headers: { "X-RateLimit-Limit": String(RATE_LIMIT), "Retry-After": "60" } },
    );
  }

  const dbParam = req.nextUrl.searchParams.get("db")?.toLowerCase();
  const q = req.nextUrl.searchParams.get("q");
  const limit = Math.min(parseInt(req.nextUrl.searchParams.get("limit") || "50", 10), 200);

  // No `db` param — return the catalog with live counts + last sync
  if (!dbParam) {
    try {
      const counts: Record<string, number> = {};
      let totalRows = 0;
      let lastSyncAt: string | null = null;
      for (const entry of REFERENCE_CATALOG) {
        try {
          const c = await (db as any)[entry.table].count();
          counts[entry.db] = c;
          totalRows += c;
          // Most tables have syncedAt — use the latest as "last sync"
          try {
            const latest = await (db as any)[entry.table].findFirst({ orderBy: { syncedAt: "desc" }, select: { syncedAt: true } });
            if (latest?.syncedAt) {
              const ts = new Date(latest.syncedAt).toISOString();
              if (!lastSyncAt || ts > lastSyncAt) lastSyncAt = ts;
            }
          } catch { /* table has no syncedAt field */ }
        } catch (e: any) {
          counts[entry.db] = -1; // signal error
        }
      }
      return NextResponse.json({
        ok: true,
        hub: "SGTX World Trade Reference Hub",
        total_databases: REFERENCE_CATALOG.length,
        total_rows: totalRows,
        last_sync_at: lastSyncAt,
        rate_limit_per_min: RATE_LIMIT,
        rate_limit_remaining: rl.remaining,
        databases: REFERENCE_CATALOG.map(e => ({ ...e, rows: counts[e.db] ?? 0 })),
      });
    } catch (e: any) {
      return NextResponse.json({ error: e?.message, code: "HUB_ERROR" }, { status: 500 });
    }
  }

  // Route to the correct database query
  try {
    switch (dbParam) {
      case "countries": {
        if (q) {
          const upper = q.toUpperCase();
          const country = await db.countryData.findUnique({ where: { countryCode: upper } });
          if (!country) return NextResponse.json({ ok: false, error: `Country ${upper} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, country });
        }
        const countries = await db.countryData.findMany({ take: limit, orderBy: { countryCode: "asc" } });
        return NextResponse.json({ ok: true, count: countries.length, countries });
      }

      case "ports": {
        if (q) {
          const upper = q.toUpperCase();
          const port = await db.port.findUnique({ where: { unlocode: upper } });
          if (!port) return NextResponse.json({ ok: false, error: `Port ${upper} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, port });
        }
        const ports = await db.port.findMany({ take: limit, orderBy: { unlocode: "asc" } });
        return NextResponse.json({ ok: true, count: ports.length, ports });
      }

      case "unlocode": {
        if (q) {
          const upper = q.toUpperCase();
          const entry = await db.unlocodeEntry.findUnique({ where: { unlocode: upper } });
          if (!entry) return NextResponse.json({ ok: false, error: `UN/LOCODE ${upper} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, unlocode: entry });
        }
        const entries = await db.unlocodeEntry.findMany({ take: limit, orderBy: { unlocode: "asc" } });
        return NextResponse.json({ ok: true, count: entries.length, unlocode: entries });
      }

      case "airports": {
        if (q) {
          const upper = q.toUpperCase();
          const airport = await db.airport.findUnique({ where: { iataCode: upper } });
          if (!airport) return NextResponse.json({ ok: false, error: `Airport ${upper} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, airport });
        }
        const airports = await db.airport.findMany({ take: limit, orderBy: { iataCode: "asc" } });
        return NextResponse.json({ ok: true, count: airports.length, airports });
      }

      case "fx": {
        if (q) {
          // Format: "USD-EGP" or "USD/EGP"
          const parts = q.split(/[-/]/);
          if (parts.length !== 2) {
            return NextResponse.json({ ok: false, error: "FX query must be BASE-QUOTE (e.g. USD-EGP)" }, { status: 400 });
          }
          const [base, quote] = parts.map(p => p.toUpperCase());
          const rate = await db.fxRate.findUnique({ where: { base_quote_source: { base, quote, source: "open.er-api.com" } } });
          if (!rate) return NextResponse.json({ ok: false, error: `FX ${base}-${quote} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, fx: rate });
        }
        const rates = await db.fxRate.findMany({ take: limit, orderBy: { quote: "asc" } });
        return NextResponse.json({ ok: true, count: rates.length, fx_rates: rates });
      }

      case "worldbank": {
        const country = req.nextUrl.searchParams.get("country")?.toUpperCase();
        if (country) {
          const indicators = await db.worldBankPrice.findMany({
            where: { commodity: { contains: `_${country}` } },
            take: limit,
            orderBy: { date: "desc" },
          });
          return NextResponse.json({ ok: true, country, count: indicators.length, indicators });
        }
        const all = await db.worldBankPrice.findMany({ take: limit, orderBy: { date: "desc" } });
        return NextResponse.json({ ok: true, count: all.length, indicators: all });
      }

      case "hs-tariff": {
        const hs = req.nextUrl.searchParams.get("hs");
        const country = req.nextUrl.searchParams.get("country")?.toUpperCase();
        if (hs && country) {
          const tariff = await db.hsTariffRate.findUnique({
            where: { hsCode_countryCode: { hsCode: hs, countryCode: country } },
          });
          if (!tariff) return NextResponse.json({ ok: false, error: `Tariff for HS ${hs} in ${country} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, tariff });
        }
        const where: any = {};
        if (hs) where.hsCode = hs;
        if (country) where.countryCode = country;
        const tariffs = await db.hsTariffRate.findMany({ where, take: limit, orderBy: { hsCode: "asc" } });
        return NextResponse.json({ ok: true, count: tariffs.length, tariffs });
      }

      case "fta": {
        const origin = req.nextUrl.searchParams.get("origin")?.toUpperCase();
        const dest = req.nextUrl.searchParams.get("dest")?.toUpperCase();
        const where: any = {};
        if (origin) where.originCountry = origin;
        if (dest) where.destinationCountry = dest;
        const ftas = await db.ftaPreference.findMany({ where, take: limit, orderBy: { ftaName: "asc" } });
        return NextResponse.json({ ok: true, count: ftas.length, ftas });
      }

      case "insurers": {
        if (q) {
          const upper = q.toUpperCase();
          const insurer = await db.insuranceProvider.findUnique({ where: { providerCode: upper } });
          if (!insurer) return NextResponse.json({ ok: false, error: `Insurer ${upper} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, insurer });
        }
        const insurers = await db.insuranceProvider.findMany({ take: limit, where: { isActive: true }, orderBy: { providerName: "asc" } });
        return NextResponse.json({ ok: true, count: insurers.length, insurers });
      }

      case "labs": {
        const where: any = {};
        if (q) where.agencyGtid = { contains: q.toUpperCase() };
        const labs = await db.inspectionAgencyAccreditation.findMany({
          where,
          take: limit,
          orderBy: { agencyGtid: "asc" },
        });
        // Group by agencyGtid for cleaner output
        const grouped: Record<string, any[]> = {};
        for (const lab of labs) {
          if (!grouped[lab.agencyGtid]) grouped[lab.agencyGtid] = [];
          grouped[lab.agencyGtid].push(lab);
        }
        return NextResponse.json({ ok: true, count: labs.length, agency_count: Object.keys(grouped).length, agencies: grouped });
      }

      case "sanctions-ofac": {
        if (q) {
          // Search by name (contains)
          const entries = await db.ofacSdnEntry.findMany({
            where: { name: { contains: q } },
            take: limit,
          });
          return NextResponse.json({ ok: true, count: entries.length, sdn_entries: entries });
        }
        const all = await db.ofacSdnEntry.findMany({ take: limit, orderBy: { name: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, sdn_entries: all });
      }

      case "sanctions-un": {
        if (q) {
          const entries = await db.unSanctionsEntry.findMany({
            where: { name: { contains: q } },
            take: limit,
          });
          return NextResponse.json({ ok: true, count: entries.length, un_entries: entries });
        }
        const all = await db.unSanctionsEntry.findMany({ take: limit, orderBy: { name: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, un_entries: all });
      }

      case "sanctions-eu": {
        if (q) {
          const entries = await db.euSanctionsEntry.findMany({
            where: { name: { contains: q } },
            take: limit,
          });
          return NextResponse.json({ ok: true, count: entries.length, eu_entries: entries });
        }
        const all = await db.euSanctionsEntry.findMany({ take: limit, orderBy: { name: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, eu_entries: all });
      }

      case "codex-commodity": {
        if (q) {
          const entry = await db.codexCommodity.findUnique({ where: { cmCode: q } });
          if (!entry) return NextResponse.json({ ok: false, error: `Codex commodity ${q} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, commodity: entry });
        }
        const all = await db.codexCommodity.findMany({ take: limit, orderBy: { cmCode: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, commodities: all });
      }

      case "codex-pesticide": {
        if (q) {
          const pid = parseInt(q, 10);
          if (!isNaN(pid)) {
            const entry = await db.codexPesticide.findUnique({ where: { pId: pid } });
            if (!entry) return NextResponse.json({ ok: false, error: `Codex pesticide pId=${pid} not found` }, { status: 404 });
            return NextResponse.json({ ok: true, pesticide: entry });
          }
          const entries = await db.codexPesticide.findMany({ where: { name: { contains: q } }, take: limit });
          return NextResponse.json({ ok: true, count: entries.length, pesticides: entries });
        }
        const all = await db.codexPesticide.findMany({ take: limit, orderBy: { pId: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, pesticides: all });
      }

      case "codex-mrl": {
        const pesticideId = req.nextUrl.searchParams.get("pesticide");
        const commodity = req.nextUrl.searchParams.get("commodity");
        if (pesticideId && commodity) {
          const pid = parseInt(pesticideId, 10);
          const mrl = await db.codexMrl.findUnique({
            where: { pesticideId_commodityCmCode: { pesticideId: pid, commodityCmCode: commodity } },
          });
          if (!mrl) return NextResponse.json({ ok: false, error: `MRL for pesticide ${pid} × commodity ${commodity} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, mrl });
        }
        const where: any = {};
        if (pesticideId) where.pesticideId = parseInt(pesticideId, 10);
        if (commodity) where.commodityCmCode = commodity;
        const all = await db.codexMrl.findMany({ where, take: limit, orderBy: { commodityCmCode: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, mrls: all });
      }

      case "jurisdictions": {
        if (q) {
          const upper = q.toUpperCase();
          const jur = await db.jurisdiction.findUnique({ where: { countryCode: upper } });
          if (!jur) return NextResponse.json({ ok: false, error: `Jurisdiction ${upper} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, jurisdiction: jur });
        }
        const all = await db.jurisdiction.findMany({ take: limit, orderBy: { countryCode: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, jurisdictions: all });
      }

      case "reg-profiles": {
        if (q) {
          const upper = q.toUpperCase();
          const prof = await db.countryRegulatoryProfile.findUnique({ where: { countryCode: upper } });
          if (!prof) return NextResponse.json({ ok: false, error: `Regulatory profile for ${upper} not found` }, { status: 404 });
          return NextResponse.json({ ok: true, profile: prof });
        }
        const all = await db.countryRegulatoryProfile.findMany({ take: limit, orderBy: { countryCode: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, profiles: all });
      }

      default:
        return NextResponse.json({
          ok: false,
          error: `Unknown database '${dbParam}'. Valid: ${REFERENCE_CATALOG.map(e => e.db).join(", ")}`,
          code: "UNKNOWN_DB",
        }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message, code: "QUERY_ERROR" }, { status: 500 });
  }
}

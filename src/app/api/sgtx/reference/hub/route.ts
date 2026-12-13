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

// Catalog of all reference databases — returned when no `db` param is provided.
// `raw: true` entries are backed by raw SQL tables created via db.$executeRaw
// (scripts/sync-world-reference-v3.ts) — they have no Prisma model. Counts are
// fetched via $queryRawUnsafe instead of the (db as any)[table].count() path.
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
  { db: "reg-profiles",   table: "countryRegulatoryProfile",         label: "Country Regulatory Profiles",      desc: "Per-country regulatory profiles + IBAN + payment profile JSON (CRP.importProhibitions blob)", queryField: "countryCode" },
  { db: "country-docs",   table: "countryRequiredDocument",          label: "Country Required Import Documents", desc: "Per-country required import/export documents (commercial invoice, CO, phytosanitary, B/L, etc.)", queryField: "countryCode-documentType" },
  { db: "port-congestion", table: "portCongestionPrediction",         label: "Port Congestion Predictions",       desc: "Real-time-ish port congestion predictions for major container ports",               queryField: "portUnlocode" },

  // === Round 3 (WORLD-REF-SYNC-V3) — 12 new raw-SQL reference tables ===
  // Created via db.$executeRaw in scripts/sync-world-reference-v3.ts. No Prisma
  // model is generated for these tables; counts are fetched via $queryRawUnsafe.
  { db: "shipping-lines",     table: "sgtx_world_shipping_line",        label: "Container Shipping Lines",         desc: "Top 50 global container lines (MSC, Maersk, CMA CGM, COSCO, Hapag-Lloyd, ONE, ...) with SCAC + IMO + TEU capacity + HQ country", queryField: "scac", raw: true },
  { db: "container-codes",    table: "sgtx_world_container_size_code",   label: "ISO 6346 Container Size Codes",     desc: "ISO 6346 container types (20GP, 40HC, 20RF, 40FR, 20TK, ...) with internal dimensions, payload + volume", queryField: "code", raw: true },
  { db: "incoterms",          table: "incotermServiceMapping",          label: "Incoterms 2020",                    desc: "11 Incoterms 2020 rules (EXW, FCA, FAS, FOB, CFR, CIF, CPT, CIP, DAP, DPU, DDP) with full responsibilities matrix (risk + cost + insurance transfer points)", queryField: "incoterm" },
  { db: "currencies",         table: "sgtx_world_currency",              label: "ISO 4217 Currency Codes",          desc: "168 world currencies (active + historical) with code, name, symbol, decimals, country list + status", queryField: "code", raw: true },
  { db: "languages",          table: "sgtx_world_language",              label: "ISO 639-1 Language Codes",          desc: "112 world languages with ISO 639-1 (2-letter) + ISO 639-3 (3-letter) + English + native names", queryField: "iso6391", raw: true },
  { db: "imdg",               table: "sgtx_world_imdg_entry",             label: "IMDG Dangerous Goods",              desc: "100 most common UN numbers with proper shipping name, IMDG class, packing group + hazard label", queryField: "unNumber", raw: true },
  { db: "reefer-temps",      table: "coldChainRequirement",              label: "Reefer Temperature Settings",       desc: "50 common commodities with HS code + temperature setpoint + humidity + ventilation + PTI flag", queryField: "hsCode" },
  { db: "cargo-types",       table: "sgtx_world_cargo_type",             label: "Cargo Type Catalog",                desc: "30 trade cargo categories (PERISHABLE, DANGEROUS, REEFER, OVERSIZE, PROJECT, BULK, TANK, ...) with handling requirements", queryField: "code", raw: true },
  { db: "document-types",    table: "sgtx_world_document_type",          label: "Trade Document Types",              desc: "50 international trade documents (Commercial Invoice, B/L, CO, Phytosanitary, LC, eBL, ...) with issuing party + format", queryField: "code", raw: true },
  { db: "swift-banks",       table: "tenant",                             label: "SWIFT BIC Directory",               desc: "200 major world banks stored as Tenant rows (type=BANK) — JP Morgan, Deutsche Bank, BNP Paribas, Emirates NBD, NBE, ...", queryField: "bankSwift" },
  { db: "calling-codes",     table: "sgtx_world_calling_code",            label: "Country Calling Codes",             desc: "104 country phone codes with calling prefix + number length + trunk prefix (ISO 3166 country × E.164 code)", queryField: "countryCode", raw: true },
  { db: "measurement-units", table: "sgtx_world_measurement_unit",        label: "Trade Measurement Units",           desc: "21 trade units (kg, ton, MT, LT, CBM, TEU, FEU, GAL, BBL, nmi, ...) with category + SI conversion", queryField: "code", raw: true },
  { db: "vessel-types",      table: "sgtx_world_vessel_type",              label: "Merchant Vessel Types",             desc: "15 merchant vessel categories (CONTAINER, BULK_CARRIER, TANKER, REEFER, RORO, PCTC, LNG, ...) with typical TEU/DWT", queryField: "code", raw: true },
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
          let c: number;
          // Raw-SQL-backed tables: count via $queryRawUnsafe (no Prisma model).
          if ((entry as any).raw) {
            const rows = await db.$queryRawUnsafe(`SELECT COUNT(*) AS n FROM "${entry.table}"`) as any[];
            c = Number(rows[0]?.n ?? 0);
          } else if (entry.db === "swift-banks") {
            // Tenant rows with type="BANK" (200 SWIFT-bank rows from v3 stage 10).
            c = await db.tenant.count({ where: { type: "BANK" } });
          } else {
            c = await (db as any)[entry.table].count();
          }
          counts[entry.db] = c;
          totalRows += c;
          // Most tables have syncedAt — use the latest as "last sync"
          if (!(entry as any).raw && entry.db !== "swift-banks") {
            try {
              const latest = await (db as any)[entry.table].findFirst({ orderBy: { syncedAt: "desc" }, select: { syncedAt: true } });
              if (latest?.syncedAt) {
                const ts = new Date(latest.syncedAt).toISOString();
                if (!lastSyncAt || ts > lastSyncAt) lastSyncAt = ts;
              }
            } catch { /* table has no syncedAt field */ }
          } else {
            // Raw tables: read MAX(syncedAt) via SQL
            try {
              const rows = await db.$queryRawUnsafe(`SELECT MAX("syncedAt") AS ts FROM "${entry.table}"`) as any[];
              const ts = rows[0]?.ts;
              if (ts) {
                const iso = new Date(ts as any).toISOString();
                if (!lastSyncAt || iso > lastSyncAt) lastSyncAt = iso;
              }
            } catch { /* no syncedAt column */ }
          }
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

      // Round 3 — Incoterms 2020 (Prisma IncotermServiceMapping model).
      // servicesJson packs the full responsibilities matrix per Incoterms 2020.
      case "incoterms": {
        if (q) {
          const upper = q.toUpperCase();
          const inc = await db.incotermServiceMapping.findUnique({ where: { incoterm: upper } });
          if (!inc) return NextResponse.json({ ok: false, error: `Incoterm ${upper} not found` }, { status: 404 });
          const parsed = (() => { try { return JSON.parse(inc.servicesJson); } catch { return null; } })();
          return NextResponse.json({ ok: true, incoterm: inc, matrix: parsed });
        }
        const all = await db.incotermServiceMapping.findMany({ take: limit, orderBy: { incoterm: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, incoterms: all });
      }

      // Round 3 — Reefer Temperature Settings (ColdChainRequirement Prisma model,
      // destinationCountry="GLOBAL" denotes the commodity default profile).
      case "reefer-temps": {
        if (q) {
          const rows = await db.coldChainRequirement.findMany({ where: { hsCode: q }, take: limit, orderBy: { hsCode: "asc" } });
          return NextResponse.json({ ok: true, count: rows.length, reefer_settings: rows });
        }
        const all = await db.coldChainRequirement.findMany({ take: limit, orderBy: { hsCode: "asc" } });
        return NextResponse.json({ ok: true, count: all.length, reefer_settings: all });
      }

      // === Round 3 raw-SQL tables — generic handler for any raw table ===
      default: {
        const entry = REFERENCE_CATALOG.find(e => e.db === dbParam);
        if (!entry) {
          return NextResponse.json({
            ok: false,
            error: `Unknown database '${dbParam}'. Valid: ${REFERENCE_CATALOG.map(e => e.db).join(", ")}`,
            code: "UNKNOWN_DB",
          }, { status: 400 });
        }
        // Raw SQL table — return first `limit` rows (optionally filtered by q).
        if ((entry as any).raw) {
          const field = entry.queryField;
          if (q) {
            const rows = await db.$queryRawUnsafe(
              `SELECT * FROM "${entry.table}" WHERE "${field}" LIKE ? OR CAST("${field}" AS TEXT) LIKE ? LIMIT ?`,
              q, `%${q}%`, limit,
            );
            return NextResponse.json({ ok: true, count: Array.isArray(rows) ? rows.length : 0, rows });
          }
          const rows = await db.$queryRawUnsafe(`SELECT * FROM "${entry.table}" LIMIT ?`, limit);
          return NextResponse.json({ ok: true, count: Array.isArray(rows) ? rows.length : 0, rows });
        }
        if (entry.db === "swift-banks") {
          const where: any = { type: "BANK" };
          if (q) {
            const upper = q.toUpperCase();
            where.OR = [
              { bankSwift: { contains: upper } },
              { legalName: { contains: upper } },
            ];
            delete where.type;
            where.type = "BANK";
          }
          const banks = await db.tenant.findMany({ where, take: limit, orderBy: { bankSwift: "asc" } });
          return NextResponse.json({ ok: true, count: banks.length, banks });
        }
        return NextResponse.json({
          ok: false,
          error: `Database '${dbParam}' is listed in the catalog but no query handler exists for it yet.`,
          code: "NO_HANDLER",
        }, { status: 501 });
      }
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message, code: "QUERY_ERROR" }, { status: 500 });
  }
}

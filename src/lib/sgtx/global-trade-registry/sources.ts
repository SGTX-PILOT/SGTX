// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — GLOBAL TRADE REGISTRY (GTR): open source catalog + constants
// ═══════════════════════════════════════════════════════════════════════════════
// POLICY (user requirement, session 10):
//   Every source below is FREE, requires NO API key, NO registration, and NO
//   billing details — ever. Each row ingested records `source` + `syncedAt`
//   so provenance and freshness are auditable end-to-end.
//
// Sources:
//   world-countries    (jsDelivr CDN, ODbL data)               → GlobalCountry
//   worldbank-ind      (World Bank Indicators API, CC BY-4.0)  → GlobalCountry.macro
//   wits-tariffs       (World Bank WITS TradeStats-Tariff SDMX)→ ProductTariffRule (SECTION)
//   wits-trains        (World Bank WITS Tariff-TRAINS SDMX)    → ProductTariffRule (HS6, on-demand)
//   wits-trade         (World Bank WITS TradeStats-Trade SDMX) → CountryTradeNeed
//   desta-treaties     (DESTA database, free direct CSV)       → TradeTreaty + CorridorRelation
//   vat-rates          (kdeldycke/vat_rates.csv via jsDelivr)  → CountryTaxRule
//   taxfoundation-vat  (Tax Foundation consumption-taxes CSV) → CountryTaxRule (supplement)
//   curated-vat-baseline (SGTX-reviewed public facts, in-repo) → CountryTaxRule (gap-fill ONLY)
//   frankfurter        (ECB reference rates via Frankfurter)   → FxRate
// ═══════════════════════════════════════════════════════════════════════════════

// ── WITS SDMX endpoint ───────────────────────────────────────────────────────
export const WITS_BASE = "https://wits.worldbank.org/API/V1/SDMX/V21/rest";

// ── HS sections (WITS TradeStats PRODUCTCODE codelist) ────────────────────────
export const WITS_SECTIONS: Array<{ code: string; name: string }> = [
  { code: "01-05_Animal", name: "Animal Products" },
  { code: "06-15_Vegetable", name: "Vegetable Products" },
  { code: "16-24_FoodProd", name: "Food Products" },
  { code: "25-26_Minerals", name: "Minerals" },
  { code: "27-27_Fuels", name: "Fuels" },
  { code: "28-38_Chemicals", name: "Chemicals" },
  { code: "39-40_PlastiRub", name: "Plastics and Rubber" },
  { code: "41-43_HidesSkin", name: "Hides and Skins" },
  { code: "44-49_Wood", name: "Wood" },
  { code: "50-63_TextCloth", name: "Textiles and Clothing" },
  { code: "64-67_Footwear", name: "Footwear" },
  { code: "68-71_StoneGlas", name: "Stone and Glass" },
  { code: "72-83_Metals", name: "Metals" },
  { code: "84-85_MachElec", name: "Machinery and Electrical" },
  { code: "86-89_Transport", name: "Transportation" },
  { code: "90-99_Miscellan", name: "Miscellaneous" },
  { code: "Total", name: "All Products" },
];

// ── WITS tariff indicators (TradeStats-Tariff) ────────────────────────────────
export const WITS_TARIFF_INDICATORS: Array<{ code: string; label: string; unit: string }> = [
  { code: "AHS-SMPL-AVRG", label: "Applied tariff, simple average", unit: "PCT" },
  { code: "AHS-WGHTD-AVRG", label: "Applied tariff, import-weighted average", unit: "PCT" },
  { code: "MFN-SMPL-AVRG", label: "MFN tariff, simple average", unit: "PCT" },
  { code: "MFN-WGHTD-AVRG", label: "MFN tariff, weighted average", unit: "PCT" },
  { code: "AHS-MXMM-RT", label: "Applied tariff, maximum", unit: "PCT" },
  { code: "MFN-MXMM-RT", label: "MFN tariff, maximum", unit: "PCT" },
  { code: "AHS-MNMM-RATE", label: "Applied tariff, minimum", unit: "PCT" },
  { code: "MFN-MNMM-RATE", label: "MFN tariff, minimum", unit: "PCT" },
];

// ── WITS trade indicators (TradeStats-Trade) ──────────────────────────────────
export const WITS_TRADE_INDICATORS: Array<{ code: string; label: string; unit: string }> = [
  { code: "MPRT-TRD-VL", label: "Import value", unit: "USD_THOUSAND" },
  { code: "XPRT-TRD-VL", label: "Export value", unit: "USD_THOUSAND" },
  { code: "MPRT-PRDCT-SHR", label: "Import product share", unit: "PCT" },
  { code: "XPRT-PRDCT-SHR", label: "Export product share", unit: "PCT" },
];

// ── DESTA CSV URLs (free direct downloads, no registration) ──────────────────
export const DESTA_TREATIES_URL =
  "https://www.designoftradeagreements.org/media/filer_public/5e/11/5e11943b-8871-4e8b-bcb2-8188aa83969c/desta_list_of_treaties_02_03.csv";
export const DESTA_DYADS_URL =
  "https://www.designoftradeagreements.org/media/filer_public/6a/45/6a454835-eef1-44c4-8af2-5557a9552167/desta_list_of_treaties_02_03_dyads.csv";

// ── jsDelivr-hosted free data files ───────────────────────────────────────────
export const WORLD_COUNTRIES_URL =
  "https://cdn.jsdelivr.net/npm/world-countries@5.0.0/countries.json";
export const VAT_RATES_URL =
  "https://cdn.jsdelivr.net/gh/kdeldycke/vat-rates@master/vat_rates.csv";
export const TAX_FOUNDATION_VAT_URL =
  "https://cdn.jsdelivr.net/gh/TaxFoundation/consumption-taxes@master/intermediate_outputs/rates/vat_rates_1967_2020.csv";

// ── World Bank Indicators API ──────────────────────────────────────────────────
export const WB_INDICATORS: Array<{ code: string; key: string; label: string }> = [
  { code: "SP.POP.TOTL", key: "populationWb", label: "Population, total" },
  { code: "NY.GDP.MKTP.CD", key: "gdpUsd", label: "GDP (current US$)" },
  { code: "NY.GDP.PCAP.CD", key: "gdpPerCapitaUsd", label: "GDP per capita (current US$)" },
  { code: "NE.TRD.GNFS.ZS", key: "tradePctGdp", label: "Trade (% of GDP)" },
  { code: "LP.LPI.OVRL.XQ", key: "lpiScore", label: "Logistics Performance Index" },
  { code: "GC.TAX.TOTL.GD.ZS", key: "taxRevenuePctGdp", label: "Tax revenue (% of GDP)" },
];

// ── WTO membership (curated public fact — 166 members; refreshable) ───────────
export const WTO_MEMBERS_ISO3: ReadonlySet<string> = new Set([
  "AFG","ALB","DZA","AGO","ATG","ARG","ARM","AUS","AUT","BHS","BHR","BGD","BRB","BEL","BLZ",
  "BEN","BOL","BWA","BRA","BRN","BGR","BFA","BDI","CPV","KHM","CMR","CAN","CAF","TCD","CHL",
  "CHN","COL","COG","COD","CRI","CIV","HRV","CUB","CYP","CZE","DNK","DJI","DMA","DOM","ECU",
  "EGY","SLV","EST","SWZ","FJI","FIN","FRA","GAB","GMB","GEO","DEU","GHA","GRC","GRD","GTM",
  "GIN","GNB","GUY","HTI","HND","HUN","ISL","IND","IDN","IRL","ISR","ITA","JAM","JPN","JOR",
  "KAZ","KEN","KOR","KWT","KGZ","LAO","LVA","LSO","LBR","LIE","LTU","LUX","MDG","MWI","MYS",
  "MDV","MLI","MLT","MRT","MUS","MEX","MDA","MNG","MNE","MAR","MOZ","MMR","NAM","NPL","NLD",
  "NZL","NIC","NER","NGA","MKD","NOR","OMN","PAK","PAN","PNG","PRY","PER","PHL","POL","PRT",
  "QAT","ROU","RUS","RWA","KNA","LCA","VCT","WSM","SAU","SEN","SRB","SYC","SLE","SGP","SVK",
  "SVN","SLB","ZAF","ESP","LKA","SUR","SWE","CHE","TJK","TZA","THA","TGO","TON","TTO","TUN",
  "TUR","TKM","UGA","UKR","ARE","GBR","USA","URY","VUT","VEN","VNM","YEM","ZMB","ZWE",
  "COM","TLS", // 2024 accessions
]);

// ── Trading blocs (curated public facts) ───────────────────────────────────────
export const TRADE_BLOCS: Record<string, string[]> = {
  eu: ["AUT","BEL","BGR","HRV","CYP","CZE","DNK","EST","FIN","FRA","DEU","GRC","HUN","IRL","ITA","LVA","LTU","LUX","MLT","NLD","POL","PRT","ROU","SVK","SVN","ESP","SWE"],
  efta: ["CHE","NOR","ISL","LIE"],
  gcc: ["SAU","ARE","KWT","QAT","BHR","OMN"],
  usmca: ["USA","CAN","MEX"],
  mercosur: ["ARG","BRA","PRY","URY","BOL"],
  asean: ["IDN","MYS","PHL","SGP","THA","VNM","BRN","KHM","LAO","MMR"],
  eac: ["KEN","TZA","UGA","RWA","BDI","SSD","SOM","COD"],
  cptpp: ["JPN","AUS","CAN","MEX","NZL","SGP","VNM","BRN","MYS","CHL","PER"],
  rcep: ["CHN","JPN","KOR","AUS","NZL","IDN","MYS","PHL","SGP","THA","VNM","BRN","KHM","LAO","MMR"],
  caricom: ["ATG","BHS","BRB","BLZ","DMA","GRD","GUY","HTI","JAM","LCA","VCT","SUR","TTO"],
};

// ── OpenDataSource catalog (the registry of sources themselves) ──────────────
export interface SourceCatalogEntry {
  key: string;
  name: string;
  category: string;
  kind: string;
  baseUrl?: string;
  docsUrl?: string;
  license?: string;
  refreshCron?: string;
  cadenceLabel?: string;
  coverageNotes?: string;
  notes?: string;
}

export const SOURCE_CATALOG: SourceCatalogEntry[] = [
  {
    key: "world-countries",
    name: "World Countries (mledoze)",
    category: "REGISTRY",
    kind: "FILE",
    baseUrl: "https://cdn.jsdelivr.net/npm/world-countries@5.0.0/countries.json",
    docsUrl: "https://github.com/mledoze/countries",
    license: "ODbL-1.0 (data) — free, no key, no billing",
    refreshCron: "0 0 1 * *",
    cadenceLabel: "monthly",
    coverageNotes: "250 countries + territories: ISO codes, region, capital, currencies, languages, borders, area (population NOT included in v5 — sourced from World Bank SP.POP.TOTL)",
  },
  {
    key: "worldbank-indicators",
    name: "World Bank Indicators API",
    category: "MACRO",
    kind: "REST",
    baseUrl: "https://api.worldbank.org/v2",
    docsUrl: "https://datahelpdesk.worldbank.org/knowledgebase/topics/125589",
    license: "CC BY-4.0 — free, no key, no billing",
    refreshCron: "0 3 * * 1",
    cadenceLabel: "weekly",
    coverageNotes: "GDP, GDP/capita, trade % GDP, LPI, tax revenue % GDP, population (SP.POP.TOTL, mirrored into GlobalCountry.population) for all countries (most recent non-empty value)",
  },
  {
    key: "wits-tariffs",
    name: "WITS TradeStats-Tariff (World Bank)",
    category: "TARIFF",
    kind: "SDMX",
    baseUrl: "https://wits.worldbank.org/API/V1/SDMX/V21/rest/data/DF_WITS_TradeStats_Tariff",
    docsUrl: "https://wits.worldbank.org/data/public/WITSAPI_UserGuide.pdf",
    license: "World Bank open data — free, no key, no billing",
    refreshCron: "0 4 2 * *",
    cadenceLabel: "monthly",
    coverageNotes: "Applied + MFN tariffs (simple/weighted avg, min/max) by HS section for ~266 reporters, multi-year",
  },
  {
    key: "wits-trains",
    name: "WITS Tariff-TRAINS (World Bank)",
    category: "TARIFF",
    kind: "SDMX",
    baseUrl: "https://wits.worldbank.org/API/V1/SDMX/V21/rest/data/DF_WITS_Tariff_TRAINS",
    docsUrl: "https://wits.worldbank.org/data/public/WITSAPI_UserGuide.pdf",
    license: "UNCTAD TRAINS via World Bank — free, no key, no billing",
    cadenceLabel: "on-demand (per HS6 lookup, live-cached)",
    coverageNotes: "6-digit HS tariff lines per reporter/partner — fetched live per lookup and cached",
  },
  {
    key: "wits-trade",
    name: "WITS TradeStats-Trade (World Bank)",
    category: "TRADE",
    kind: "SDMX",
    baseUrl: "https://wits.worldbank.org/API/V1/SDMX/V21/rest/data/DF_WITS_TradeStats_Trade",
    docsUrl: "https://wits.worldbank.org/data/public/WITSAPI_UserGuide.pdf",
    license: "World Bank open data — free, no key, no billing",
    refreshCron: "0 5 3 * *",
    cadenceLabel: "monthly",
    coverageNotes: "Import/export values by HS section per country — what each jurisdiction NEEDS",
  },
  {
    key: "desta-treaties",
    name: "DESTA — Design of Trade Agreements",
    category: "TREATY",
    kind: "FILE",
    baseUrl: "https://www.designoftradeagreements.org/",
    docsUrl: "https://www.designoftradeagreements.org/downloads/",
    license: "Free academic database — direct CSV, no registration, no billing",
    refreshCron: "0 6 4 * *",
    cadenceLabel: "monthly",
    coverageNotes: "Worldwide preferential trade agreements: treaty list + country-pair dyads + entry-into-force years",
  },
  {
    key: "vat-rates",
    name: "Worldwide VAT/GST rates (kdeldycke/vat-rates)",
    category: "TAX",
    kind: "FILE",
    baseUrl: "https://cdn.jsdelivr.net/gh/kdeldycke/vat-rates@master/vat_rates.csv",
    docsUrl: "https://github.com/kdeldycke/vat-rates",
    license: "Free GitHub dataset — no key, no billing",
    refreshCron: "0 7 5 * *",
    cadenceLabel: "monthly",
    coverageNotes: "VAT/GST/consumption-tax rates with effective-date history — EU-centric: only ~50 plain-ISO territories ingested; multi-code rows (GB/UK/IM, FR/MC, GR/EL) and sub-national codes are deliberately skipped",
  },
  {
    key: "taxfoundation-vat",
    name: "Tax Foundation — Consumption Taxes (VAT rates)",
    category: "TAX",
    kind: "FILE",
    baseUrl: "https://cdn.jsdelivr.net/gh/TaxFoundation/consumption-taxes@master/intermediate_outputs/rates/vat_rates_1967_2020.csv",
    docsUrl: "https://github.com/TaxFoundation/consumption-taxes",
    license: "Free GitHub dataset — no key, no billing",
    refreshCron: "0 7 6 * *",
    cadenceLabel: "monthly",
    coverageNotes: "Supplement: latest standard VAT/GST rate for ~36 mostly-OECD countries (1967–2020 series). Gap-filler ONLY — upserts countries with no current standard rule from kdeldycke/vat-rates (e.g. GB, FR, GR, CA, MX) and never overwrites the primary source. Does NOT cover EG/SA/AE-style non-OECD gaps",
  },
  {
    key: "curated-vat-baseline",
    name: "Curated VAT/GST baseline (SGTX-reviewed public facts)",
    category: "TAX",
    kind: "CURATED",
    license: "Curated public-domain facts — refreshable",
    cadenceLabel: "reviewed annually",
    coverageNotes: "Fills jurisdictions not covered by open sources: Egypt, GCC, China, India, Latin America, SE Asia, Africa. Every row is labeled with source=curated-vat-baseline for provenance.",
    notes: "Gap-filler of last resort: a row is written ONLY when neither kdeldycke/vat-rates nor taxfoundation-vat provides a current standard rate (rateType=standard, effectiveTo=null, taxType=VAT_GST). Never overwrites open-source rows. US is stored as taxType=SALES_TAX (no federal VAT). IQ (Iraq) deliberately absent (VAT not yet implemented).",
  },
  {
    key: "frankfurter-fx",
    name: "Frankfurter — ECB reference rates",
    category: "FX",
    kind: "REST",
    baseUrl: "https://api.frankfurter.dev/v1",
    docsUrl: "https://frankfurter.dev",
    license: "ECB reference rates — free open source, no key, no billing",
    refreshCron: "0 16 * * 1-5",
    cadenceLabel: "weekdays 16:00 CET (ECB fix)",
    coverageNotes: "Daily EUR/USD-based reference rates for ~30 major currencies",
  },
];

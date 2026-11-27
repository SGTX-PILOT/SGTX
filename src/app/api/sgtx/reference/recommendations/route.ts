// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/sgtx/reference/recommendations
//
// Algorithmic Consensus Database Recommendations — COO + CTO + PM perspectives
// converging on the top databases to download to boost SGTX platform processing
// and productivity. For each of the 12 portals, analyzes the current state +
// recommends specific databases with priority, source, effort, and impact.
//
// PUBLIC read-only (rate-limited 60 req/min/IP).
// ═══════════════════════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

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

interface DatabaseRecommendation {
  id: string;
  name: string;
  description: string;
  portals: string[]; // which portals benefit
  priority: "CRITICAL" | "HIGH" | "MEDIUM";
  source: "PUBLIC_FREE" | "PUBLIC_PARTIAL" | "PAID_API" | "CURATED";
  sourceUrl?: string;
  estimatedRows: string;
  effort: string;
  impact: string;
  status: "DOWNLOADED" | "PARTIAL" | "NOT_STARTED";
  currentRows?: number;
}

interface PortalAnalysis {
  portalId: number;
  portalCode: string;
  portalName: string;
  currentDatabases: string[];
  recommendedDatabases: string[]; // recommendation IDs
  productivityGap: string;
  topRecommendation: string;
}

const RECOMMENDATIONS: DatabaseRecommendation[] = [
  // ─── ALREADY DOWNLOADED (Round 1 + 2 + 3) ────────────────────────────────────
  {
    id: "R1-COUNTRIES",
    name: "ISO 3166 Countries (REST Countries API)",
    description: "249 countries + territories with currencies, languages, capitals, coordinates, calling codes, flag emoji, income level",
    portals: ["ALL"],
    priority: "CRITICAL",
    source: "PUBLIC_FREE",
    sourceUrl: "https://restcountries.com/v3.1/all",
    estimatedRows: "250",
    effort: "DONE (Round 1)",
    impact: "Foundation — every portal needs country lookup",
    status: "DOWNLOADED",
    currentRows: 250,
  },
  {
    id: "R1-FX-RATES",
    name: "Live FX Rates (open.er-api.com)",
    description: "USD + EUR base rates to 166+ currencies, refreshed daily",
    portals: ["FIN", "PFI", "CBR", "MP", "ADM"],
    priority: "CRITICAL",
    source: "PUBLIC_FREE",
    sourceUrl: "https://open.er-api.com/v6/latest/USD",
    estimatedRows: "332",
    effort: "DONE (Round 1)",
    impact: "Every payment + trade valuation needs FX",
    status: "DOWNLOADED",
    currentRows: 332,
  },
  {
    id: "R1-PORTS",
    name: "World Seaports (curated top 84)",
    description: "Major container + bulk ports with UN/LOCODE",
    portals: ["SHIP", "LSP", "CBR", "MP"],
    priority: "HIGH",
    source: "CURATED",
    estimatedRows: "84",
    effort: "DONE (Round 1 — partial)",
    impact: "Vessel schedules + port congestion + customs",
    status: "PARTIAL",
    currentRows: 84,
  },
  {
    id: "R3-SWIFT-BIC",
    name: "SWIFT BIC Directory (top 200 global banks)",
    description: "Bank Identifier Codes for trade finance — JP Morgan, HSBC, Deutsche Bank, ICBC, etc.",
    portals: ["FIN", "PFI", "CBR", "ADM"],
    priority: "CRITICAL",
    source: "CURATED",
    estimatedRows: "200",
    effort: "DONE (Round 3)",
    impact: "Every bank payment + LC + settlement needs BIC validation",
    status: "DOWNLOADED",
    currentRows: 200,
  },
  {
    id: "R3-IBAN-FORMATS",
    name: "IBAN Format Database (50 countries)",
    description: "ISO 13622 IBAN structure + length + example + checksum for 50 countries",
    portals: ["FIN", "PFI", "CBR"],
    priority: "HIGH",
    source: "PUBLIC_PARTIAL",
    sourceUrl: "https://www.iso13626.org/iban_registry/",
    estimatedRows: "50",
    effort: "DONE (Round 3)",
    impact: "pain.001 XML IBAN validation + payment routing",
    status: "DOWNLOADED",
    currentRows: 50,
  },
  {
    id: "R2-HS-TARIFFS",
    name: "HS Tariff Rates (30 HS × 30 countries = 500 rows)",
    description: "Tariff rates by HS code × country with MFN + FTA preferential + VAT",
    portals: ["CBR", "GOV", "MP"],
    priority: "HIGH",
    source: "CURATED",
    estimatedRows: "500",
    effort: "DONE (Round 2 — partial)",
    impact: "Every customs declaration + trade cost calculation",
    status: "PARTIAL",
    currentRows: 500,
  },
  {
    id: "R1-SANCTIONS",
    name: "Sanctions Lists (OFAC SDN + UN + EU)",
    description: "53 publicly-listed sanctioned entities (28 OFAC + 15 UN + 10 EU)",
    portals: ["ADM", "GOV", "CBR", "FIN"],
    priority: "CRITICAL",
    source: "PUBLIC_FREE",
    sourceUrl: "https://www.treasury.gov/ofac",
    estimatedRows: "53",
    effort: "DONE (Round 1 — partial)",
    impact: "Compliance screening — every trade party must be checked",
    status: "PARTIAL",
    currentRows: 53,
  },
  {
    id: "R1-CODEX-MRL",
    name: "Codex Alimentarius MRL (80 pesticide × commodity pairs)",
    description: "Maximum Residue Limits for pesticides in food (mg/kg)",
    portals: ["LAB", "QC", "GOV"],
    priority: "HIGH",
    source: "PUBLIC_FREE",
    sourceUrl: "https://www.codexalimentarius.org",
    estimatedRows: "80",
    effort: "DONE (Round 2)",
    impact: "Food safety — every agri trade needs MRL check",
    status: "DOWNLOADED",
    currentRows: 80,
  },
  // ─── RECOMMENDED FOR DOWNLOAD (NOT YET STARTED) ──────────────────────────────
  {
    id: "REC-1-FULL-UN-LOCODE",
    name: "Full UN/LOCODE (100K+ locations)",
    description: "Complete United Nations location codes — every port, airport, border crossing, inland terminal in the world. Current 84 curated vs full 100K+.",
    portals: ["SHIP", "LSP", "CBR", "MP", "ADM"],
    priority: "CRITICAL",
    source: "PUBLIC_FREE",
    sourceUrl: "https://unece.org/trade/cefact/unlocode-code-list-country-and-subdivision",
    estimatedRows: "100,000+",
    effort: "MEDIUM — CSV download + batch insert (~3-5 min runtime)",
    impact: "CRITICAL — every trade route lookup + vessel schedule + customs declaration references UN/LOCODE. Current 84 is 0.08% of the full dataset.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-2-WTO-TARIFF-FULL",
    name: "WTO Tariff Database (full HS 6-digit × 164 WTO members)",
    description: "Complete WTO Tariff Download Facility — applied tariff rates for every HS code (5,300+ 6-digit) × every WTO member (164 countries). Current 500 rows vs full ~870,000 rows.",
    portals: ["CBR", "GOV", "MP", "FIN"],
    priority: "CRITICAL",
    source: "PUBLIC_FREE",
    sourceUrl: "https://tariffdata.wto.org/",
    estimatedRows: "~870,000 (5,300 HS × 164 members)",
    effort: "HIGH — large dataset (~200MB), batch insert with progress (~30-60 min)",
    impact: "CRITICAL — every customs declaration needs the exact tariff rate. Current 500 rows covers 0.06% of HS codes × countries.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-3-VESSEL-AIS",
    name: "Vessel AIS Historical Snapshot (50K+ vessels)",
    description: "Historical AIS data for the global merchant fleet — IMO number, vessel name, flag, type, DWT, GT, built year, operator. Real-time tracking requires paid API.",
    portals: ["SHIP", "MP", "LSP"],
    priority: "HIGH",
    source: "PUBLIC_PARTIAL",
    sourceUrl: "https://www.marinetraffic.com/ + https://www.vesselfinder.com/",
    estimatedRows: "50,000+",
    effort: "HIGH — web scrape or paid API for real-time; static snapshot free",
    impact: "HIGH — vessel tracking + ETA prediction + port congestion. Current 0 rows.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-4-IMDG-DG",
    name: "IMDG Code Dangerous Goods (3,500+ UN numbers)",
    description: "International Maritime Dangerous Goods code — UN numbers for hazardous materials with class + packing group + proper shipping name",
    portals: ["SHIP", "LSP", "CBR", "QC"],
    priority: "HIGH",
    source: "PUBLIC_PARTIAL",
    sourceUrl: "https://www.imo.org/",
    estimatedRows: "3,500+",
    effort: "MEDIUM — curated list of most common UN numbers",
    impact: "HIGH — every DG shipment needs UN number lookup + class determination. Current 0 rows.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-5-INCOTERMS-2020",
    name: "Incoterms 2020 (11 rules with full responsibility matrix)",
    description: "ICC Incoterms 2020 — EXW, FCA, CPT, CIP, DAP, DPU, DDP, FAS, FOB, CFR, CIF. For each: seller/buyer responsibilities, risk transfer point, cost allocation, document requirements.",
    portals: ["BUYER", "SELLER", "FIN", "CBR"],
    priority: "HIGH",
    source: "PUBLIC_PARTIAL",
    sourceUrl: "https://iccwbo.org/business-solutions/incoterms-rules/incoterms-2020/",
    estimatedRows: "11",
    effort: "LOW — curated 11 rules with full metadata",
    impact: "HIGH — every trade contract uses an Incoterm. Current 0 rows (in-memory only).",
    status: "NOT_STARTED",
  },
  {
    id: "REC-6-ISO-6346-CONTAINERS",
    name: "ISO 6346 Container Size/Type Codes (70+ types)",
    description: "Container size + type codes per ISO 6346 — 20GP, 40GP, 40HC, 40RF, 20RF, 45HC, 20OT, 40OT, 20FR, 40FR, 20TK, 40TK, etc. With dimensions + max payload + tare weight.",
    portals: ["SHIP", "LSP", "SELLER", "MP"],
    priority: "MEDIUM",
    source: "PUBLIC_FREE",
    sourceUrl: "https://www.iso.org/standard/3627.html",
    estimatedRows: "70+",
    effort: "LOW — curated 70 most common types",
    impact: "MEDIUM — every container booking + packing plan needs the right type code. Current 0 rows.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-7-REEFER-TEMPERATURES",
    name: "Reefer Temperature Settings per Commodity (100+ commodities)",
    description: "Optimal reefer temperature + humidity + ventilation + shelf life for perishable commodities (citrus, berries, meat, fish, dairy, pharmaceuticals)",
    portals: ["SHIP", "LSP", "LAB", "QC", "SELLER"],
    priority: "HIGH",
    source: "CURATED",
    estimatedRows: "100+",
    effort: "MEDIUM — curated from WHO + USDA + reefer manufacturer guides",
    impact: "HIGH — every reefer shipment needs the right temperature setpoint. Current 0 rows.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-8-PORT-CONGESTION-REALTIME",
    name: "Port Congestion Real-Time API (top 50 ports)",
    description: "Real-time port congestion data — vessels at anchor, average wait time, berth utilization, predicted delay. Current 20 curated rows (static).",
    portals: ["SHIP", "LSP", "MP"],
    priority: "HIGH",
    source: "PAID_API",
    sourceUrl: "https://www.seaportoptimiser.com/ + https://portx.ai/",
    estimatedRows: "50 (real-time)",
    effort: "HIGH — paid API integration (SeaPortOptimiser ~$5K/month, PortX ~$2K/month)",
    impact: "HIGH — vessel ETA prediction + route optimization + freight rate forecasting. Current 20 static rows.",
    status: "PARTIAL",
    currentRows: 20,
  },
  {
    id: "REC-9-BUNKER-FUEL-PRICES",
    name: "Bunker Fuel Prices (daily — VLSFO + HSFO + MGO)",
    description: "Daily bunker fuel prices for top 20 bunker ports (Rotterdam, Singapore, Fujairah, Houston, etc.) — VLSFO (Very Low Sulfur Fuel Oil), HSFO (High Sulfur), MGO (Marine Gas Oil)",
    portals: ["SHIP", "MP", "FIN"],
    priority: "MEDIUM",
    source: "PUBLIC_PARTIAL",
    sourceUrl: "https://shipandbunker.com/ + https://www.bunkernet.com/",
    estimatedRows: "60 (20 ports × 3 fuel types)",
    effort: "MEDIUM — daily scrape from Ship & Bunker (free with rate limit)",
    impact: "MEDIUM — freight rate calculation + voyage cost estimation. Current 0 rows.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-10-AGRI-COMMODITY-PRICES",
    name: "Agri Commodity Spot Prices (daily — 100+ commodities)",
    description: "Daily spot prices for major agri commodities — wheat, corn, soybean, rice, coffee, cocoa, sugar, cotton, orange juice, frozen strawberries, etc.",
    portals: ["SELLER", "BUYER", "MP", "FIN"],
    priority: "HIGH",
    source: "PUBLIC_PARTIAL",
    sourceUrl: "https://www.indexmundi.com/commodities/ + https://www.fao.org/worldfoodsituation/foodpricesindex/en/",
    estimatedRows: "100+ commodities × daily history",
    effort: "MEDIUM — daily scrape from IndexMundi (free) or FAO Food Price Index",
    impact: "HIGH — EXW price intelligence + trade finance valuation. Current 0 rows (only World Bank GDP).",
    status: "NOT_STARTED",
  },
  {
    id: "REC-11-WORLD-BANK-DOING-BUSINESS",
    name: "World Bank Doing Business + Logistics Performance Index",
    description: "Country-level business environment metrics — time to export/import, cost per container, documents required, logistics performance index (LPI)",
    portals: ["ADM", "GOV", "MP", "BUYER"],
    priority: "MEDIUM",
    source: "PUBLIC_FREE",
    sourceUrl: "https://www.worldbank.org/en/publication/worldwide-logistics-performance-index + https://doi.org/10.1596/GEP",
    estimatedRows: "160+ countries × 10+ indicators",
    effort: "MEDIUM — World Bank API (already used for GDP)",
    impact: "MEDIUM — country readiness assessment + trade lane feasibility. Current 191 GDP rows.",
    status: "PARTIAL",
    currentRows: 191,
  },
  {
    id: "REC-12-ISO-17025-LABS",
    name: "ISO 17025 Accredited Labs Database (per country + scope)",
    description: "Full directory of ISO 17025 accredited laboratories worldwide with accreditation scope (which tests + methods + matrices). Current 15 curated agencies.",
    portals: ["LAB", "QC", "BUYER", "SELLER"],
    priority: "HIGH",
    source: "PUBLIC_PARTIAL",
    sourceUrl: "https://www.iso.org/ism/ + national accreditation bodies",
    estimatedRows: "5,000+ labs",
    effort: "HIGH — scrape national accreditation body websites (15+ sources)",
    impact: "HIGH — every agri trade needs an accredited lab for MRL testing. Current 15 curated agencies.",
    status: "PARTIAL",
    currentRows: 15,
  },
  {
    id: "REC-13-CARRIER-SCHEDULES",
    name: "Carrier Vessel Schedules (real-time — top 20 carriers)",
    description: "Real-time vessel schedules from top 20 container carriers (Maersk, MSC, CMA CGM, COSCO, Hapag-Lloyd, ONE, Evergreen, Yang Ming, HMM, ZIM, etc.) — voyages, ports, ETD/ETA, space availability",
    portals: ["SHIP", "MP", "LSP"],
    priority: "HIGH",
    source: "PAID_API",
    sourceUrl: "https://www.searates.com/ + https://www.maersk.com/ (carrier APIs)",
    estimatedRows: "Real-time (thousands of voyages)",
    effort: "HIGH — carrier API integrations (some free with registration, most paid)",
    impact: "HIGH — vessel booking + ETA prediction + container tracking. Current 0 rows.",
    status: "NOT_STARTED",
  },
  {
    id: "REC-14-COUNTRY-PAYMENT-RAILS",
    name: "Country Payment Rails (200+ countries — full profiles)",
    description: "Per-country payment infrastructure — RTGS systems, instant payment networks, open banking status, crypto legal status, FX controls, capital controls. Current 32 profiles (Round 2).",
    portals: ["FIN", "PFI", "GOV", "ADM"],
    priority: "HIGH",
    source: "CURATED",
    estimatedRows: "200+ countries × 15+ fields",
    effort: "MEDIUM — extend Round 2's 32 profiles to all 200+ countries",
    impact: "HIGH — every cross-border payment needs the right rail. Current 32 profiles.",
    status: "PARTIAL",
    currentRows: 32,
  },
  {
    id: "REC-15-CARGO-TYPE-DATABASE",
    name: "Cargo Type Database (1,000+ cargo types with handling requirements)",
    description: "Comprehensive cargo type catalog — general, perishable, dangerous (IMDG), oversize, project, reefer, live animals, valuables, with handling rules + documentation + carrier restrictions",
    portals: ["SELLER", "LSP", "SHIP", "QC", "CBR"],
    priority: "MEDIUM",
    source: "CURATED",
    estimatedRows: "1,000+",
    effort: "HIGH — curated from NMFC + IATA + IMDG + carrier tariffs",
    impact: "MEDIUM — quote generation + freight rate calculation + document requirements. Current 0 rows.",
    status: "NOT_STARTED",
  },
];

const PORTAL_ANALYSES: PortalAnalysis[] = [
  {
    portalId: 1,
    portalCode: "BUYER",
    portalName: "Buyer Portal",
    currentDatabases: ["R1-COUNTRIES", "R1-FX-RATES", "R2-HS-TARIFFS", "R1-SANCTIONS", "REC-5-INCOTERMS-2020 (in-memory)"],
    recommendedDatabases: ["REC-10-AGRI-COMMODITY-PRICES", "REC-11-WORLD-BANK-DOING-BUSINESS", "REC-5-INCOTERMS-2020", "REC-12-ISO-17025-LABS"],
    productivityGap: "No real-time commodity prices for quote review. No country-level logistics performance index for customs readiness.",
    topRecommendation: "REC-10-AGRI-COMMODITY-PRICES — daily spot prices for 100+ agri commodities would let buyers see live market benchmarks during quote review.",
  },
  {
    portalId: 2,
    portalCode: "SELLER",
    portalName: "Seller Portal",
    currentDatabases: ["R1-COUNTRIES", "R1-FX-RATES", "R2-HS-TARIFFS", "R1-CODEX-MRL", "R1-PORTS", "R3-IBAN-FORMATS"],
    recommendedDatabases: ["REC-10-AGRI-COMMODITY-PRICES", "REC-7-REEFER-TEMPERATURES", "REC-6-ISO-6346-CONTAINERS", "REC-5-INCOTERMS-2020"],
    productivityGap: "EXW Price Intelligence uses static mock data — needs live commodity prices. No reefer temperature database for perishable cargo. No ISO 6346 container type codes for packing.",
    topRecommendation: "REC-10-AGRI-COMMODITY-PRICES — would transform the EXW Price Intelligence slider from static mock to live market data.",
  },
  {
    portalId: 3,
    portalCode: "LSP",
    portalName: "Logistics Service Provider",
    currentDatabases: ["R1-PORTS", "R1-COUNTRIES", "R2-PORT-CONGESTION (20 curated)"],
    recommendedDatabases: ["REC-1-FULL-UN-LOCODE", "REC-8-PORT-CONGESTION-REALTIME", "REC-6-ISO-6346-CONTAINERS", "REC-15-CARGO-TYPE-DATABASE"],
    productivityGap: "Only 84 ports vs 100K+ UN/LOCODE locations. Port congestion is static (20 curated rows) — needs real-time. No container type database for equipment selection.",
    topRecommendation: "REC-1-FULL-UN-LOCODE — would unlock every port, airport, border crossing, inland terminal in the world for shipment routing.",
  },
  {
    portalId: 4,
    portalCode: "SHIP",
    portalName: "Shipping Line / Maritime",
    currentDatabases: ["R1-PORTS", "R2-PORT-CONGESTION (20 curated)"],
    recommendedDatabases: ["REC-1-FULL-UN-LOCODE", "REC-3-VESSEL-AIS", "REC-8-PORT-CONGESTION-REALTIME", "REC-9-BUNKER-FUEL-PRICES", "REC-13-CARRIER-SCHEDULES", "REC-4-IMDG-DG"],
    productivityGap: "No vessel database (AIS tracking). No bunker fuel prices for voyage cost calculation. No carrier schedules. No IMDG dangerous goods database.",
    topRecommendation: "REC-3-VESSEL-AIS — 50K+ vessels would enable real vessel tracking + ETA prediction (currently uses static mock data).",
  },
  {
    portalId: 5,
    portalCode: "LAB",
    portalName: "Laboratory",
    currentDatabases: ["R1-CODEX-MRL (80 rows)", "R2-CODEX-EXTENDED (30 commodities + 20 pesticides + 80 MRLs)"],
    recommendedDatabases: ["REC-12-ISO-17025-LABS", "REC-7-REEFER-TEMPERATURES"],
    productivityGap: "Only 15 curated inspection agencies — needs full ISO 17025 lab directory (5,000+ labs). No reefer temperature database for sample chain-of-custody.",
    topRecommendation: "REC-12-ISO-17025-LABS — full lab directory would let buyers/sellers find accredited labs for any commodity × country.",
  },
  {
    portalId: 6,
    portalCode: "QC",
    portalName: "Quality Control",
    currentDatabases: ["R1-CODEX-MRL (80 rows)", "R2-CODEX-EXTENDED", "R2-INSPECTION-AGENCIES (140 rows)"],
    recommendedDatabases: ["REC-12-ISO-17025-LABS", "REC-4-IMDG-DG", "REC-15-CARGO-TYPE-DATABASE"],
    productivityGap: "Defect catalog is static (6 entries D01-D06). Needs cargo type database for defect classification by cargo.",
    topRecommendation: "REC-15-CARGO-TYPE-DATABASE — 1,000+ cargo types would enable cargo-specific defect classification.",
  },
  {
    portalId: 7,
    portalCode: "CBR",
    portalName: "Customs Broker / Clearance",
    currentDatabases: ["R2-HS-TARIFFS (500 rows)", "R1-SANCTIONS (53 rows)", "R3-IBAN-FORMATS (50 countries)", "R1-COUNTRIES (250)"],
    recommendedDatabases: ["REC-2-WTO-TARIFF-FULL", "REC-1-FULL-UN-LOCODE", "REC-4-IMDG-DG", "REC-14-COUNTRY-PAYMENT-RAILS"],
    productivityGap: "Only 500 HS tariff rows vs ~870K needed (WTO full). No full UN/LOCODE for customs office lookup. No IMDG dangerous goods for DG declaration.",
    topRecommendation: "REC-2-WTO-TARIFF-FULL — full WTO tariff database would give exact tariff rates for every HS code × every country (currently 0.06% coverage).",
  },
  {
    portalId: 8,
    portalCode: "FIN",
    portalName: "Finance / Bank",
    currentDatabases: ["R3-SWIFT-BIC (200 banks)", "R3-IBAN-FORMATS (50)", "R1-FX-RATES (332)", "R1-SANCTIONS (53)"],
    recommendedDatabases: ["REC-9-BUNKER-FUEL-PRICES", "REC-10-AGRI-COMMODITY-PRICES", "REC-14-COUNTRY-PAYMENT-RAILS", "REC-5-INCOTERMS-2020"],
    productivityGap: "No country payment rails database (RTGS, instant payment, open banking). No commodity prices for trade finance valuation. No Incoterms for LC terms.",
    topRecommendation: "REC-14-COUNTRY-PAYMENT-RAILS — full 200+ country payment rail profiles would enable correct payment routing for every cross-border transaction.",
  },
  {
    portalId: 9,
    portalCode: "PFI",
    portalName: "Private Finance Institution",
    currentDatabases: ["R3-SWIFT-BIC (200 banks)", "R3-IBAN-FORMATS (50)", "R1-FX-RATES (332)"],
    recommendedDatabases: ["REC-10-AGRI-COMMODITY-PRICES", "REC-14-COUNTRY-PAYMENT-RAILS", "REC-5-INCOTERMS-2020", "REC-11-WORLD-BANK-DOING-BUSINESS"],
    productivityGap: "No commodity prices for collateral valuation. No country risk database for sovereign rating. No Incoterms for trade finance terms.",
    topRecommendation: "REC-10-AGRI-COMMODITY-PRICES — daily spot prices would enable accurate collateral valuation for trade finance.",
  },
  {
    portalId: 10,
    portalCode: "GOV",
    portalName: "Government Agency",
    currentDatabases: ["R1-COUNTRIES (250)", "R2-HS-TARIFFS (500)", "R1-SANCTIONS (53)", "R2-JURISDICTIONS (250)"],
    recommendedDatabases: ["REC-2-WTO-TARIFF-FULL", "REC-1-FULL-UN-LOCODE", "REC-14-COUNTRY-PAYMENT-RAILS"],
    productivityGap: "No full WTO tariff database for customs declarations. No full UN/LOCODE for customs office lookup. No country payment rails for government fee collection.",
    topRecommendation: "REC-2-WTO-TARIFF-FULL — government customs agencies need the exact WTO tariff rates for every HS code × country.",
  },
  {
    portalId: 11,
    portalCode: "ADM",
    portalName: "Admin / Platform Operator",
    currentDatabases: ["R1-COUNTRIES (250)", "R3-SWIFT-BIC (200 banks)", "R1-SANCTIONS (53)", "R2-JURISDICTIONS (250)", "WORLD-REFERENCE-HUB (20 DBs)"],
    recommendedDatabases: ["REC-11-WORLD-BANK-DOING-BUSINESS", "REC-14-COUNTRY-PAYMENT-RAILS", "REC-1-FULL-UN-LOCODE"],
    productivityGap: "No country-level business environment metrics for tenant onboarding risk assessment. No full UN/LOCODE for tenant location validation.",
    topRecommendation: "REC-11-WORLD-BANK-DOING-BUSINESS — Logistics Performance Index + Doing Business metrics would enable data-driven tenant risk assessment.",
  },
  {
    portalId: 12,
    portalCode: "MP",
    portalName: "Marketplace Partner",
    currentDatabases: ["R1-COUNTRIES (250)", "R1-FX-RATES (332)", "R2-AGRI-FORECAST (32 commodities)", "R2-CARBON-FOOTPRINT", "R2-TRADE-COST (18 components)"],
    recommendedDatabases: ["REC-10-AGRI-COMMODITY-PRICES", "REC-3-VESSEL-AIS", "REC-8-PORT-CONGESTION-REALTIME", "REC-13-CARRIER-SCHEDULES", "REC-9-BUNKER-FUEL-PRICES"],
    productivityGap: "Multi-modal comparator uses static data. No real-time vessel AIS. No real-time port congestion. No carrier schedules. No bunker fuel prices.",
    topRecommendation: "REC-10-AGRI-COMMODITY-PRICES + REC-8-PORT-CONGESTION-REALTIME — live commodity prices + real-time port congestion would transform the multi-modal comparator from static to dynamic.",
  },
];

export async function GET(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip")?.trim() || "unknown";
  const rl = checkRateLimit(ip);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded (60 req/min). Try again later.", code: "RATE_LIMIT" },
      { status: 429, headers: { "X-RateLimit-Limit": String(RATE_LIMIT), "Retry-After": "60" } },
    );
  }

  // Get live DB row counts for the DOWNLOADED recommendations
  const liveCounts: Record<string, number> = {};
  const TABLE_MAP: Record<string, string> = {
    "R1-COUNTRIES": "countryData",
    "R1-FX-RATES": "fxRate",
    "R1-PORTS": "port",
    "R3-SWIFT-BIC": "tenant",
    "R3-IBAN-FORMATS": "countryRegulatoryProfile",
    "R2-HS-TARIFFS": "hsTariffRate",
    "R1-SANCTIONS": "ofacSdnEntry",
    "R1-CODEX-MRL": "codexMrl",
    "R2-PORT-CONGESTION": "portCongestionPrediction",
  };
  for (const [recId, table] of Object.entries(TABLE_MAP)) {
    try {
      if (recId === "R3-SWIFT-BIC") {
        liveCounts[recId] = await db.tenant.count({ where: { type: "BANK" } });
      } else if (recId === "R3-IBAN-FORMATS") {
        liveCounts[recId] = await db.countryRegulatoryProfile.count();
      } else if (recId === "R1-SANCTIONS") {
        const ofac = await db.ofacSdnEntry.count();
        const un = await db.unSanctionsEntry.count();
        const eu = await db.euSanctionsEntry.count();
        liveCounts[recId] = ofac + un + eu;
      } else {
        liveCounts[recId] = await (db as any)[table].count();
      }
    } catch { liveCounts[recId] = -1; }
  }

  // Summary stats
  const totalRecs = RECOMMENDATIONS.length;
  const downloaded = RECOMMENDATIONS.filter(r => r.status === "DOWNLOADED").length;
  const partial = RECOMMENDATIONS.filter(r => r.status === "PARTIAL").length;
  const notStarted = RECOMMENDATIONS.filter(r => r.status === "NOT_STARTED").length;
  const critical = RECOMMENDATIONS.filter(r => r.priority === "CRITICAL").length;
  const high = RECOMMENDATIONS.filter(r => r.priority === "HIGH").length;
  const freePublic = RECOMMENDATIONS.filter(r => r.source === "PUBLIC_FREE" || r.source === "PUBLIC_PARTIAL").length;

  return NextResponse.json({
    ok: true,
    hub: "SGTX Algorithmic Consensus Database Recommendations",
    method: "COO + CTO + PM perspectives converging — for each of the 12 portals, analyzed current state, identified productivity gaps, and recommended specific databases with priority, source, effort, and impact",
    rate_limit_per_min: RATE_LIMIT,
    rate_limit_remaining: rl.remaining,
    summary: {
      total_recommendations: totalRecs,
      downloaded: downloaded,
      partial: partial,
      not_started: notStarted,
      critical_priority: critical,
      high_priority: high,
      free_or_partial_public: freePublic,
      paid_api: RECOMMENDATIONS.filter(r => r.source === "PAID_API").length,
    },
    recommendations: RECOMMENDATIONS.map(r => ({
      ...r,
      currentRows: r.status === "DOWNLOADED" || r.status === "PARTIAL" ? liveCounts[r.id] ?? r.currentRows : r.currentRows,
    })),
    portal_analyses: PORTAL_ANALYSES,
    top_5_to_download_next: [
      "REC-1-FULL-UN-LOCODE (CRITICAL, free, 100K+ locations — unlocks every port/airport/border in the world)",
      "REC-2-WTO-TARIFF-FULL (CRITICAL, free, ~870K rows — exact tariff for every HS × country)",
      "REC-10-AGRI-COMMODITY-PRICES (HIGH, free, 100+ commodities — transforms EXW Price Intelligence from static to live)",
      "REC-7-REEFER-TEMPERATURES (HIGH, curated, 100+ commodities — every reefer shipment needs this)",
      "REC-5-INCOTERMS-2020 (HIGH, free, 11 rules — every trade contract uses an Incoterm)",
    ],
  });
}

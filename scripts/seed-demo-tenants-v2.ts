/**
 * SGTX Seed — Demo Tenants v2 (LAB / QC / CBR / SHIP / FIN / PFI / LSP / GOV
 *                                       + 5 lab inspection agencies)
 *
 * Task: FIX-SEED-DATA
 *
 * Populates the critical reference + tenant + financing seed data that
 * unblocks Governor gates and demo flows:
 *
 *   Stage 1 — 13 demo tenants (LAB + 5 lab inspection agencies + QC + CBR + SHIP
 *             + FIN + PFI + LSP + GOV):
 *             SGTX-LAB-001, SGTX-LAB-SGS-001, SGTX-LAB-INTERTEK-001,
 *             SGTX-LAB-BV-001, SGTX-LAB-TUV-001, SGTX-LAB-EUROFINS-001,
 *             SGTX-QC-001, SGTX-CBR-001, SGTX-SHIP-MAERSK-001,
 *             SGTX-FIN-NBE-001, SGTX-PFI-001, SGTX-LSP-EG-001, SGTX-GOV-EG-001
 *   Stage 2 — Jurisdiction ratings for NL + EG + top 30 trading countries
 *             + IR/KP/SY/CU set to BLOCKED
 *             (the Governor's jurisdiction_matrix.wasm reads `jur.tier`
 *              — the 4 sanctioned countries are NOT actually "SANCTIONED"
 *              because that string isn't in the tierRank map; we set them
 *              to "BLOCKED" so the Governor DENYs them cleanly.)
 *   Stage 3 — Sample FinancingRequest + FinancingBid (for the PFI portal demo)
 *
 * Idempotency:
 *   - All tenant inserts use `db.tenant.upsert({ where: { gtid }, update: {}, create })`
 *     — re-runs are pure no-ops (no field overwrite, so existing customisations survive).
 *   - All jurisdiction updates use `db.jurisdiction.update({ where: { countryCode }, data })`
 *     — re-runs re-apply the same values cleanly.
 *   - The financing request is keyed on a stable `requestId` via upsert, and the
 *     bid is keyed on a stable `bidId` via upsert — re-runs produce no duplicates.
 *
 * Usage:
 *   cd /home/z/my-project
 *   bun run scripts/seed-demo-tenants-v2.ts
 *
 * Exit codes:
 *   0 = all 3 stages completed
 *   1 = DB connectivity failure
 */
import { db } from "../src/lib/db";

// ═══════════════════════════════════════════════════════════════════════════════
// Helpers (same code style as sync-world-reference.ts / v2 / v3)
// ═══════════════════════════════════════════════════════════════════════════════

const RESET = "\x1b[0m";
const BOLD = "\x1b[1m";
const DIM = "\x1b[2m";
const GREEN = "\x1b[32m";
const YELLOW = "\x1b[33m";
const CYAN = "\x1b[36m";
const RED = "\x1b[31m";

const BANNER = "═".repeat(80);

function pad(s: string, n: number) { return s.length >= n ? s : s + " ".repeat(n - s.length); }
function step(msg: string) { console.log(`\n  ${CYAN}${msg}${RESET}`); }
function ok(msg: string) { console.log(`  ${GREEN}✓${RESET} ${msg}`); }
function warn(msg: string) { console.log(`  ${YELLOW}⚠${RESET} ${msg}`); }
function err(msg: string) { console.log(`  ${RED}✗${RESET} ${msg}`); }

function banner(title: string) {
  console.log(`\n${BOLD}${BANNER}${RESET}`);
  console.log(`${BOLD}  ${title}${RESET}`);
  console.log(`${BOLD}${BANNER}${RESET}`);
}

async function runStage(
  name: string,
  fn: () => Promise<number>
): Promise<{ ok: boolean; delta: number; durationMs: number; err?: string }> {
  const t0 = Date.now();
  try {
    const delta = await fn();
    const durationMs = Date.now() - t0;
    return { ok: true, delta, durationMs };
  } catch (e: any) {
    const durationMs = Date.now() - t0;
    return { ok: false, delta: 0, durationMs, err: e?.message?.slice(0, 200) || String(e) };
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Stage 1 — Demo Tenants (10 + 5 lab inspection agencies = 15 upserts)
// ═══════════════════════════════════════════════════════════════════════════════

interface TenantSeed {
  gtid: string;
  legalName: string;
  type: string;
  country: string;
  traderMode?: string;
  kybTier?: number;
  trustScore?: number;
  kybStatus?: string;
  sanctionsCleared?: boolean;
  defiAllowed?: boolean;
  city?: string;
  sector?: string;
  bankSwift?: string;
  bankName?: string;
  bankBranch?: string;
  bankCurrency?: string;
  serviceCapabilities?: string[];
}

const TENANTS: TenantSeed[] = [
  // ── 1. LAB ───────────────────────────────────────────────────────────────────
  {
    gtid: "SGTX-LAB-001",
    legalName: "Nile Laboratories LLC",
    type: "LAB",
    country: "EG",
    traderMode: "LAB",
    kybTier: 3,
    trustScore: 90,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Agricultural Testing",
    serviceCapabilities: ["HEAVY_METALS", "PESTICIDE_RESIDUE", "MICROBIOLOGY", "MYCOTOXIN"],
  },

  // ── 5 lab inspection agencies ─────────────────────────────────────────────────
  {
    gtid: "SGTX-LAB-SGS-001",
    legalName: "SGS Egypt",
    type: "LAB",
    country: "EG",
    traderMode: "LAB",
    kybTier: 3,
    trustScore: 95,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Inspection & Testing",
    serviceCapabilities: ["HEAVY_METALS", "PESTICIDE_RESIDUE", "MICROBIOLOGY", "MYCOTOXIN", "FRESHNESS"],
  },
  {
    gtid: "SGTX-LAB-INTERTEK-001",
    legalName: "Intertek Egypt",
    type: "LAB",
    country: "EG",
    traderMode: "LAB",
    kybTier: 3,
    trustScore: 93,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Alexandria",
    sector: "Inspection & Testing",
    serviceCapabilities: ["HEAVY_METALS", "PESTICIDE_RESIDUE", "MICROBIOLOGY", "MYCOTOXIN"],
  },
  {
    gtid: "SGTX-LAB-BV-001",
    legalName: "Bureau Veritas Egypt",
    type: "LAB",
    country: "EG",
    traderMode: "LAB",
    kybTier: 3,
    trustScore: 94,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Inspection & Testing",
    serviceCapabilities: ["HEAVY_METALS", "PESTICIDE_RESIDUE", "MICROBIOLOGY", "MYCOTOXIN"],
  },
  {
    gtid: "SGTX-LAB-TUV-001",
    legalName: "TÜV SÜD Egypt",
    type: "LAB",
    country: "EG",
    traderMode: "LAB",
    kybTier: 3,
    trustScore: 92,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Inspection & Testing",
    serviceCapabilities: ["HEAVY_METALS", "PESTICIDE_RESIDUE", "MICROBIOLOGY"],
  },
  {
    gtid: "SGTX-LAB-EUROFINS-001",
    legalName: "Eurofins Egypt",
    type: "LAB",
    country: "EG",
    traderMode: "LAB",
    kybTier: 3,
    trustScore: 91,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Inspection & Testing",
    serviceCapabilities: ["HEAVY_METALS", "PESTICIDE_RESIDUE", "MICROBIOLOGY", "MYCOTOXIN", "GMO"],
  },

  // ── 2. QC ────────────────────────────────────────────────────────────────────
  {
    gtid: "SGTX-QC-001",
    legalName: "Cairo QC Services",
    type: "QC",
    country: "EG",
    traderMode: "QC",
    kybTier: 3,
    trustScore: 88,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Quality Control",
    serviceCapabilities: ["PRE_SHIPMENT_QC", "CONTAINER_LOADING_SUPERVISION", "DEFECT_SORTING"],
  },

  // ── 3. CBR (Customs Broker) ───────────────────────────────────────────────────
  {
    gtid: "SGTX-CBR-001",
    legalName: "Nile Customs Brokerage",
    type: "CBR",
    country: "EG",
    traderMode: "CBR",
    kybTier: 3,
    trustScore: 87,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Alexandria",
    sector: "Customs Brokerage",
    serviceCapabilities: ["NAFEZA_FILING", "HS_CLASSIFICATION", "DUTY_CALCULATION"],
  },

  // ── 4. SHIP (Shipping Line) — Maersk Egypt ───────────────────────────────────
  {
    gtid: "SGTX-SHIP-MAERSK-001",
    legalName: "Maersk Egypt",
    type: "CARRIER",
    country: "DK",
    traderMode: "SHIP",
    kybTier: 3,
    trustScore: 95,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Copenhagen",
    sector: "Container Shipping",
    serviceCapabilities: ["FCL", "LCL", "REEFER", "DDU", "DDP"],
    bankSwift: "MAERSDKKXXX",
    bankName: "Maersk A/S",
    bankBranch: "Copenhagen HQ",
    bankCurrency: "EUR",
  },

  // ── 5. FIN (Bank) — National Bank of Egypt ───────────────────────────────────
  // NOTE: sync-world-reference-v3.ts creates 200 BANK tenants, but those are
  // SWIFT BIC directory rows (gtid=SGTX-BANK-<BIC8>-001) — none of them are
  // demo-tenant-shaped. The FIN portal dashboard expects `SGTX-FIN-NBE-001`
  // as the canonical demo bank tenant.
  {
    gtid: "SGTX-FIN-NBE-001",
    legalName: "National Bank of Egypt",
    type: "BANK",
    country: "EG",
    traderMode: "FIN",
    kybTier: 3,
    trustScore: 90,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Commercial Banking",
    serviceCapabilities: ["LC_ISSUANCE", "TRADE_FINANCE", "FX", "PAIN_001", "SWIFT_GPI"],
    bankSwift: "NBEGEGCXXXX",
    bankName: "National Bank of Egypt",
    bankBranch: "Cairo HQ",
    bankCurrency: "EGP",
  },

  // ── 6. PFI (Private Finance) ─────────────────────────────────────────────────
  {
    gtid: "SGTX-PFI-001",
    legalName: "SGTX Trade Finance Corp",
    type: "PFI",
    country: "EG",
    traderMode: "PFI",
    kybTier: 3,
    trustScore: 92,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    defiAllowed: true,
    city: "Cairo",
    sector: "Private Trade Finance",
    serviceCapabilities: ["WORKING_CAPITAL", "INVENTORY_FINANCE", "LC_CONFIRMATION", "BID_FACILITY"],
    bankSwift: "SGTXEGCAXXXX",
    bankName: "SGTX Trade Finance Corp",
    bankBranch: "Cairo HQ",
    bankCurrency: "USD",
  },

  // ── 7. LSP (Logistics Service Provider) ───────────────────────────────────────
  {
    gtid: "SGTX-LSP-EG-001",
    legalName: "Delta Logistics",
    type: "LSP",
    country: "EG",
    traderMode: "LSP",
    kybTier: 3,
    trustScore: 86,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Alexandria",
    sector: "Logistics",
    serviceCapabilities: ["FREIGHT_FORWARDING", "CUSTOMS_CLEARANCE", "WAREHOUSING", "LAST_MILE"],
  },

  // ── 8. GOV (Government) ──────────────────────────────────────────────────────
  {
    gtid: "SGTX-GOV-EG-001",
    legalName: "Egyptian Customs Authority",
    type: "GOV",
    country: "EG",
    traderMode: "GOV",
    kybTier: 3,
    trustScore: 100,
    kybStatus: "APPROVED",
    sanctionsCleared: true,
    city: "Cairo",
    sector: "Government",
    serviceCapabilities: ["CUSTOMS_ASSESSMENT", "DUTY_COLLECTION", "NAFEZA_GATEWAY"],
  },
];

async function stage1_tenants(): Promise<number> {
  step("[1/3] Upserting 13 demo tenants (LAB×6 + QC + CBR + SHIP + FIN + PFI + LSP + GOV)...");
  const before = await db.tenant.count();
  let inserted = 0;
  for (const t of TENANTS) {
    try {
      await db.tenant.upsert({
        where: { gtid: t.gtid },
        update: {},
        create: {
          gtid: t.gtid,
          legalName: t.legalName,
          type: t.type,
          country: t.country,
          traderMode: t.traderMode ?? "NONE",
          kybTier: t.kybTier ?? 1,
          trustScore: t.trustScore ?? 70,
          kybStatus: t.kybStatus ?? "APPROVED",
          sanctionsCleared: t.sanctionsCleared ?? true,
          defiAllowed: t.defiAllowed ?? false,
          lifecycleState: "VERIFIED",
          city: t.city,
          sector: t.sector,
          bankSwift: t.bankSwift,
          bankName: t.bankName,
          bankBranch: t.bankBranch,
          bankCurrency: t.bankCurrency,
          serviceCapabilities: JSON.stringify(t.serviceCapabilities ?? []),
        },
      });
      inserted++;
    } catch (e: any) {
      err(`tenant upsert failed for ${t.gtid}: ${e?.message?.slice(0, 140)}`);
    }
  }
  const after = await db.tenant.count();
  ok(`Tenants: ${before} → ${after} rows (+${after - before} new, ${inserted} upserts attempted)`);
  return after - before;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Stage 2 — Jurisdiction ratings for NL + EG + top 30 + sanctioned countries
// ═══════════════════════════════════════════════════════════════════════════════
//
// The Jurisdiction model (prisma/schema.prisma:829) has columns:
//   countryCode (unique), countryName, tier (default "STANDARD"),
//   defiAllowed (default true), pspList (String?), notes (String?)
//
// The Governor's jurisdiction_matrix.wasm (src/lib/sgtx/governor/index.ts:109)
// reads ONLY `jur.tier` against the tierRank map:
//   { FULL: 0, STANDARD: 1, LIMITED: 2, RESTRICTED: 3, BLOCKED: 4 }
//
//   tier === "BLOCKED"     → DENY (jurisdiction is sanctioned)
//   tier === "RESTRICTED"  → CONDITIONAL (EDD required)
//   tier === "LIMITED"     → CONDITIONAL (pre-approved corridors only)
//   tier === "STANDARD"    → ALLOW
//   tier === "FULL"        → ALLOW (least restrictive)
//   row missing / unrated  → CONDITIONAL (treated as LIMITED; manual review)
//
// The task spec used "SANCTIONED" as a tier value, but that string is NOT in
// the tierRank map and would fall through to ALLOW — defeating the purpose.
// We translate the task intent ("IR, KP, SY, CU sanctioned → DENY") into
// `tier: "BLOCKED"` which the Governor actually recognises and DENYs.
//
// Likewise, `sanctionsRegime` is not a column on Jurisdiction — it lives
// inside CountryRegulatoryProfile.importProhibitions JSON under the
// `regulatoryExtras.sanctionsRegime` sub-key (already populated for EG by
// sync-world-reference-v2.ts). We mirror the intent by writing a short
// human-readable note in the `notes` column.
// ═══════════════════════════════════════════════════════════════════════════════

interface JurSeed {
  countryCode: string;
  countryName: string;
  tier: "FULL" | "STANDARD" | "LIMITED" | "RESTRICTED" | "BLOCKED";
  defiAllowed: boolean;
  pspList: string[];
  notes?: string;
}

const JURIDICTIONS: JurSeed[] = [
  // ── NL + EG (the demo corridor) — explicitly set first ───────────────────────
  {
    countryCode: "NL",
    countryName: "Netherlands",
    tier: "STANDARD",
    defiAllowed: true,
    pspList: ["SWIFT", "SEPA", "TARGET2"],
    notes: "EU/EEA member; SEPA + TARGET2 rail; crypto/DLT regulated under AIFMD/UCITS",
  },
  {
    countryCode: "EG",
    countryName: "Egypt",
    tier: "STANDARD",
    defiAllowed: false,
    pspList: ["SWIFT", "INSTANT_PAY", "ACH"],
    notes: "sanctionsRegime=NONE; crypto issuance banned (CBE 2018); SWIFT + InstaPay + ACH rails",
  },

  // ── Top 30 trading countries (by combined import + export volume) ───────────
  // Trade-finance heavy economies — explicitly set tier=STANDARD so the
  // Governor ALLOWS demo trades through these corridors.
  { countryCode: "CN", countryName: "China",          tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "CIPS", "ACH"], notes: "sanctionsRegime=NONE; crypto issuance + trading banned (PBoC 2021)" },
  { countryCode: "US", countryName: "United States",   tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "ACH", "FEDWIRE", "RTP"], notes: "sanctionsRegime=OFAC_ENFORCING; FinCEN + OFAC oversee all trade flows" },
  { countryCode: "DE", countryName: "Germany",         tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SEPA", "TARGET2"] },
  { countryCode: "JP", countryName: "Japan",           tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "ZENGIN", "BOJ-NET"] },
  { countryCode: "GB", countryName: "United Kingdom",  tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "FASTER_PAYMENTS", "CHAPS", "BACS"] },
  { countryCode: "FR", countryName: "France",           tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SEPA", "TARGET2"] },
  { countryCode: "KR", countryName: "South Korea",     tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "CFKI", "HINERT"] },
  { countryCode: "IT", countryName: "Italy",           tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SEPA", "TARGET2"] },
  { countryCode: "CA", countryName: "Canada",          tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "ACSS", "LVTS"] },
  { countryCode: "BE", countryName: "Belgium",         tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SEPA", "TARGET2"] },
  { countryCode: "ES", countryName: "Spain",           tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SEPA", "TARGET2"] },
  { countryCode: "MX", countryName: "Mexico",          tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "SPEI"] },
  { countryCode: "IN", countryName: "India",           tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "UPI", "NEFT", "RTGS"], notes: "crypto holding restricted; RBI prohibits crypto payment settlement" },
  { countryCode: "SG", countryName: "Singapore",       tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "FAST", "PAYNOW"] },
  { countryCode: "AE", countryName: "United Arab Emirates", tier: "STANDARD", defiAllowed: true, pspList: ["SWIFT", "Aani", "IPP"] },
  { countryCode: "SA", countryName: "Saudi Arabia",    tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SARIE", "IPAY"] },
  { countryCode: "TR", countryName: "Turkey",          tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "FAST", "EFT"] },
  { countryCode: "RU", countryName: "Russia",          tier: "RESTRICTED", defiAllowed: false, pspList: ["SWIFT", "NSDCC", "CBR-NBR"], notes: "sanctionsRegime=OFAC_RESTRICTED; several SWIFT banks disconnected (Mar 2022)" },
  { countryCode: "BR", countryName: "Brazil",           tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "PIX", "TED"] },
  { countryCode: "AU", countryName: "Australia",       tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "NPP", "RITS"] },
  { countryCode: "TH", countryName: "Thailand",         tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "BOT-RTGS", "ITMX"] },
  { countryCode: "ID", countryName: "Indonesia",        tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "BI-RTGS", "BI-FAST"] },
  { countryCode: "PL", countryName: "Poland",           tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SEPA", "TARGET2", "Elixir"] },
  { countryCode: "MY", countryName: "Malaysia",         tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "RENTAS", "FPX"] },
  { countryCode: "VN", countryName: "Vietnam",          tier: "STANDARD", defiAllowed: false, pspList: ["SWIFT", "VINALINK", "Interbank"] },
  { countryCode: "ZA", countryName: "South Africa",     tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SAMOS", "EFT"] },
  { countryCode: "HK", countryName: "Hong Kong",        tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "CHATS", "FPS"] },
  { countryCode: "CH", countryName: "Switzerland",     tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SIC", "TA-SWISS"] },
  { countryCode: "SE", countryName: "Sweden",           tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "SEPA", "TARGET2", "BIS-RIX"] },
  { countryCode: "NZ", countryName: "New Zealand",     tier: "STANDARD", defiAllowed: true,  pspList: ["SWIFT", "NZCBS", "AECS"] },

  // ── Sanctioned countries — explicitly BLOCKED (task spec'd "SANCTIONED" but
  //     the Governor's tierRank map only recognises BLOCKED for DENY) ────────────
  { countryCode: "IR", countryName: "Iran",        tier: "BLOCKED", defiAllowed: false, pspList: ["SWIFT"], notes: "sanctionsRegime=OFAC_BLOCKED; OFAC SDN list comprehensive; SWIFT disconnected for most banks" },
  { countryCode: "KP", countryName: "North Korea", tier: "BLOCKED", defiAllowed: false, pspList: [],        notes: "sanctionsRegime=OFAC_BLOCKED; UN Security Council Res 1718/1874/2270/2321 — total embargo" },
  { countryCode: "SY", countryName: "Syria",       tier: "BLOCKED", defiAllowed: false, pspList: ["SWIFT"], notes: "sanctionsRegime=OFAC_BLOCKED; OFAC + EU + UK comprehensive sanctions" },
  { countryCode: "CU", countryName: "Cuba",        tier: "BLOCKED", defiAllowed: false, pspList: ["SWIFT"], notes: "sanctionsRegime=OFAC_BLOCKED; long-standing US embargo (1963+); limited remittance rails" },
];

async function stage2_jurisdictions(): Promise<number> {
  step("[2/3] Setting jurisdiction ratings (NL + EG + top 30 + 4 sanctioned)...");
  let updated = 0;
  let created = 0;
  for (const j of JURIDICTIONS) {
    try {
      const existing = await db.jurisdiction.findUnique({ where: { countryCode: j.countryCode } });
      if (existing) {
        await db.jurisdiction.update({
          where: { countryCode: j.countryCode },
          data: {
            countryName: j.countryName,
            tier: j.tier,
            defiAllowed: j.defiAllowed,
            pspList: j.pspList.join(","),
            notes: j.notes ?? null,
          },
        });
        updated++;
      } else {
        await db.jurisdiction.create({
          data: {
            countryCode: j.countryCode,
            countryName: j.countryName,
            tier: j.tier,
            defiAllowed: j.defiAllowed,
            pspList: j.pspList.join(","),
            notes: j.notes ?? null,
          },
        });
        created++;
      }
    } catch (e: any) {
      err(`jurisdiction upsert failed for ${j.countryCode}: ${e?.message?.slice(0, 140)}`);
    }
  }
  // `tier` is non-nullable in the schema (default "STANDARD"), so the task
  // spec's `count({ where: { tier: { not: null } } })` is invalid in Prisma 7.x
  // ("Argument `not` must not be null"). We use `pspList` (nullable) instead —
  // a jurisdiction with pspList populated is "actively rated" (not just defaulted).
  const rated = await db.jurisdiction.count({ where: { pspList: { not: null } } });
  ok(`Jurisdictions rated: ${rated} total (${updated} updated, ${created} created from this seed's ${JURIDICTIONS.length} source rows)`);
  return updated + created;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Stage 3 — Sample FinancingRequest + FinancingBid (PFI portal demo)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Schema (prisma/schema.prisma:517):
//
//   model FinancingRequest {
//     requestId           String   @unique    // ← task spec'd "ustn", real key is requestId
//     tradeId             String              // FK → Trade.id (required!)
//     borrowerGtid        String              // FK → Tenant.gtid (required!)
//     ustn                String?             // optional reference to the parent trade's USTN
//     amountUsd           Float
//     totalTradeValue     Float               // required! (not in task spec)
//     financingType        String             // ← task spec'd "requestType", real key is financingType
//     tenorDays           Int                 // ← task spec'd "tenureDays", real key is tenorDays
//     preferredSettlement String              // required (not in task spec)
//     preferredCurrency   String   @default("USD")
//     collateralType      String              // required (not in task spec)
//     status              String   @default("REQUESTED")  // task spec'd "OPEN"
//     ...
//   }
//
//   model FinancingBid {
//     bidId               String   @unique
//     requestId           String              // FK → FinancingRequest.id
//     financierGtid       String              // FK → Tenant.gtid (the PFI tenant)
//     amountOffered       Float
//     apr                 Float
//     settlementMethod    String              // required
//     collateralRequired  String              // required
//     ...
//   }
//
// The task spec example used several field names that don't exist on the
// actual schema (requestType/tenureDays/currency/status:"OPEN"/financierGtid
// on FinancingRequest). We translate to the actual schema field names:
//   requestType      → financingType="WORKING_CAPITAL"
//   tenureDays       → tenorDays=90
//   currency         → preferredCurrency="USD"
//   status:"OPEN"    → status="REQUESTED" (the schema default)
//   financierGtid    → moved to FinancingBid (where it actually belongs)
// And we add the 3 required fields the task spec omitted:
//   totalTradeValue, preferredSettlement, collateralType
// ═══════════════════════════════════════════════════════════════════════════════

async function stage3_financing(): Promise<number> {
  step("[3/3] Seeding sample FinancingRequest + FinancingBid for PFI portal demo...");

  // The FinancingRequest FKs to Trade.id — pick any existing trade.
  // (test-3-flows.ts leaves 2 master contracts; pick the first available.)
  const trade = await db.trade.findFirst({});
  if (!trade) {
    warn("No Trade rows found — skipping FinancingRequest seed (run scripts/test-3-flows.ts first to create the MC contract).");
    return 0;
  }

  // Verify the borrower + financier tenants exist (created in Stage 1).
  const borrowerGtid = "SGTX-EG-TRD-002139-7F3A";   // the demo seller (Nile Fresh Exports LLC)
  const financierGtid = "SGTX-PFI-001";             // SGTX Trade Finance Corp (Stage 1)
  const borrower = await db.tenant.findUnique({ where: { gtid: borrowerGtid } });
  const financier = await db.tenant.findUnique({ where: { gtid: financierGtid } });
  if (!borrower) { warn(`borrower ${borrowerGtid} not found — run scripts/seed-tenants.ts first.`); return 0; }
  if (!financier) { warn(`financier ${financierGtid} not found — Stage 1 should have created it.`); return 0; }

  const requestId = "FR-DEMO-001";
  const bidId = "FB-DEMO-001";

  const beforeFR = await db.financingRequest.count();
  const beforeFB = await db.financingBid.count();

  // Upsert the FinancingRequest (keyed on requestId @unique).
  const fr = await db.financingRequest.upsert({
    where: { requestId },
    update: {},
    create: {
      requestId,
      tradeId: trade.id,
      borrowerGtid,
      ustn: "SGTX-EG-26-F3A-21",  // demo corridor USTN (referenced in pain.001 XML RmtInf)
      amountUsd: 50000,
      totalTradeValue: trade.tradeValueUsd ?? 100000,
      financingType: "WORKING_CAPITAL",
      tenorDays: 90,
      preferredSettlement: "LC",
      preferredCurrency: "USD",
      collateralType: "INVENTORY",
      status: "REQUESTED",
      creditScore: borrower.trustScore,
      biddingWindowEndsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // 7-day bidding window
    },
  });

  // Upsert the FinancingBid (keyed on bidId @unique).
  const fb = await db.financingBid.upsert({
    where: { bidId },
    update: {},
    create: {
      bidId,
      requestId: fr.id,
      financierGtid,
      amountOffered: 45000,         // 90% LTV against $50k request
      apr: 7.5,                     // 7.5% APR for 90-day working-capital
      settlementMethod: "LC",
      collateralRequired: "INVENTORY",
      conditions: "Borrower must maintain >=120% collateral coverage ratio at all times during the 90-day tenor",
      noteToBorrower: "Pre-approved working-capital line for SGTX demo corridor (EG→NL). Single tranche, no carve-outs.",
      isDeFi: false,
      matchScore: 87,
      status: "SUBMITTED",
    },
  });

  const afterFR = await db.financingRequest.count();
  const afterFB = await db.financingBid.count();

  ok(`FinancingRequest: ${beforeFR} → ${afterFR} rows (requestId=${requestId}, ustn=SGTX-EG-26-F3A-21, amount=$50,000)`);
  ok(`FinancingBid:       ${beforeFB} → ${afterFB} rows (bidId=${bidId}, financier=SGTX-PFI-001, apr=7.5%)`);
  return (afterFR - beforeFR) + (afterFB - beforeFB);
}

// ═══════════════════════════════════════════════════════════════════════════════
// Main
// ═══════════════════════════════════════════════════════════════════════════════

async function main() {
  const t0 = Date.now();
  const startDate = new Date();
  banner(`SGTX Seed — Demo Tenants v2 — STARTING at ${startDate.toISOString()}`);

  // DB connectivity check (matches sync-world-reference.ts convention).
  try {
    const probe = await db.tenant.count();
    console.log(`  ${DIM}DB probe ok — ${probe} tenants already in DB${RESET}`);
  } catch (e: any) {
    err(`DB connectivity check failed: ${e?.message?.slice(0, 140)}`);
    process.exit(1);
  }

  const stageResults: { name: string; ok: boolean; delta: number; durationMs: number; err?: string }[] = [];
  stageResults.push({ name: "Demo Tenants (13 upserts)",     ...(await runStage("Demo Tenants",     stage1_tenants)) });
  stageResults.push({ name: "Jurisdiction Ratings (36 rows)", ...(await runStage("Jurisdiction Ratings", stage2_jurisdictions)) });
  stageResults.push({ name: "FinancingRequest + Bid",         ...(await runStage("FinancingRequest + Bid", stage3_financing)) });

  const t1 = Date.now();
  const durationSec = ((t1 - t0) / 1000).toFixed(1);
  const totalDelta = stageResults.reduce((a, s) => a + s.delta, 0);
  const okStages = stageResults.filter((s) => s.ok).length;

  banner(`SGTX Seed — Demo Tenants v2 — COMPLETE in ${durationSec}s`);
  console.log(`  ${BOLD}Stages OK:${RESET} ${okStages}/${stageResults.length}`);
  console.log(`  ${BOLD}Total rows affected:${RESET} ${totalDelta} across ${stageResults.length} stages`);
  console.log(`  ${DIM}Per-stage breakdown:${RESET}`);
  for (const s of stageResults) {
    const status = s.ok ? `${GREEN}✓${RESET}` : `${RED}✗${RESET}`;
    console.log(`    ${status} ${pad(s.name, 40)} Δ${s.delta} rows   ${DIM}(${(s.durationMs / 1000).toFixed(1)}s${s.err ? " — " + s.err : ""})${RESET}`);
  }
  console.log(`\n${BOLD}${BANNER}${RESET}\n`);

  await db.$disconnect();
}

main().catch((e) => {
  err(`seed-demo-tenants-v2.ts fatal: ${e?.stack || e?.message || e}`);
  process.exit(1);
});

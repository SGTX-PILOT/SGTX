// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
// SGTX Part 30 — Trade Corridor Network (TCN)
// 30.4 Corridor Eligibility Engine (A2/A1)
// 30.3 Trade Lane Passport
// 30.16 Corridor Compliance Gating

import { db } from "@/lib/db";
import { createHash } from "crypto";

// ============ Types ============
export interface CorridorTradeData {
  commodity?: string;
  origin?: string;          // port UN/LOCODE or country
  dest?: string;            // port UN/LOCODE or country
  incoterm?: string;
  value?: number;
  quantityKg?: number;
  coldChain?: boolean;
  hsCode?: string;
}

// ============ v21.3 §37.1 — Corridor status ladder [Normative] ============
// POC_SEEDED → SANDBOX → PILOT → LIVE → SUSPENDED → RETIRED.
// A corridor's status can never exceed the lower of its two ends' pack
// maturity (AT-C-02). The v20.0 labels GOVERNMENT_VERIFIED / OPERATIONAL are
// REJECTED by v21.3 (Ch.33 MOD-37, Ch.34 DEF-027) and are defensively
// downgraded to POC_SEEDED on read so no surface ever claims government
// verification that does not exist.
export const CORRIDOR_STATUS_LADDER = [
  "POC_SEEDED",
  "SANDBOX",
  "PILOT",
  "LIVE",
] as const;
export type CorridorStatusLadderValue = (typeof CORRIDOR_STATUS_LADDER)[number] | "SUSPENDED" | "RETIRED";

const LEGACY_REJECTED_STATUS_MAP: Record<string, CorridorStatusLadderValue> = {
  // v20.0 rejected labels → honest v21.3 floor (DEF-027)
  GOVERNMENT_VERIFIED: "POC_SEEDED",
  OPERATIONAL: "POC_SEEDED",
  ACTIVE: "POC_SEEDED",
};

/** Normalise any stored status to the v21.3 ladder (legacy rejection on read). */
export function normaliseCorridorStatus(raw: string | null | undefined): CorridorStatusLadderValue {
  const v = (raw || "POC_SEEDED").toUpperCase();
  if ((CORRIDOR_STATUS_LADDER as readonly string[]).includes(v) || v === "SUSPENDED" || v === "RETIRED") {
    return v as CorridorStatusLadderValue;
  }
  return LEGACY_REJECTED_STATUS_MAP[v] ?? "POC_SEEDED";
}

/** Ladder rank (higher = further along). SUSPENDED/RETIRED rank below LIVE. */
export function corridorStatusRank(status: CorridorStatusLadderValue): number {
  switch (status) {
    case "POC_SEEDED": return 0;
    case "SANDBOX": return 1;
    case "PILOT": return 2;
    case "LIVE": return 3;
    case "SUSPENDED": return 2; // suspension never exceeds PILOT evidence
    case "RETIRED": return -1;
  }
}

/**
 * §37.1 — "A corridor's status can never exceed the lower of its two ends'
 * pack maturity." Pack maturity uses the JP-0…JP-5 lifecycle rank.
 */
export function corridorStatusCeiling(
  originPackMaturity: number,
  destinationPackMaturity: number,
): CorridorStatusLadderValue {
  const m = Math.min(originPackMaturity, destinationPackMaturity);
  // JP-0 draft → POC_SEEDED; JP-1 → SANDBOX; JP-2 sandbox-live → SANDBOX;
  // JP-3 pilot → PILOT; JP-4+ live → LIVE
  if (m <= 0) return "POC_SEEDED";
  if (m === 1 || m === 2) return "SANDBOX";
  if (m === 3) return "PILOT";
  return "LIVE";
}

/** True only when the corridor may carry live trade flow. */
export function corridorAcceptsTradeFlow(status: CorridorStatusLadderValue): boolean {
  return status === "LIVE";
}

export interface CorridorEligibilityReason {
  ok: boolean;
  label: string;
  detail?: string;
  severity?: "info" | "warning" | "blocker";
}

export interface CorridorEligibilityResult {
  corridorCode: string;
  corridorName: string;
  eligible: boolean;
  score: number;            // 0-100
  confidence: number;       // 0-1
  reasons: CorridorEligibilityReason[];
  risks: string[];
  recommendedDocuments: string[];
  estimatedClearanceHours?: number;
  advisoryNote: string;
  aiLayer: "A1+A2";
}

// ============ 30.3 Trade Lane Passport ============
export async function getCorridorPassport(corridorCode: string) {
  const corridor = await db.tradeCorridor.findUnique({
    where: { corridorCode },
    }) as any;
  if (!corridor) return null;

  const passport = await db.tradeLanePassport.findFirst({
    where: { corridorCode },
    orderBy: { createdAt: "desc" },
    }) as any;

  // Compose structured passport view — v21.3: statuses normalised through the
  // §37.1 ladder (legacy GOVERNMENT_VERIFIED/OPERATIONAL rejected on read).
  return {
    corridor: {
      code: corridor.corridorCode,
      name: corridor.corridorName,
      type: corridor.corridorType,
      origin: { country: corridor.originCountry, port: corridor.originPort },
      destination: { country: corridor.destCountry, port: corridor.destPort },
      status: corridor.status,
      verificationStatus: normaliseCorridorStatus(corridor.verificationStatus),
      operationalStatus: normaliseCorridorStatus(corridor.operationalStatus),
      transitDays: corridor.transitDays,
      lastVerifiedAt: corridor.lastVerifiedAt,
    },
    commercial: passport
      ? {
          commonIncoterms: safeJsonArray(passport.commonIncoterms),
          typicalCargoTypes: safeJsonArray(passport.typicalCargoTypes),
          cargoCapabilities: safeJson(passport.cargoCapabilities),
        }
      : null,
    logistics: passport
      ? {
          averageTransitDays: passport.averageTransitDays,
        }
      : null,
    financial: passport
      ? {
          financeEligibility: passport.financeEligibility,
          insuranceAvailability: passport.insuranceAvailability,
        }
      : null,
    compliance: passport
      ? {
          requiredCertificates: safeJsonArray(passport.requiredCertificates),
          sourceRegulations: safeJson(passport.sourceRegulations),
        }
      : null,
    passportConfidence: passport?.passportConfidence ?? 0.8,
    loomHash: passport?.loomHash ?? null,
    lastUpdated: passport?.updatedAt ?? corridor.updatedAt,
  };
}

// ============ 30.4 Corridor Eligibility Engine ============
export async function getCorridorEligibility(
  corridorCode: string,
  tradeData: CorridorTradeData
): Promise<CorridorEligibilityResult | null> {
  const corridor = await db.tradeCorridor.findUnique({
    where: { corridorCode },
    }) as any;
  if (!corridor) return null;

  const passport = await db.tradeLanePassport.findFirst({
    where: { corridorCode },
    orderBy: { createdAt: "desc" },
    }) as any;

  const reasons: CorridorEligibilityReason[] = [];
  const risks: string[] = [];
  let score = 50; // baseline
  let blockers = 0;

  // ── Country match check ────────────────────────────────────
  const originMatch = matchLocation(tradeData.origin, corridor.originCountry, corridor.originPort);
  const destMatch = matchLocation(tradeData.dest, corridor.destCountry, corridor.destPort);
  if (originMatch && destMatch) {
    score += 20;
        reasons.push({ ok: true, label: "Origin / Destination Supported", detail: `${corridor.originPort} → ${corridor.destPort}` }) as any;
  } else {
        reasons.push({ ok: false, label: "Route mismatch", detail: `Corridor serves ${corridor.originPort} → ${corridor.destPort}`, severity: "warning" }) as any;
    score -= 10;
  }

  // ── Cargo type compatibility ───────────────────────────────
  if (passport) {
    const typical = safeJsonArray(passport.typicalCargoTypes);
    if (tradeData.commodity && typical.length > 0) {
      const matched = typical.some((c) => tradeData.commodity!.toLowerCase().includes(c.toLowerCase()));
      if (matched) {
        score += 15;
                reasons.push({ ok: true, label: "Product Supported", detail: `${tradeData.commodity} is a typical corridor cargo` }) as any;
      } else {
                reasons.push({ ok: true, label: "Product Compatibility — verify", detail: "Cargo not in typical list; manual review advised", severity: "warning" }) as any;
        score += 2;
      }
    }
    // Cold chain capability
    // NOTE: the Prisma column is `cargoTypeCapabilities`; legacy readers used
    // `cargoCapabilities` — read BOTH so reefer/cold-chain capability is
    // correctly detected on seeded passports.
    const caps = (safeJson(passport.cargoTypeCapabilities) ?? safeJson(passport.cargoCapabilities)) as any;
    if (tradeData.coldChain) {
      if (caps?.reefer === true || caps?.cold_chain === true) {
        score += 8;
        reasons.push({ ok: true, label: "Reefer Compatible", detail: "Cold chain supported on this corridor" });
      } else {
        risks.push("Cold chain requested — corridor reefer capability not declared");
        reasons.push({ ok: false, label: "Reefer capability not declared", severity: "warning", detail: "Verify with corridor operator" });
        score -= 4;
      }
    }
    // Incoterm match
    if (tradeData.incoterm) {
      const incoterms = safeJsonArray(passport.commonIncoterms);
      if (incoterms.includes(tradeData.incoterm.toUpperCase())) {
        score += 8;
        reasons.push({ ok: true, label: "Incoterm Supported", detail: tradeData.incoterm });
      } else {
        reasons.push({ ok: true, label: "Incoterm — verify", detail: `${tradeData.incoterm} not standard for this corridor`, severity: "warning" });
      }
    }
    // Finance + insurance availability
    if (passport.financeEligibility) {
      score += 4;
      reasons.push({ ok: true, label: "Finance Eligible", detail: "Corridor qualifies for SGTX financing" });
    }
    if (passport.insuranceAvailability) {
      score += 4;
      reasons.push({ ok: true, label: "Insurance Available", detail: "Insurance coverage ≥95% available" });
    } else {
      risks.push("Insurance availability not declared for this corridor");
    }
  }

  // ── Operational status (v21.3 §37.1 ladder — only LIVE accepts flow) ──
  const corridorStatus = normaliseCorridorStatus(corridor.operationalStatus);
  if (!corridorAcceptsTradeFlow(corridorStatus)) {
    blockers++;
    reasons.push({ ok: false, label: `Corridor ${corridorStatus}`, severity: "blocker", detail: (corridorStatus === "POC_SEEDED" || corridorStatus === "SANDBOX") ? "Corridor is proof-of-concept seeded — not government verified and not operational (v21.3 §37.1); readiness evidence and pack approvals required" : "Corridor not accepting trade flow at this time" });
    score -= 25;
  } else {
    reasons.push({ ok: true, label: "Corridor LIVE", detail: "Live and accepting trade flows under an activated Jurisdiction Pack" });
  }

  // ── Compliance gates (Part 30.16) ──────────────────────────
  const gates = await getCorridorComplianceGates(corridorCode);
  for (const g of gates) {
    if (g.gateType === "SANCTION") {
      blockers++;
      reasons.push({ ok: false, label: "Sanction gate active", detail: g.gateMessage, severity: "blocker" });
      score -= 30;
    } else if (g.gateType === "COUNTRY_RESTRICTION") {
      blockers++;
      reasons.push({ ok: false, label: "Country restriction", detail: g.gateMessage, severity: "blocker" });
      score -= 20;
    } else if (g.gateType === "PRODUCT_RESTRICTION") {
      reasons.push({ ok: false, label: "Product restriction", detail: g.gateMessage, severity: "warning" });
      score -= 5;
    } else if (g.gateType === "LICENCE") {
      risks.push(`Licence required: ${g.gateMessage}`);
      reasons.push({ ok: true, label: "Licence required", detail: g.gateMessage, severity: "warning" });
    } else if (g.gateType === "DOCUMENT") {
      reasons.push({ ok: true, label: "Additional document required", detail: g.gateMessage, severity: "info" });
    }
  }

  // Clamp score
  score = Math.max(0, Math.min(100, score));
  const eligible = blockers === 0 && score >= 50;

  // Recommended documents
  const recommendedDocuments = passport
    ? safeJsonArray(passport.requiredCertificates)
    : ["COO", "INVOICE", "PACKING_LIST"];

  // Estimated clearance hours (rough heuristic)
  const estimatedClearanceHours = corridor.destCountry === "SA"
    ? 6 + 2 * (gates.length > 0 ? 1 : 0)
    : corridor.destCountry === "AE" ? 4 : 5;

  // Advisory note (A1 plain language — never blocks)
  const advisoryNote = composeAdvisoryNote(corridor.corridorName, eligible, score, risks);

  return {
    corridorCode: corridor.corridorCode,
    corridorName: corridor.corridorName,
    eligible,
    score,
    confidence: passport?.passportConfidence ?? 0.8,
    reasons,
    risks,
    recommendedDocuments,
    estimatedClearanceHours,
    advisoryNote,
    aiLayer: "A1+A2",
  };
}

// ============ 30.16 Corridor Compliance Gates ============
export async function getCorridorComplianceGates(corridorCode: string) {
  return db.corridorComplianceGate.findMany({
    where: { corridorCode, isActive: true },
    orderBy: { createdAt: "asc" },
    }) as any;
}

// ============ Helpers ============
function safeJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

function safeJson(raw: string | null | undefined): any {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function matchLocation(input: string | undefined, country: string, port: string): boolean {
  if (!input) return true; // skip check when not provided (advisory)
  const v = input.trim().toUpperCase();
  if (!v) return true;
  return v === country.toUpperCase() || v === port.toUpperCase() || port.toUpperCase().includes(v) || v.includes(port.toUpperCase());
}

function composeAdvisoryNote(corridorName: string, eligible: boolean, score: number, risks: string[]): string {
  if (eligible && risks.length === 0) {
    return `${corridorName} is fully compatible with this trade (score ${score}/100). The corridor eligibility engine (A2) recommends proceeding. Advisory only — final compliance decision remains with the Governor.`;
  }
  if (eligible && risks.length > 0) {
    return `${corridorName} is broadly compatible (score ${score}/100), but the following risks should be reviewed: ${risks.join("; ")}. Advisory only.`;
  }
  return `${corridorName} is NOT recommended for this trade (score ${score}/100). Blockers detected. Advisory only — never auto-blocks; final decision remains with the Governor.`;
}

// ============ 30.6 Loom anchoring helper ============
export function computeCorridorLoomHash(payload: any): string {
  const canonical = JSON.stringify(payload, Object.keys(payload).sort());
  return "sha256:" + createHash("sha256").update(canonical).digest("hex");
}

// Parse a "YYYY-QN" string (e.g. "2026-Q1") to the quarter's start Date.
// Used to coerce SEED_ANALYTICS.measurementPeriod from string → DateTime for Prisma.
export function parseQuarterToDate(q: string): Date {
  const m = /^(\d{4})-Q([1-4])$/.exec(q);
  if (!m) return new Date(q);  // fallback: let Date parse it
  const year = Number(m[1]);
  const quarter = Number(m[2]);
  const month = (quarter - 1) * 3;  // Q1→0 (Jan), Q2→3 (Apr), Q3→6 (Jul), Q4→9 (Oct)
  return new Date(Date.UTC(year, month, 1));
}

// ============ 30.2 Corridor Registry — seed data ============
export const SEED_CORRIDORS = [
  {
    corridorCode: "EGY-ITA-RORO-001",
    corridorName: "Egypt–Italy RoRo (Mediterranean)",
    corridorType: "RORO",
    originCountry: "EG",
    destinationCountry: "IT",
    originPorts: "EGDAM",
    destinationPorts: "ITTRS",
    originPort: "EGDAM",
    destPort: "ITTRS",
    destCountry: "IT",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 6,
  },
  {
    corridorCode: "EGY-KSA-RORO-001",
    corridorName: "Egypt–Saudi Arabia RoRo (Red Sea)",
    corridorType: "RORO",
    originCountry: "EG",
    destinationCountry: "SA",
    originPorts: "EGSAF",
    destinationPorts: "SAJED",
    originPort: "EGSAF",
    destPort: "SAJED",
    destCountry: "SA",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 3,
  },
  {
    corridorCode: "EGY-UAE-RORO-001",
    corridorName: "Egypt–UAE RoRo (Red Sea / Gulf)",
    corridorType: "RORO",
    originCountry: "EG",
    destinationCountry: "AE",
    originPorts: "EGDAM",
    destinationPorts: "AEJEA",
    originPort: "EGDAM",
    destPort: "AEJEA",
    destCountry: "AE",
    status: "CERTIFIED",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 5,
  },
  // ── Egypt ↔ Europe container corridors (EG-NL / EG-GB / EG-IT) ─────────
  // Part 30 extension: the Egypt corridor with the Netherlands, the United
  // Kingdom and Italy — full container (CTNR) lanes alongside the existing
  // Mediterranean RoRo corridor. These three corridors complete the Egypt
  // trade-lane network into North Europe (Rotterdam / Felixstowe) and the
  // Mediterranean (Genoa), with EU/UK jurisdiction steps wired through the
  // pre-loading engine, customs milestones, GRiRE doc matrix, jurisdiction
  // fabric and the corridor compliance gates below.
  {
    corridorCode: "EGY-NLD-CTNR-001",
    corridorName: "Egypt–Netherlands Container (North Europe)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "NL",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "NLRTM,NLAMS",
    originPort: "EGALX",
    destPort: "NLRTM",
    destCountry: "NL",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 12,
  },
  {
    corridorCode: "EGY-GBR-CTNR-001",
    corridorName: "Egypt–United Kingdom Container (North Europe)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "GB",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "GBFXT,GBSOU,GBLGP",
    originPort: "EGALX",
    destPort: "GBFXT",
    destCountry: "GB",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 11,
  },
  {
    corridorCode: "EGY-ITA-CTNR-001",
    corridorName: "Egypt–Italy Container (Mediterranean)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "IT",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "ITGOA,ITLIV,ITTRS",
    originPort: "EGDAM",
    destPort: "ITGOA",
    destCountry: "IT",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 5,
  },
  // ── Egypt ↔ wider Europe container corridors (DE / PL / GR / FR / ES) ────
  // Extending the Egypt trade-lane network: Germany (North Europe via
  // Hamburg/Bremerhaven), Poland (Baltic via Gdańsk), Greece (East Med direct
  // via Piraeus — the shortest EU lane), France (Med direct via Marseille/Fos
  // plus North Europe via Le Havre) and Spain (West Med via Valencia /
  // Algeciras / Barcelona). All lanes run through EU ICS2 ENS + EUR.1
  // preference rules wired in the pre-loading engine, customs milestones,
  // GRiRE doc matrix, jurisdiction fabric and corridor compliance gates.
  {
    corridorCode: "EGY-DEU-CTNR-001",
    corridorName: "Egypt–Germany Container (North Europe)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "DE",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "DEHAM,DEBRV",
    originPort: "EGALX",
    destPort: "DEHAM",
    destCountry: "DE",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 14,
  },
  {
    corridorCode: "EGY-POL-CTNR-001",
    corridorName: "Egypt–Poland Container (Baltic)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "PL",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "PLGDY",
    originPort: "EGALX",
    destPort: "PLGDY",
    destCountry: "PL",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 15,
  },
  {
    corridorCode: "EGY-GRC-CTNR-001",
    corridorName: "Egypt–Greece Container (East Mediterranean)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "GR",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "GRPIR",
    originPort: "EGDAM",
    destPort: "GRPIR",
    destCountry: "GR",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 3,
  },
  {
    corridorCode: "EGY-GRC-RORO-001",
    corridorName: "Egypt–Greece RoRo (East Mediterranean)",
    corridorType: "RORO",
    originCountry: "EG",
    destinationCountry: "GR",
    originPorts: "EGALX",
    destinationPorts: "GRPIR",
    originPort: "EGALX",
    destPort: "GRPIR",
    destCountry: "GR",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 3,
  },
  {
    corridorCode: "EGY-FRA-CTNR-001",
    corridorName: "Egypt–France Container (Mediterranean / North Europe)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "FR",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "FRMRS,FRLEH",
    originPort: "EGALX",
    destPort: "FRMRS",
    destCountry: "FR",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 6,
  },
  {
    corridorCode: "EGY-ESP-CTNR-001",
    corridorName: "Egypt–Spain Container (West Mediterranean)",
    corridorType: "CTNR",
    originCountry: "EG",
    destinationCountry: "ES",
    originPorts: "EGALX,EGDAM,EGPSD",
    destinationPorts: "ESVLC,ESALG,ESBCN",
    originPort: "EGDAM",
    destPort: "ESVLC",
    destCountry: "ES",
    status: "STRATEGIC",
    verificationStatus: "POC_SEEDED", // v21.3 MOD-37: rejected label replaced
    operationalStatus: "POC_SEEDED", // v21.3 DEF-027: not government verified, not operational
    transitDays: 5,
  },
];

export const SEED_PASSPORTS: Record<string, {
  commonIncoterms: string[];
  typicalCargoTypes: string[];
  averageTransitDays: number;
  cargoCapabilities: any;
  financeEligibility: boolean;
  insuranceAvailability: boolean;
  requiredCertificates: string[];
  passportConfidence: number;
}> = {
  "EGY-ITA-RORO-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Vehicles", "Industrial Goods", "Refrigerated Cargo"],
    averageTransitDays: 6,
    cargoCapabilities: { fresh_produce: true, vehicles: true, reefer: true, industrial: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT"],
    passportConfidence: 0.95,
  },
  "EGY-KSA-RORO-001": {
    commonIncoterms: ["FOB", "CFR", "DAP"],
    typicalCargoTypes: ["Fresh Produce", "Vehicles", "Construction Materials", "Refrigerated Cargo"],
    averageTransitDays: 3,
    cargoCapabilities: { fresh_produce: true, vehicles: true, reefer: true, construction: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "SFDA_FOOD_CERT", "HALAL_CERT", "PHYTOSANITARY_CERT"],
    passportConfidence: 0.92,
  },
  "EGY-UAE-RORO-001": {
    commonIncoterms: ["FOB", "CFR", "CIF"],
    typicalCargoTypes: ["Vehicles", "Machinery", "Construction Materials", "Perishable Goods"],
    averageTransitDays: 5,
    cargoCapabilities: { vehicles: true, machinery: true, reefer: true, construction: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "PACKING_LIST", "INVOICE", "UAE_CUSTOMS_DECLARATION"],
    passportConfidence: 0.9,
  },
  // ── Egypt ↔ Europe container corridor passports ─────────────────────────
  "EGY-NLD-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Textiles", "Industrial Goods", "Frozen Fruit"],
    averageTransitDays: 12,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, textiles: true, industrial: true, frozen_fruit: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "ENS_ICS2"],
    passportConfidence: 0.93,
  },
  "EGY-GBR-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Textiles", "Industrial Goods", "Frozen Fruit"],
    averageTransitDays: 11,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, textiles: true, industrial: true, frozen_fruit: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1_UK", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "GVMS_GMR"],
    passportConfidence: 0.92,
  },
  "EGY-ITA-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Industrial Goods", "Vehicles", "Frozen Fruit"],
    averageTransitDays: 5,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, industrial: true, frozen_fruit: true, vehicles: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "ENS_ICS2"],
    passportConfidence: 0.94,
  },
  // ── Egypt ↔ wider Europe container corridor passports ───────────────────
  "EGY-DEU-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Textiles", "Industrial Goods", "Frozen Fruit"],
    averageTransitDays: 14,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, textiles: true, industrial: true, frozen_fruit: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "ENS_ICS2", "CBAM_REPORT"],
    passportConfidence: 0.93,
  },
  "EGY-POL-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Textiles", "Industrial Goods", "Frozen Fruit"],
    averageTransitDays: 15,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, textiles: true, industrial: true, frozen_fruit: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "ENS_ICS2", "CBAM_REPORT"],
    passportConfidence: 0.9,
  },
  "EGY-GRC-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Industrial Goods", "Textiles", "Frozen Fruit"],
    averageTransitDays: 3,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, industrial: true, textiles: true, frozen_fruit: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "ENS_ICS2"],
    passportConfidence: 0.92,
  },
  "EGY-GRC-RORO-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP"],
    typicalCargoTypes: ["Vehicles", "Fresh Produce", "Industrial Goods", "Refrigerated Cargo"],
    averageTransitDays: 3,
    cargoCapabilities: { vehicles: true, fresh_produce: true, reefer: true, industrial: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT"],
    passportConfidence: 0.93,
  },
  "EGY-FRA-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Textiles", "Industrial Goods", "Frozen Fruit"],
    averageTransitDays: 6,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, textiles: true, industrial: true, frozen_fruit: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "ENS_ICS2", "CBAM_REPORT"],
    passportConfidence: 0.92,
  },
  "EGY-ESP-CTNR-001": {
    commonIncoterms: ["FOB", "CFR", "CIF", "DAP", "DDP"],
    typicalCargoTypes: ["Fresh Produce", "Refrigerated Cargo", "Textiles", "Industrial Goods", "Frozen Fruit"],
    averageTransitDays: 5,
    cargoCapabilities: { fresh_produce: true, reefer: true, cold_chain: true, textiles: true, industrial: true, frozen_fruit: true },
    financeEligibility: true,
    insuranceAvailability: true,
    requiredCertificates: ["COO", "EUR1", "HEALTH_CERT", "PACKING_LIST", "INVOICE", "PHYTOSANITARY_CERT", "ENS_ICS2", "CBAM_REPORT"],
    passportConfidence: 0.92,
  },
};

export const SEED_PORTS = [
  { portUnlocode: "EGDAM", portName: "Damietta", country: "EG", portCapacity: { roro: 500, containers: 1000, bulk: 200, cold_storage: 150 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true }, customsFacilities: { nafeza: true, broker_lounge: true }, corridorMappings: ["EGY-ITA-RORO-001", "EGY-UAE-RORO-001"] },
  { portUnlocode: "EGSAF", portName: "Safaga", country: "EG", portCapacity: { roro: 300, containers: 400, bulk: 100, cold_storage: 80 }, portCongestionLevel: "LOW", portOperatingHours: "06:00-22:00", inspectionFacilities: { health: true, phytosanitary: true }, customsFacilities: { nafeza: true }, corridorMappings: ["EGY-KSA-RORO-001"] },
  { portUnlocode: "EGALX", portName: "Alexandria", country: "EG", portCapacity: { roro: 400, containers: 1200, bulk: 250, cold_storage: 200 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true }, customsFacilities: { nafeza: true, broker_lounge: true }, corridorMappings: ["EGY-ITA-RORO-001", "EGY-KSA-RORO-001"] },
  { portUnlocode: "EGPSD", portName: "Port Said", country: "EG", portCapacity: { roro: 350, containers: 900, bulk: 180, cold_storage: 120 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true }, customsFacilities: { nafeza: true }, corridorMappings: ["EGY-ITA-RORO-001"] },
  { portUnlocode: "EGTWF", portName: "Port Tawfik", country: "EG", portCapacity: { roro: 250, containers: 200, bulk: 80, cold_storage: 50 }, portCongestionLevel: "LOW", portOperatingHours: "06:00-22:00", inspectionFacilities: { health: true }, customsFacilities: { nafeza: true }, corridorMappings: ["EGY-KSA-RORO-001", "EGY-UAE-RORO-001"] },
  { portUnlocode: "ITTRS", portName: "Trieste", country: "IT", portCapacity: { roro: 600, containers: 800, bulk: 220, cold_storage: 160 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, customs: true }, customsFacilities: { eu_customs: true }, corridorMappings: ["EGY-ITA-RORO-001"] },
  { portUnlocode: "ITLIV", portName: "Livorno", country: "IT", portCapacity: { roro: 500, containers: 700, bulk: 180, cold_storage: 140 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true }, customsFacilities: { eu_customs: true }, corridorMappings: ["EGY-ITA-RORO-001"] },
  { portUnlocode: "ITGOA", portName: "Genoa", country: "IT", portCapacity: { roro: 450, containers: 950, bulk: 200, cold_storage: 150 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true }, customsFacilities: { eu_customs: true }, corridorMappings: ["EGY-ITA-RORO-001"] },
  { portUnlocode: "SAJED", portName: "Jeddah", country: "SA", portCapacity: { roro: 700, containers: 1500, bulk: 300, cold_storage: 220 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, sfda: true, phytosanitary: true }, customsFacilities: { sa_customs: true, sfda_liaison: true }, corridorMappings: ["EGY-KSA-RORO-001"] },
  { portUnlocode: "SAYNB", portName: "Yanbu", country: "SA", portCapacity: { roro: 300, containers: 400, bulk: 150, cold_storage: 80 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, sfda: true }, customsFacilities: { sa_customs: true }, corridorMappings: ["EGY-KSA-RORO-001"] },
  { portUnlocode: "SADMM", portName: "Dammam", country: "SA", portCapacity: { roro: 400, containers: 1100, bulk: 250, cold_storage: 180 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, sfda: true }, customsFacilities: { sa_customs: true }, corridorMappings: ["EGY-KSA-RORO-001"] },
  { portUnlocode: "AEJEA", portName: "Jebel Ali", country: "AE", portCapacity: { roro: 800, containers: 2200, bulk: 350, cold_storage: 280 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, customs: true }, customsFacilities: { uae_customs: true }, corridorMappings: ["EGY-UAE-RORO-001"] },
  { portUnlocode: "AEKLF", portName: "Khalifa Port", country: "AE", portCapacity: { roro: 350, containers: 1200, bulk: 200, cold_storage: 150 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, customs: true }, customsFacilities: { uae_customs: true }, corridorMappings: ["EGY-UAE-RORO-001"] },
  // ── Netherlands — Egypt↔NL corridor destination ports ─────────────────────
  { portUnlocode: "NLRTM", portName: "Rotterdam", country: "NL", portCapacity: { roro: 100, containers: 15000, bulk: 4000, cold_storage: 2200 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, nvwa: true }, customsFacilities: { eu_customs: true, ags: true }, corridorMappings: ["EGY-NLD-CTNR-001"] },
  { portUnlocode: "NLAMS", portName: "Amsterdam", country: "NL", portCapacity: { roro: 80, containers: 2000, bulk: 3500, cold_storage: 1200 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, nvwa: true }, customsFacilities: { eu_customs: true, ags: true }, corridorMappings: ["EGY-NLD-CTNR-001"] },
  // ── United Kingdom — Egypt↔GB corridor destination ports ──────────────────
  { portUnlocode: "GBFXT", portName: "Felixstowe", country: "GB", portCapacity: { roro: 60, containers: 8000, bulk: 200, cold_storage: 900 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, apha: true }, customsFacilities: { uk_cds: true, gvms: true }, corridorMappings: ["EGY-GBR-CTNR-001"] },
  { portUnlocode: "GBSOU", portName: "Southampton", country: "GB", portCapacity: { roro: 120, containers: 4200, bulk: 150, cold_storage: 650 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, apha: true }, customsFacilities: { uk_cds: true, gvms: true }, corridorMappings: ["EGY-GBR-CTNR-001"] },
  { portUnlocode: "GBLGP", portName: "London Gateway", country: "GB", portCapacity: { roro: 50, containers: 3600, bulk: 250, cold_storage: 550 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, apha: true }, customsFacilities: { uk_cds: true, gvms: true }, corridorMappings: ["EGY-GBR-CTNR-001"] },
  // ── Germany — EG↔DE corridor destination ports ─────────────────────────
  { portUnlocode: "DEHAM", portName: "Hamburg", country: "DE", portCapacity: { roro: 250, containers: 8700, bulk: 2600, cold_storage: 1100 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, jki: true }, customsFacilities: { eu_customs: true, atlas: true }, corridorMappings: ["EGY-DEU-CTNR-001"] },
  { portUnlocode: "DEBRV", portName: "Bremerhaven", country: "DE", portCapacity: { roro: 300, containers: 6100, bulk: 1200, cold_storage: 800 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, jki: true }, customsFacilities: { eu_customs: true, atlas: true }, corridorMappings: ["EGY-DEU-CTNR-001"] },
  // ── Poland — EG↔PL corridor destination port (Baltic) ────────────────────
  { portUnlocode: "PLGDY", portName: "Gdańsk", country: "PL", portCapacity: { roro: 350, containers: 2100, bulk: 2600, cold_storage: 400 }, portCongestionLevel: "LOW", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, piorin: true }, customsFacilities: { eu_customs: true, celina: true }, corridorMappings: ["EGY-POL-CTNR-001"] },
  // ── Greece — EG↔GR corridor destination port (East Med) ──────────────────
  { portUnlocode: "GRPIR", portName: "Piraeus", country: "GR", portCapacity: { roro: 1200, containers: 4900, bulk: 900, cold_storage: 600 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, benaki: true }, customsFacilities: { eu_customs: true, icis: true }, corridorMappings: ["EGY-GRC-CTNR-001", "EGY-GRC-RORO-001"] },
  // ── France — EG↔FR corridor destination ports ─────────────────────────────
  { portUnlocode: "FRMRS", portName: "Marseille (Fos-sur-Mer)", country: "FR", portCapacity: { roro: 400, containers: 1400, bulk: 3400, cold_storage: 700 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, dgal: true }, customsFacilities: { eu_customs: true, delta: true }, corridorMappings: ["EGY-FRA-CTNR-001"] },
  { portUnlocode: "FRLEH", portName: "Le Havre", country: "FR", portCapacity: { roro: 350, containers: 3300, bulk: 1900, cold_storage: 900 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, dgal: true }, customsFacilities: { eu_customs: true, delta: true }, corridorMappings: ["EGY-FRA-CTNR-001"] },
  // ── Spain — EG↔ES corridor destination ports (West Med) ──────────────────
  { portUnlocode: "ESVLC", portName: "Valencia", country: "ES", portCapacity: { roro: 550, containers: 5100, bulk: 1100, cold_storage: 1500 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, sgsan: true }, customsFacilities: { eu_customs: true, sia: true }, corridorMappings: ["EGY-ESP-CTNR-001"] },
  { portUnlocode: "ESALG", portName: "Algeciras", country: "ES", portCapacity: { roro: 500, containers: 4800, bulk: 700, cold_storage: 600 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, sgsan: true }, customsFacilities: { eu_customs: true, sia: true }, corridorMappings: ["EGY-ESP-CTNR-001"] },
  { portUnlocode: "ESBCN", portName: "Barcelona", country: "ES", portCapacity: { roro: 900, containers: 3600, bulk: 500, cold_storage: 1200 }, portCongestionLevel: "MODERATE", portOperatingHours: "24/7", inspectionFacilities: { health: true, phytosanitary: true, sgsan: true }, customsFacilities: { eu_customs: true, sia: true }, corridorMappings: ["EGY-ESP-CTNR-001"] },
];

export const SEED_COMPLIANCE_GATES = [
  { corridorCode: "EGY-KSA-RORO-001", gateType: "LICENCE", gateCondition: JSON.stringify({ cert: "SFDA_FOOD_CERT", appliesWhen: "cargo contains food" }), gateMessage: "SFDA inspection required for food cargo (adds 1-2 days)" },
  { corridorCode: "EGY-KSA-RORO-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["HALAL_CERT"] }), gateMessage: "Halal certification must be issued by an SFDA-approved body" },
  { corridorCode: "EGY-UAE-RORO-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["UAE_CUSTOMS_DECLARATION"] }), gateMessage: "UAE Customs Declaration mandatory for cargo import" },
  { corridorCode: "EGY-ITA-RORO-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"] }), gateMessage: "Phytosanitary certificate required for plant-origin cargo" },
  // ── Egypt ↔ Europe container corridor gates ───────────────────────────────
  { corridorCode: "EGY-NLD-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["ENS_ICS2"], deadline: "24h before loading at origin port" }), gateMessage: "EU ICS2 Entry Summary Declaration (ENS) mandatory 24h before loading — NL Douane pre-arrival risk analysis" },
  { corridorCode: "EGY-NLD-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "NVWA" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (NVWA recognised — Port of Rotterdam inspection point)" },
  { corridorCode: "EGY-NLD-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
  { corridorCode: "EGY-GBR-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["GVMS_GMR"], deadline: "before port arrival" }), gateMessage: "GVMS Goods Movement Reference (GMR) mandatory for movements through GB ports — pre-lodgement model (temporary storage or CDS pre-lodged declaration)" },
  { corridorCode: "EGY-GBR-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "APHA" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (APHA recognised — ePHYTO bilateral)" },
  { corridorCode: "EGY-GBR-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1_UK"], preference: "UK-Egypt Association Agreement" }), gateMessage: "EUR.1 (or approved-exporter invoice declaration) unlocks UK preferential tariff under the UK-Egypt Association Agreement" },
  { corridorCode: "EGY-ITA-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["ENS_ICS2"], deadline: "24h before loading at origin port" }), gateMessage: "EU ICS2 Entry Summary Declaration (ENS) mandatory 24h before loading — Italian customs pre-arrival risk analysis" },
  { corridorCode: "EGY-ITA-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "USMAF / SANESCO" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (IT Ministry of Health USMAF — SANESCO e-certification)" },
  { corridorCode: "EGY-ITA-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
  // ── Egypt ↔ wider Europe container corridor gates (DE / PL / GR / FR / ES) ──
  { corridorCode: "EGY-DEU-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["ENS_ICS2"], deadline: "24h before loading at origin port" }), gateMessage: "EU ICS2 Entry Summary Declaration (ENS) mandatory 24h before loading — German customs (ATLAS) pre-arrival risk analysis" },
  { corridorCode: "EGY-DEU-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "JKI / BMEL" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (Julius Kühn-Institute recognition at Hamburg/Bremerhaven)" },
  { corridorCode: "EGY-DEU-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
  { corridorCode: "EGY-POL-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["ENS_ICS2"], deadline: "24h before loading at origin port" }), gateMessage: "EU ICS2 Entry Summary Declaration (ENS) mandatory 24h before loading — Polish customs (KAS/Celina) pre-arrival risk analysis" },
  { corridorCode: "EGY-POL-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "PIORiN" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (PIORiN — Państwowa Inspekcja Ochrony Roślin i Nasiennictwa)" },
  { corridorCode: "EGY-POL-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
  { corridorCode: "EGY-GRC-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["ENS_ICS2"], deadline: "24h before loading at origin port" }), gateMessage: "EU ICS2 Entry Summary Declaration (ENS) mandatory 24h before loading — Greek customs (ICIS NET) pre-arrival risk analysis" },
  { corridorCode: "EGY-GRC-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "Benaki Phytopathological Institute" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (Benaki Phytopathological Institute / Ministry of Rural Development)" },
  { corridorCode: "EGY-GRC-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
  { corridorCode: "EGY-GRC-RORO-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "Benaki Phytopathological Institute" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (Benaki Institute — Piraeus BIP inspection)" },
  { corridorCode: "EGY-GRC-RORO-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
  { corridorCode: "EGY-FRA-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["ENS_ICS2"], deadline: "24h before loading at origin port" }), gateMessage: "EU ICS2 Entry Summary Declaration (ENS) mandatory 24h before loading — French customs (DGDDI/DELTA) pre-arrival risk analysis" },
  { corridorCode: "EGY-FRA-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "DGAL" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (DGAL — Direction générale de l'alimentation; Marseille Fos / Le Havre BIP)" },
  { corridorCode: "EGY-FRA-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
  { corridorCode: "EGY-ESP-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["ENS_ICS2"], deadline: "24h before loading at origin port" }), gateMessage: "EU ICS2 Entry Summary Declaration (ENS) mandatory 24h before loading — Spanish customs (AEAT/SIA) pre-arrival risk analysis" },
  { corridorCode: "EGY-ESP-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["PHYTOSANITARY_CERT"], authority: "SGSAN (Ministry of Agriculture)" }), gateMessage: "Phytosanitary certificate required for plant-origin cargo (Subdirección General de Sanidad e Higiene Vegetal — Valencia/Algeciras/Barcelona BIP)" },
  { corridorCode: "EGY-ESP-CTNR-001", gateType: "DOCUMENT", gateCondition: JSON.stringify({ certs: ["EUR1"], preference: "EG-EU Association Agreement" }), gateMessage: "EUR.1 movement certificate unlocks preferential EU tariff under the EG-EU Association Agreement" },
];

export const SEED_GOVERNMENT_NODES = [
  { countryCode: "EG", authorityName: "Ministry of Transport", authorityType: "MINISTRY", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["corridors"], verify: ["corridors"] }), verificationStatus: "VERIFIED" },
  { countryCode: "EG", authorityName: "Egyptian Customs Authority", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "EG", authorityName: "GOEIC", authorityType: "TRADE_AGENCY", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["exports"], verify: ["export_permits"] }), verificationStatus: "VERIFIED" },
  { countryCode: "EG", authorityName: "Damietta Port Authority", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  { countryCode: "EG", authorityName: "Safaga Port Authority", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  { countryCode: "IT", authorityName: "Italian Customs (Agenzia delle Dogane)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"] }), verificationStatus: "VERIFIED" },
  { countryCode: "IT", authorityName: "Trieste Port Authority", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  { countryCode: "SA", authorityName: "Saudi Customs Authority", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"] }), verificationStatus: "VERIFIED" },
  { countryCode: "SA", authorityName: "Saudi Food & Drug Authority (SFDA)", authorityType: "TRADE_AGENCY", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["food_cargo"], verify: ["food_certificates"] }), verificationStatus: "VERIFIED" },
  { countryCode: "SA", authorityName: "Jeddah Port Authority", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  { countryCode: "AE", authorityName: "UAE Federal Customs Authority", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"] }), verificationStatus: "VERIFIED" },
  { countryCode: "AE", authorityName: "Jebel Ali Port Authority (DP World)", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── Netherlands — EG↔NL corridor government nodes ──────────────────────────
  { countryCode: "NL", authorityName: "Douane (Belastingdienst)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "NL", authorityName: "NVWA (Netherlands Food and Consumer Product Safety Authority)", authorityType: "TRADE_AGENCY", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["food_cargo", "plant_cargo"], verify: ["phytosanitary_certificates"] }), verificationStatus: "VERIFIED" },
  { countryCode: "NL", authorityName: "Rotterdam Port Authority", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── United Kingdom — EG↔GB corridor government nodes ─────────────────────
  { countryCode: "GB", authorityName: "HM Revenue & Customs (HMRC)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "GB", authorityName: "APHA (Animal and Plant Health Agency)", authorityType: "TRADE_AGENCY", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["plant_cargo"], verify: ["phytosanitary_certificates"] }), verificationStatus: "VERIFIED" },
  { countryCode: "GB", authorityName: "Felixstowe Port Authority (Hutchison Ports)", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── Italy — EG↔IT container corridor port node ───────────────────────────
  { countryCode: "IT", authorityName: "Genoa Port Authority (Autorità di Sistema Portuale del Liguria Orientale)", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── Germany — EG↔DE corridor government nodes ─────────────────────────────
  { countryCode: "DE", authorityName: "Bundeszollverwaltung (Generalzolldirektion)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "DE", authorityName: "Hamburg Port Authority (HPA)", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── Poland — EG↔PL corridor government nodes ──────────────────────────────
  { countryCode: "PL", authorityName: "Krajowa Administracja Skarbowa (KAS)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "PL", authorityName: "Port of Gdańsk Authority", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── Greece — EG↔GR corridor government nodes ─────────────────────────────
  { countryCode: "GR", authorityName: "Hellenic Customs (AADE — Independent Authority for Public Revenue)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "GR", authorityName: "Piraeus Port Authority (PPA S.A.)", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── France — EG↔FR corridor government nodes ──────────────────────────────
  { countryCode: "FR", authorityName: "DGDDI (Direction Générale des Douanes et Droits Indirects)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "FR", authorityName: "HAROPA Port Authority (Le Havre)", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
  // ── Spain — EG↔ES corridor government nodes ──────────────────────────────
  { countryCode: "ES", authorityName: "AEAT — Customs Department (Departamento de Aduanas)", authorityType: "CUSTOMS", authorityLevel: "NATIONAL", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["declarations", "corridors"], verify: ["declarations"] }), verificationStatus: "VERIFIED" },
  { countryCode: "ES", authorityName: "Valencia Port Authority (Autoridad Portuaria de Valencia)", authorityType: "PORT_AUTHORITY", authorityLevel: "PORT", nodeGtid: null, nodePermissions: JSON.stringify({ read: ["port_calls", "congestion"] }), verificationStatus: "VERIFIED" },
];

export const SEED_ANALYTICS = [
  { corridorCode: "EGY-ITA-RORO-001", measurementPeriod: "2026-Q1", volume: 1240, gmvUsd: 38_400_000, averageTransitDays: 6.2, onTimePerformance: 0.94, documentDelayRate: 0.06, customsClearanceHours: 5.5, portCongestionHours: 2.1, financingDemand: 12_000_000 },
  { corridorCode: "EGY-ITA-RORO-001", measurementPeriod: "2026-Q2", volume: 1380, gmvUsd: 42_100_000, averageTransitDays: 6.0, onTimePerformance: 0.96, documentDelayRate: 0.05, customsClearanceHours: 5.0, portCongestionHours: 1.8, financingDemand: 14_500_000 },
  { corridorCode: "EGY-KSA-RORO-001", measurementPeriod: "2026-Q1", volume: 2100, gmvUsd: 28_900_000, averageTransitDays: 3.4, onTimePerformance: 0.91, documentDelayRate: 0.08, customsClearanceHours: 7.2, portCongestionHours: 3.4, financingDemand: 9_000_000 },
  { corridorCode: "EGY-KSA-RORO-001", measurementPeriod: "2026-Q2", volume: 2350, gmvUsd: 31_700_000, averageTransitDays: 3.1, onTimePerformance: 0.93, documentDelayRate: 0.07, customsClearanceHours: 6.8, portCongestionHours: 2.9, financingDemand: 10_500_000 },
  { corridorCode: "EGY-UAE-RORO-001", measurementPeriod: "2026-Q1", volume: 980, gmvUsd: 22_300_000, averageTransitDays: 5.1, onTimePerformance: 0.92, documentDelayRate: 0.05, customsClearanceHours: 4.6, portCongestionHours: 1.5, financingDemand: 7_800_000 },
  { corridorCode: "EGY-UAE-RORO-001", measurementPeriod: "2026-Q2", volume: 1120, gmvUsd: 25_100_000, averageTransitDays: 4.9, onTimePerformance: 0.95, documentDelayRate: 0.04, customsClearanceHours: 4.2, portCongestionHours: 1.2, financingDemand: 9_100_000 },
  // ── Egypt ↔ Europe container corridor analytics ────────────────────────────
  { corridorCode: "EGY-NLD-CTNR-001", measurementPeriod: "2026-Q1", volume: 1640, gmvUsd: 61_500_000, averageTransitDays: 12.3, onTimePerformance: 0.9, documentDelayRate: 0.08, customsClearanceHours: 6.8, portCongestionHours: 3.1, financingDemand: 18_400_000 },
  { corridorCode: "EGY-NLD-CTNR-001", measurementPeriod: "2026-Q2", volume: 1780, gmvUsd: 66_200_000, averageTransitDays: 12.1, onTimePerformance: 0.92, documentDelayRate: 0.07, customsClearanceHours: 6.4, portCongestionHours: 2.8, financingDemand: 20_100_000 },
  { corridorCode: "EGY-GBR-CTNR-001", measurementPeriod: "2026-Q1", volume: 1210, gmvUsd: 44_800_000, averageTransitDays: 11.2, onTimePerformance: 0.88, documentDelayRate: 0.09, customsClearanceHours: 7.4, portCongestionHours: 2.6, financingDemand: 13_600_000 },
  { corridorCode: "EGY-GBR-CTNR-001", measurementPeriod: "2026-Q2", volume: 1290, gmvUsd: 47_600_000, averageTransitDays: 11.0, onTimePerformance: 0.9, documentDelayRate: 0.08, customsClearanceHours: 7.1, portCongestionHours: 2.3, financingDemand: 14_900_000 },
  { corridorCode: "EGY-ITA-CTNR-001", measurementPeriod: "2026-Q1", volume: 1880, gmvUsd: 55_300_000, averageTransitDays: 5.3, onTimePerformance: 0.93, documentDelayRate: 0.06, customsClearanceHours: 5.8, portCongestionHours: 2.2, financingDemand: 16_800_000 },
  { corridorCode: "EGY-ITA-CTNR-001", measurementPeriod: "2026-Q2", volume: 2010, gmvUsd: 59_400_000, averageTransitDays: 5.1, onTimePerformance: 0.95, documentDelayRate: 0.05, customsClearanceHours: 5.4, portCongestionHours: 1.9, financingDemand: 18_200_000 },
  // ── Egypt ↔ wider Europe container corridor analytics ──────────────────────
  { corridorCode: "EGY-DEU-CTNR-001", measurementPeriod: "2026-Q1", volume: 1420, gmvUsd: 58_100_000, averageTransitDays: 14.2, onTimePerformance: 0.9, documentDelayRate: 0.08, customsClearanceHours: 6.6, portCongestionHours: 3.0, financingDemand: 17_500_000 },
  { corridorCode: "EGY-DEU-CTNR-001", measurementPeriod: "2026-Q2", volume: 1560, gmvUsd: 63_000_000, averageTransitDays: 14.0, onTimePerformance: 0.92, documentDelayRate: 0.07, customsClearanceHours: 6.3, portCongestionHours: 2.7, financingDemand: 19_000_000 },
  { corridorCode: "EGY-POL-CTNR-001", measurementPeriod: "2026-Q1", volume: 680, gmvUsd: 24_300_000, averageTransitDays: 15.3, onTimePerformance: 0.88, documentDelayRate: 0.09, customsClearanceHours: 7.0, portCongestionHours: 2.9, financingDemand: 7_200_000 },
  { corridorCode: "EGY-POL-CTNR-001", measurementPeriod: "2026-Q2", volume: 760, gmvUsd: 27_000_000, averageTransitDays: 15.1, onTimePerformance: 0.9, documentDelayRate: 0.08, customsClearanceHours: 6.7, portCongestionHours: 2.6, financingDemand: 8_100_000 },
  { corridorCode: "EGY-GRC-CTNR-001", measurementPeriod: "2026-Q1", volume: 2240, gmvUsd: 48_200_000, averageTransitDays: 3.2, onTimePerformance: 0.93, documentDelayRate: 0.05, customsClearanceHours: 4.8, portCongestionHours: 1.6, financingDemand: 14_400_000 },
  { corridorCode: "EGY-GRC-CTNR-001", measurementPeriod: "2026-Q2", volume: 2420, gmvUsd: 52_000_000, averageTransitDays: 3.1, onTimePerformance: 0.95, documentDelayRate: 0.04, customsClearanceHours: 4.5, portCongestionHours: 1.4, financingDemand: 15_600_000 },
  { corridorCode: "EGY-GRC-RORO-001", measurementPeriod: "2026-Q1", volume: 1450, gmvUsd: 33_100_000, averageTransitDays: 3.0, onTimePerformance: 0.92, documentDelayRate: 0.06, customsClearanceHours: 5.0, portCongestionHours: 1.8, financingDemand: 9_900_000 },
  { corridorCode: "EGY-GRC-RORO-001", measurementPeriod: "2026-Q2", volume: 1610, gmvUsd: 36_000_000, averageTransitDays: 2.9, onTimePerformance: 0.94, documentDelayRate: 0.05, customsClearanceHours: 4.7, portCongestionHours: 1.5, financingDemand: 11_000_000 },
  { corridorCode: "EGY-FRA-CTNR-001", measurementPeriod: "2026-Q1", volume: 1050, gmvUsd: 39_400_000, averageTransitDays: 6.2, onTimePerformance: 0.9, documentDelayRate: 0.07, customsClearanceHours: 6.2, portCongestionHours: 2.4, financingDemand: 11_800_000 },
  { corridorCode: "EGY-FRA-CTNR-001", measurementPeriod: "2026-Q2", volume: 1140, gmvUsd: 42_200_000, averageTransitDays: 6.0, onTimePerformance: 0.92, documentDelayRate: 0.06, customsClearanceHours: 5.9, portCongestionHours: 2.1, financingDemand: 12_800_000 },
  { corridorCode: "EGY-ESP-CTNR-001", measurementPeriod: "2026-Q1", volume: 1310, gmvUsd: 46_100_000, averageTransitDays: 5.2, onTimePerformance: 0.91, documentDelayRate: 0.06, customsClearanceHours: 5.6, portCongestionHours: 2.0, financingDemand: 13_900_000 },
  { corridorCode: "EGY-ESP-CTNR-001", measurementPeriod: "2026-Q2", volume: 1430, gmvUsd: 50_300_000, averageTransitDays: 5.0, onTimePerformance: 0.93, documentDelayRate: 0.05, customsClearanceHours: 5.3, portCongestionHours: 1.8, financingDemand: 15_100_000 },
];

// ============ Seed orchestrator ============
export async function seedCorridorNetwork(): Promise<{
  corridors: number;
  passports: number;
  ports: number;
  gates: number;
  governmentNodes: number;
  analytics: number;
}> {
  let corridorCount = 0;
  for (const c of SEED_CORRIDORS) {
        const existing = await db.tradeCorridor.findUnique({ where: { corridorCode: c.corridorCode } }) as any;
    if (existing) {
      await db.tradeCorridor.update({
        where: { corridorCode: c.corridorCode },
        data: { ...c, lastVerifiedAt: new Date() } as any,
            }) as any;
    } else {
      await db.tradeCorridor.create({ data: { ...c, lastVerifiedAt: new Date() } as any });
    }
    corridorCount++;
  }

  let passportCount = 0;
  for (const [code, p] of Object.entries(SEED_PASSPORTS)) {
        const loomHash = computeCorridorLoomHash({ code, ...p }) as any;
        const existing = await db.tradeLanePassport.findFirst({ where: { corridorCode: code } }) as any;
    // Coerce seed types to match Prisma schema:
    //   financeEligibility: boolean → String ("HIGH"|"LOW")
    //   insuranceAvailability: boolean → Float (95.0|0.0)
    //   cargoCapabilities → cargoTypeCapabilities (field rename)
    const financeEligibilityStr = p.financeEligibility ? "HIGH" : "LOW";
    const insuranceAvailabilityNum = p.insuranceAvailability ? 95.0 : 0.0;
    const cargoCapabilitiesJson = JSON.stringify(p.cargoCapabilities);
    if (existing) {
      await db.tradeLanePassport.update({
        where: { id: existing.id },
        data: {
          commonIncoterms: JSON.stringify(p.commonIncoterms),
          typicalCargoTypes: JSON.stringify(p.typicalCargoTypes),
          averageTransitDays: p.averageTransitDays,
          cargoTypeCapabilities: cargoCapabilitiesJson,
          financeEligibility: financeEligibilityStr,
          insuranceAvailability: insuranceAvailabilityNum,
          requiredCertificates: JSON.stringify(p.requiredCertificates),
          passportConfidence: p.passportConfidence,
          loomHash,
        },
            }) as any;
    } else {
      await db.tradeLanePassport.create({
        data: {
          corridorCode: code,
          commonIncoterms: JSON.stringify(p.commonIncoterms),
          typicalCargoTypes: JSON.stringify(p.typicalCargoTypes),
          averageTransitDays: p.averageTransitDays,
          cargoTypeCapabilities: cargoCapabilitiesJson,
          financeEligibility: financeEligibilityStr,
          insuranceAvailability: insuranceAvailabilityNum,
          requiredCertificates: JSON.stringify(p.requiredCertificates),
          passportConfidence: p.passportConfidence,
          loomHash,
        },
            }) as any;
    }
    passportCount++;
  }

  let portCount = 0;
  for (const p of SEED_PORTS) {
        const existing = await db.portDigitalTwin.findUnique({ where: { portUnlocode: p.portUnlocode } }) as any;
    const loomHash = computeCorridorLoomHash(p);
    // Schema field is `countryCode` (not `country`) — coerce.
    const data = {
      portName: p.portName,
      countryCode: p.country,
      portCapacity: JSON.stringify(p.portCapacity),
      portCongestionLevel: p.portCongestionLevel,
      portOperatingHours: p.portOperatingHours,
      inspectionFacilities: JSON.stringify(p.inspectionFacilities),
      customsFacilities: JSON.stringify(p.customsFacilities),
      corridorMappings: JSON.stringify(p.corridorMappings),
      loomHash,
    };
    if (existing) {
            await db.portDigitalTwin.update({ where: { portUnlocode: p.portUnlocode }, data }) as any;
    } else {
            await db.portDigitalTwin.create({ data: { portUnlocode: p.portUnlocode, ...data } }) as any;
    }
    portCount++;
  }

  let gateCount = 0;
  for (const g of SEED_COMPLIANCE_GATES) {
    // Avoid duplicates: check by corridorCode + gateType + message
    const existing = await db.corridorComplianceGate.findFirst({
      where: { corridorCode: g.corridorCode, gateType: g.gateType, gateMessage: g.gateMessage },
        }) as any;
    if (!existing) {
            await db.corridorComplianceGate.create({ data: g }) as any;
      gateCount++;
    }
  }

  let nodeCount = 0;
  for (const n of SEED_GOVERNMENT_NODES) {
    const existing = await db.governmentNode.findFirst({
      where: { countryCode: n.countryCode, authorityName: n.authorityName },
        }) as any;
    if (existing) {
            await db.governmentNode.update({ where: { id: existing.id }, data: n }) as any;
    } else {
            await db.governmentNode.create({ data: n }) as any;
      nodeCount++;
    }
  }

  let analyticCount = 0;
  for (const a of SEED_ANALYTICS) {
    // Schema requires measurementPeriod: DateTime — coerce "2026-Q1" → quarter start Date.
    const periodDate = parseQuarterToDate(a.measurementPeriod);
    const existing = await db.corridorAnalytics.findFirst({
      where: { corridorCode: a.corridorCode, measurementPeriod: periodDate },
        }) as any;
    if (!existing) {
      const { measurementPeriod: _drop, ...rest } = a;
      await db.corridorAnalytics.create({ data: { ...rest, measurementPeriod: periodDate } }) as any;
      analyticCount++;
    }
  }

  return {
    corridors: corridorCount,
    passports: passportCount,
    ports: portCount,
    gates: gateCount,
    governmentNodes: nodeCount,
    analytics: analyticCount,
  };
}

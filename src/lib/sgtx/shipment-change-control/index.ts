/**
 * SGTX — §11 SHIPMENT_CHANGE_CONTROL_ENGINE
 * ===========================================================================
 * Master Logistics Architecture Corrective Baseline §11 ("Quotation, contract
 * and commercial change engine"): destination, origin, Incoterm, cargo
 * quantity, weight, container count, temperature, equipment, mode, provider,
 * consignee, route or delivery date changes trigger authority, pricing,
 * credit, insurance, customs, permits, ETA and provider-acceptance
 * reassessment.
 *
 * This engine is the SHIPMENT-change control path (seller/change-impact.ts is
 * the buyer-price impact path and is intentionally NOT touched — different
 * concern, different owner).
 *
 * Scope implemented here (§11 register 11.4 — the trigger matrix):
 *   Trigger types (9):  ORIGIN | WEIGHT | TEMPERATURE | EQUIPMENT | MODE |
 *                       PROVIDER | CONSIGNEE | ROUTE | DELIVERY_DATE
 *   Reassessment domains (8): AUTHORITY (contract/governor re-authorization),
 *                       PRICING (quote/fees), CREDIT (provider credit +
 *                       reservation), INSURANCE (policy coverage), CUSTOMS
 *                       (declaration impact), PERMITS (licenses/permits
 *                       validity), ETA (schedule), PROVIDER_ACCEPTANCE
 *                       (provider must re-accept the changed instruction).
 *
 * Deterministic severity (§11 "A material change creates a new version and
 * requires relevant acceptance and authorization"):
 *   - ORIGIN / MODE / PROVIDER / CONSIGNEE          → always MATERIAL + requote
 *   - WEIGHT with deltaPct >= 10                   → MATERIAL + requote
 *   - other triggers with deltaPct >= 15            → MATERIAL + requote
 *   - else MINOR (approval still required whenever any REQUIRED domain
 *     exists in the chain — every trigger has at least one).
 *
 * Persistence: ShipmentChangeControl row (prisma) — changeRef
 * `SCC-YYYYMMDD-NNNNN`, reassessmentChain JSON, chainStatus
 * PENDING | IN_PROGRESS | COMPLETE, outcome PENDING |
 * APPROVED_EXECUTABLE | WITHDRAWN (schema also reserves REQUOTE_REQUIRED /
 * REJECTION_REQUIRED for callers that want to short-circuit on severity).
 *
 * Conventions mirrored from siblings (logistics-sla, gate-events,
 * exception-engine): all DB calls are try/catch-wrapped and return result
 * objects — never throw synchronously into API routes.
 * ===========================================================================
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ §11 Constants — trigger types + reassessment domains ============

export const CHANGE_TRIGGER_TYPES = [
  "ORIGIN",
  "WEIGHT",
  "TEMPERATURE",
  "EQUIPMENT",
  "MODE",
  "PROVIDER",
  "CONSIGNEE",
  "ROUTE",
  "DELIVERY_DATE",
] as const;

export type ChangeTriggerType = (typeof CHANGE_TRIGGER_TYPES)[number];

export const REASSESSMENT_DOMAINS = [
  "AUTHORITY",
  "PRICING",
  "CREDIT",
  "INSURANCE",
  "CUSTOMS",
  "PERMITS",
  "ETA",
  "PROVIDER_ACCEPTANCE",
] as const;

export type ReassessmentDomain = (typeof REASSESSMENT_DOMAINS)[number];

export type DomainRequirement = "REQUIRED" | "ADVISORY";
export type ReassessmentStepStatus = "PENDING" | "IN_PROGRESS" | "DONE";
export type ChainStatus = "PENDING" | "IN_PROGRESS" | "COMPLETE";
export type ChangeOutcome = "PENDING" | "APPROVED_EXECUTABLE" | "WITHDRAWN";

/** A single reassessment step in the chain (§11 register 11.4). */
export interface ReassessmentStep {
  domain: ReassessmentDomain;
  requirement: DomainRequirement;
  status: ReassessmentStepStatus;
  findings: string[];
}

/**
 * Deterministic per-trigger rule: which reassessment domains are in scope
 * and whether each is REQUIRED or ADVISORY. Domains absent from the map are
 * NOT part of that trigger's chain (the §11 matrix is intentionally sparse —
 * e.g. a DELIVERY_DATE change reassesses ETA + insurance + credit only).
 */
export interface ChangeTriggerRule {
  trigger: ChangeTriggerType;
  label: string;
  /** §11 matrix row — domains in scope for this trigger. */
  domains: Partial<Record<ReassessmentDomain, DomainRequirement>>;
  /** Deterministic rationale citing the §11 requirement. */
  rationale: string;
}

/**
 * §11 trigger → reassessment matrix (deterministic, documented):
 *   - ORIGIN:        all 8 domains REQUIRED.
 *   - WEIGHT:        PRICING/CUSTOMS/CREDIT/PROVIDER_ACCEPTANCE REQUIRED;
 *                    PERMITS (equipment class change)/ETA/INSURANCE ADVISORY.
 *   - TEMPERATURE:   INSURANCE/PERMITS (phyto + cold-chain certs)/
 *                    PROVIDER_ACCEPTANCE (reefer re-accept) REQUIRED;
 *                    CUSTOMS ADVISORY.
 *   - EQUIPMENT:     PERMITS/CUSTOMS/PRICING/PROVIDER_ACCEPTANCE REQUIRED.
 *   - MODE:          AUTHORITY/CUSTOMS/INSURANCE/ETA/PROVIDER_ACCEPTANCE/
 *                    PRICING REQUIRED.
 *   - PROVIDER:      AUTHORITY/PROVIDER_ACCEPTANCE/CREDIT/PRICING REQUIRED.
 *   - CONSIGNEE:     CUSTOMS REQUIRED (import declaration change);
 *                    AUTHORITY/INSURANCE ADVISORY.
 *   - ROUTE:         ETA/CUSTOMS (transit countries) REQUIRED;
 *                    PERMITS/PROVIDER_ACCEPTANCE ADVISORY.
 *   - DELIVERY_DATE: ETA REQUIRED; INSURANCE/CREDIT ADVISORY.
 */
export const CHANGE_TRIGGER_RULES: Record<ChangeTriggerType, ChangeTriggerRule> = {
  ORIGIN: {
    trigger: "ORIGIN",
    label: "Origin change (loading place / origin country or port)",
    domains: {
      AUTHORITY: "REQUIRED",
      PRICING: "REQUIRED",
      CREDIT: "REQUIRED",
      INSURANCE: "REQUIRED",
      CUSTOMS: "REQUIRED",
      PERMITS: "REQUIRED",
      ETA: "REQUIRED",
      PROVIDER_ACCEPTANCE: "REQUIRED",
    },
    rationale: "§11: an origin change invalidates the export basis — all eight reassessment domains (authority, pricing, credit, insurance, customs, permits, ETA, provider acceptance) are REQUIRED.",
  },
  WEIGHT: {
    trigger: "WEIGHT",
    label: "Cargo weight / quantity change (VGM delta)",
    domains: {
      PRICING: "REQUIRED",
      CREDIT: "REQUIRED",
      CUSTOMS: "REQUIRED",
      PROVIDER_ACCEPTANCE: "REQUIRED",
      PERMITS: "ADVISORY",
      ETA: "ADVISORY",
      INSURANCE: "ADVISORY",
    },
    rationale: "§11: a weight change reprices the leg (PRICING), moves declared customs value/quantity (CUSTOMS), changes the reservation and credit exposure (CREDIT, PROVIDER_ACCEPTANCE); equipment-class shifts (PERMITS), schedule (ETA) and insured value (INSURANCE) are ADVISORY.",
  },
  TEMPERATURE: {
    trigger: "TEMPERATURE",
    label: "Temperature set-point / cold-chain requirement change",
    domains: {
      INSURANCE: "REQUIRED",
      PERMITS: "REQUIRED",
      PROVIDER_ACCEPTANCE: "REQUIRED",
      CUSTOMS: "ADVISORY",
    },
    rationale: "§11: a temperature change alters covered-risk class (INSURANCE) and requires phyto/cold-chain certificates (PERMITS); the provider must re-accept the reefer instruction (PROVIDER_ACCEPTANCE); customs certificate linkage is ADVISORY.",
  },
  EQUIPMENT: {
    trigger: "EQUIPMENT",
    label: "Equipment change (container type / trailer / reefer class)",
    domains: {
      PERMITS: "REQUIRED",
      CUSTOMS: "REQUIRED",
      PRICING: "REQUIRED",
      PROVIDER_ACCEPTANCE: "REQUIRED",
    },
    rationale: "§11: an equipment change re-opens permit classes (PERMITS), the declared equipment on the customs declaration (CUSTOMS), the price (PRICING) and the provider's accepted instruction (PROVIDER_ACCEPTANCE).",
  },
  MODE: {
    trigger: "MODE",
    label: "Transport mode change (road/sea/air/rail/…)",
    domains: {
      AUTHORITY: "REQUIRED",
      CUSTOMS: "REQUIRED",
      INSURANCE: "REQUIRED",
      ETA: "REQUIRED",
      PROVIDER_ACCEPTANCE: "REQUIRED",
      PRICING: "REQUIRED",
    },
    rationale: "§11: a mode change is a contract-material change — governor re-authorization (AUTHORITY), new customs/transit basis (CUSTOMS), new coverage basis (INSURANCE), full re-schedule (ETA), new provider instruction (PROVIDER_ACCEPTANCE) and repricing (PRICING) are all REQUIRED.",
  },
  PROVIDER: {
    trigger: "PROVIDER",
    label: "Provider change (carrier / LSP performing the leg)",
    domains: {
      AUTHORITY: "REQUIRED",
      PROVIDER_ACCEPTANCE: "REQUIRED",
      CREDIT: "REQUIRED",
      PRICING: "REQUIRED",
    },
    rationale: "§11: a provider change requires re-authorization of the assignment (AUTHORITY), the new provider's credit + reservation (CREDIT), its explicit acceptance of the instruction (PROVIDER_ACCEPTANCE) and re-pricing (PRICING).",
  },
  CONSIGNEE: {
    trigger: "CONSIGNEE",
    label: "Consignee change (delivery party / import declaration party)",
    domains: {
      CUSTOMS: "REQUIRED",
      AUTHORITY: "ADVISORY",
      INSURANCE: "ADVISORY",
    },
    rationale: "§11: a consignee change rewrites the import declaration party (CUSTOMS REQUIRED); contract re-authorization and policy endorsement are ADVISORY.",
  },
  ROUTE: {
    trigger: "ROUTE",
    label: "Route change (corridor / transit countries / border points)",
    domains: {
      ETA: "REQUIRED",
      CUSTOMS: "REQUIRED",
      PERMITS: "ADVISORY",
      PROVIDER_ACCEPTANCE: "ADVISORY",
    },
    rationale: "§11: a route change re-plans the schedule (ETA REQUIRED) and the transit-country customs basis (CUSTOMS REQUIRED — transit declarations); permits for new transit jurisdictions and provider re-acceptance are ADVISORY.",
  },
  DELIVERY_DATE: {
    trigger: "DELIVERY_DATE",
    label: "Delivery date / window change",
    domains: {
      ETA: "REQUIRED",
      INSURANCE: "ADVISORY",
      CREDIT: "ADVISORY",
    },
    rationale: "§11: a delivery-date change reschedules the leg (ETA REQUIRED); policy validity extension (INSURANCE) and extended credit/reservation exposure (CREDIT) are ADVISORY.",
  },
};

/** Deterministic severity thresholds (§11 material-change rule). */
export const SEVERITY_THRESHOLDS = {
  /** WEIGHT (pricing-magnitude domain) — 10%. */
  WEIGHT_PCT: 10,
  /** All other measurable triggers — 15%. */
  OTHER_PCT: 15,
} as const;

// ============ §11 pure functions ============

export function isChangeTriggerType(value: string): value is ChangeTriggerType {
  return (CHANGE_TRIGGER_TYPES as readonly string[]).includes(value);
}

/**
 * §11 — build the ordered reassessment chain for a trigger. Steps are emitted
 * in the canonical domain order (AUTHORITY → PRICING → CREDIT → INSURANCE →
 * CUSTOMS → PERMITS → ETA → PROVIDER_ACCEPTANCE), each PENDING with no
 * findings. Pure: no DB access.
 */
export function buildReassessmentChain(trigger: ChangeTriggerType): ReassessmentStep[] {
  const rule = CHANGE_TRIGGER_RULES[trigger];
  return REASSESSMENT_DOMAINS.filter((domain) => rule.domains[domain] !== undefined).map(
    (domain) => ({
      domain,
      requirement: rule.domains[domain] as DomainRequirement,
      status: "PENDING" as ReassessmentStepStatus,
      findings: [] as string[],
    }),
  );
}

/** Input detail for the severity evaluation (old/new values + measured delta). */
export interface ChangeSeverityDetail {
  oldValue?: unknown;
  newValue?: unknown;
  deltaPct?: number;
}

export interface ChangeSeverityResult {
  severity: "MATERIAL" | "MINOR";
  requoteRequired: boolean;
  approvalRequired: boolean;
  rationale: string;
}

/**
 * §11 — deterministic severity evaluation.
 *
 *   - ORIGIN / MODE / PROVIDER / CONSIGNEE change → always MATERIAL (these
 *     rewrite the contract basis — no magnitude can make them minor).
 *   - WEIGHT with deltaPct >= 10 → MATERIAL (pricing-magnitude domain).
 *   - any other trigger with deltaPct >= 15 → MATERIAL.
 *   - else MINOR. requoteRequired follows MATERIAL; approvalRequired is
 *     true whenever the trigger's chain contains at least one REQUIRED
 *     domain (§11: relevant acceptance and authorization are still needed
 *     even for minor changes).
 */
export function evaluateChangeSeverity(
  trigger: ChangeTriggerType,
  detail: ChangeSeverityDetail,
): ChangeSeverityResult {
  const rule = CHANGE_TRIGGER_RULES[trigger];
  const hasRequiredDomain = REASSESSMENT_DOMAINS.some((d) => rule.domains[d] === "REQUIRED");
  const deltaPct =
    typeof detail.deltaPct === "number" && Number.isFinite(detail.deltaPct)
      ? detail.deltaPct
      : null;
  const magnitude = deltaPct !== null ? Math.abs(deltaPct) : null;

  let material: boolean;
  let rationale: string;

  if (trigger === "ORIGIN" || trigger === "MODE" || trigger === "PROVIDER" || trigger === "CONSIGNEE") {
    material = true;
    rationale =
      `§11: any ${trigger} change rewrites the contract basis — severity MATERIAL regardless of magnitude` +
      (magnitude !== null
        ? ` (measured deltaPct ${magnitude.toFixed(2)}% ignored for classification)`
        : "") +
      "; requote and full reassessment required.";
  } else if (trigger === "WEIGHT") {
    material = magnitude !== null && magnitude >= SEVERITY_THRESHOLDS.WEIGHT_PCT;
    rationale =
      magnitude === null
        ? `§11: WEIGHT change without a measurable deltaPct — classified MINOR; the ${SEVERITY_THRESHOLDS.WEIGHT_PCT}% threshold is armed for measured deltas and approval is still required.`
        : material
          ? `§11: WEIGHT deltaPct ${magnitude.toFixed(2)}% >= ${SEVERITY_THRESHOLDS.WEIGHT_PCT}% — MATERIAL, requote required.`
          : `§11: WEIGHT deltaPct ${magnitude.toFixed(2)}% < ${SEVERITY_THRESHOLDS.WEIGHT_PCT}% — MINOR; approval still required (PRICING/CUSTOMS/CREDIT/PROVIDER_ACCEPTANCE are REQUIRED domains).`;
  } else {
    material = magnitude !== null && magnitude >= SEVERITY_THRESHOLDS.OTHER_PCT;
    rationale =
      magnitude === null
        ? `§11: ${trigger} change without a measurable deltaPct — classified MINOR (no numeric magnitude); the ${SEVERITY_THRESHOLDS.OTHER_PCT}% threshold is armed for measured deltas.`
        : material
          ? `§11: ${trigger} deltaPct ${magnitude.toFixed(2)}% >= ${SEVERITY_THRESHOLDS.OTHER_PCT}% — MATERIAL, requote required.`
          : `§11: ${trigger} deltaPct ${magnitude.toFixed(2)}% < ${SEVERITY_THRESHOLDS.OTHER_PCT}% — MINOR; approval still required when REQUIRED domains exist.`;
  }

  return {
    severity: material ? "MATERIAL" : "MINOR",
    requoteRequired: material,
    approvalRequired: hasRequiredDomain,
    rationale,
  };
}

/**
 * Pure: generate a changeRef of the form `SCC-YYYYMMDD-NNNNN`.
 * Mirrors the sibling RFQ-/DCP-/GR- generators (ms-of-day mod 100000,
 * 5-digit zero-padded, no Math.random). Uniqueness is enforced by the
 * DB unique constraint + the retry loop in openShipmentChangeControl.
 */
export function generateChangeRef(now?: Date): string {
  const t = now || new Date();
  const yyyy = t.getUTCFullYear();
  const mm = String(t.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(t.getUTCDate()).padStart(2, "0");
  const msOfDay =
    t.getUTCHours() * 3600000 +
    t.getUTCMinutes() * 60000 +
    t.getUTCSeconds() * 1000 +
    t.getUTCMilliseconds();
  const serial = String(msOfDay % 100000).padStart(5, "0");
  return `SCC-${yyyy}${mm}${dd}-${serial}`;
}

// ============ §11 persistence types ============

/** Row shape of the ShipmentChangeControl table (prisma).
 *  Date fields are `Date | string`: the prisma delegate returns Date objects,
 *  the raw-SQL fallback returns Prisma-compatible ISO strings — the serializer
 *  normalizes both. */
export interface ShipmentChangeControlRow {
  id: string;
  changeRef: string;
  ustn: string;
  shipmentId: string | null;
  triggerType: string;
  triggerDetail: string | null;
  detectedAt: Date | string;
  reassessmentChain: string;
  chainStatus: string;
  outcome: string;
  approvalRequired: boolean;
  approvedBy: string | null;
  approvedAt: Date | string | null;
  impactSummary: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

/** Serialized change-control record (JSON columns parsed, dates → ISO). */
export interface ShipmentChangeControlView {
  id: string;
  changeRef: string;
  ustn: string;
  shipmentId: string | null;
  triggerType: string;
  triggerDetail: Record<string, unknown> | null;
  detectedAt: string;
  reassessmentChain: ReassessmentStep[];
  chainStatus: string;
  outcome: string;
  approvalRequired: boolean;
  approvedBy: string | null;
  approvedAt: string | null;
  impactSummary: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export type SccErrorCode =
  | "INVALID"
  | "UNKNOWN_TRIGGER"
  | "DOMAIN_UNKNOWN"
  | "CHANGE_NOT_FOUND"
  | "CHAIN_INCOMPLETE"
  | "REASON_TOO_SHORT"
  | "ALREADY_APPROVED"
  | "ALREADY_WITHDRAWN"
  | "INTERNAL";

export interface SccError {
  ok: false;
  code: SccErrorCode;
  reason: string;
  /** Suggested HTTP status for the API route. */
  status: number;
}

export interface SccOk {
  ok: true;
}

/** Internal helpers — JSON parse/serialize mirroring gate-events. */
function parseJsonObj(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function parseChain(raw: string | null): ReassessmentStep[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s === "object")
      .map((s) => {
        const step = s as Partial<ReassessmentStep>;
        return {
          domain: (step.domain ?? "") as ReassessmentDomain,
          requirement: step.requirement === "ADVISORY" ? "ADVISORY" : "REQUIRED",
          status:
            step.status === "DONE"
              ? ("DONE" as ReassessmentStepStatus)
              : step.status === "IN_PROGRESS"
                ? ("IN_PROGRESS" as ReassessmentStepStatus)
                : ("PENDING" as ReassessmentStepStatus),
          findings: Array.isArray(step.findings)
            ? step.findings.filter((f) => typeof f === "string")
            : [],
        };
      });
  } catch {
    return [];
  }
}

/** Serialize a row for API responses (dates → ISO, JSON columns parsed). */
export function serializeShipmentChangeControl(
  row: ShipmentChangeControlRow,
): ShipmentChangeControlView {
  return {
    id: row.id,
    changeRef: row.changeRef,
    ustn: row.ustn,
    shipmentId: row.shipmentId ?? null,
    triggerType: row.triggerType,
    triggerDetail: parseJsonObj(row.triggerDetail),
    detectedAt: row.detectedAt instanceof Date ? row.detectedAt.toISOString() : String(row.detectedAt),
    reassessmentChain: parseChain(row.reassessmentChain),
    chainStatus: row.chainStatus,
    outcome: row.outcome,
    approvalRequired: row.approvalRequired,
    approvedBy: row.approvedBy ?? null,
    approvedAt:
      row.approvedAt instanceof Date
        ? row.approvedAt.toISOString()
        : (row.approvedAt ?? null),
    impactSummary: parseJsonObj(row.impactSummary),
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : String(row.updatedAt),
  };
}

// ============ §11 persistence — delegate + raw-SQL fallback ============
// PRIMARY path: the generated `db.shipmentChangeControl` model delegate.
// FALLBACK path (dev-server-only, transient): when the running dev server's
// Prisma singleton was built BEFORE this model was generated (see the
// documented staleness note in src/lib/db.ts — a dev-server restart picks up
// new models), the delegate is `undefined`. Instead of refusing to persist,
// the engine falls back to parameterized raw SQL through the SAME db client
// (same query engine + adapter + connection — no second client, no require-
// cache eviction, none of the documented wasm-desync risks). The fallback
// writes Prisma-compatible ISO-8601 datetimes, so rows are fully readable by
// the real delegate once the dev server restarts. After a restart the
// delegate exists and the fallback is never taken again.
let rawFallbackWarned = false;

function sccDelegate(): unknown | null {
  const delegate = (db as unknown as Record<string, unknown>).shipmentChangeControl;
  if (delegate !== undefined && delegate !== null) return delegate;
  if (!rawFallbackWarned) {
    rawFallbackWarned = true;
    logger.warn(
      "[shipment-change-control] prisma client predates the ShipmentChangeControl model — using the raw-SQL persistence fallback (dev-server restart restores the model delegate)",
    );
  }
  return null;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

function newCuidLikeId(): string {
  // cuid-shaped id (c + timestamp base36 + entropy) — same shape the prisma
  // @default(cuid()) writes, so the column stays consistent after handover.
  const t = Date.now().toString(36);
  let entropy = "";
  for (let i = 0; i < 16; i++) entropy += Math.floor(Math.random() * 36).toString(36);
  return `c${t}${entropy}`.slice(0, 25);
}

const SCC_COLUMNS =
  "id, changeRef, ustn, shipmentId, triggerType, triggerDetail, detectedAt, reassessmentChain, chainStatus, outcome, approvalRequired, approvedBy, approvedAt, impactSummary, createdAt, updatedAt" as const;

async function sccFindUnique(changeRef: string): Promise<ShipmentChangeControlRow | null> {
  const delegate = sccDelegate();
  if (delegate) {
    return (await (delegate as { findUnique(args: { where: { changeRef: string } }): Promise<ShipmentChangeControlRow | null> }).findUnique({ where: { changeRef } })) ?? null;
  }
  const rows = (await (db as unknown as {
    $queryRawUnsafe(sql: string, ...params: unknown[]): Promise<ShipmentChangeControlRow[]>;
  }).$queryRawUnsafe(`SELECT ${SCC_COLUMNS} FROM ShipmentChangeControl WHERE changeRef = ?`, changeRef)) ?? [];
  return rows.length > 0 ? rows[0] : null;
}

async function sccCreate(data: {
  changeRef: string;
  ustn: string;
  shipmentId: string | null;
  triggerType: string;
  triggerDetail: string;
  detectedAt: Date;
  reassessmentChain: string;
  chainStatus: string;
  outcome: string;
  approvalRequired: boolean;
  impactSummary: string | null;
}): Promise<ShipmentChangeControlRow> {
  const delegate = sccDelegate();
  if (delegate) {
    return (await (delegate as {
      create(args: { data: Record<string, unknown> }): Promise<ShipmentChangeControlRow>;
    }).create({ data: { ...data } })) as ShipmentChangeControlRow;
  }
  const id = newCuidLikeId();
  const nowIso = toIso(new Date());
  const detectedIso = toIso(data.detectedAt);
  await (db as unknown as {
    $executeRawUnsafe(sql: string, ...params: unknown[]): Promise<number>;
  }).$executeRawUnsafe(
    `INSERT INTO ShipmentChangeControl (id, changeRef, ustn, shipmentId, triggerType, triggerDetail, detectedAt, reassessmentChain, chainStatus, outcome, approvalRequired, approvedBy, approvedAt, impactSummary, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?)`,
    id,
    data.changeRef,
    data.ustn,
    data.shipmentId,
    data.triggerType,
    data.triggerDetail,
    detectedIso,
    data.reassessmentChain,
    data.chainStatus,
    data.outcome,
    data.approvalRequired ? 1 : 0,
    data.impactSummary,
    detectedIso,
    nowIso,
  );
  const row = await sccFindUnique(data.changeRef);
  if (!row) throw new Error(`raw-SQL insert of ${data.changeRef} not readable afterwards`);
  return row;
}

async function sccUpdate(
  changeRef: string,
  data: {
    reassessmentChain?: string;
    chainStatus?: string;
    outcome?: string;
    approvedBy?: string | null;
    approvedAt?: Date | string | null;
    impactSummary?: string;
  },
): Promise<ShipmentChangeControlRow> {
  const delegate = sccDelegate();
  if (delegate) {
    return (await (delegate as {
      update(args: { where: { changeRef: string }; data: Record<string, unknown> }): Promise<ShipmentChangeControlRow>;
    }).update({ where: { changeRef }, data: { ...data } })) as ShipmentChangeControlRow;
  }
  const sets: string[] = ["updatedAt = ?"];
  const params: unknown[] = [toIso(new Date())];
  if (data.reassessmentChain !== undefined) {
    sets.push("reassessmentChain = ?");
    params.push(data.reassessmentChain);
  }
  if (data.chainStatus !== undefined) {
    sets.push("chainStatus = ?");
    params.push(data.chainStatus);
  }
  if (data.outcome !== undefined) {
    sets.push("outcome = ?");
    params.push(data.outcome);
  }
  if (data.impactSummary !== undefined) {
    sets.push("impactSummary = ?");
    params.push(data.impactSummary);
  }
  if (data.approvedBy !== undefined) {
    sets.push("approvedBy = ?");
    params.push(data.approvedBy);
  }
  if (data.approvedAt !== undefined) {
    sets.push("approvedAt = ?");
    params.push(data.approvedAt === null ? null : toIso(data.approvedAt as Date | string));
  }
  params.push(changeRef);
  const affected = await (db as unknown as {
    $executeRawUnsafe(sql: string, ...params: unknown[]): Promise<number>;
  }).$executeRawUnsafe(`UPDATE ShipmentChangeControl SET ${sets.join(", ")} WHERE changeRef = ?`, ...params);
  if (affected === 0) throw new Error(`update matched no row for ${changeRef}`);
  const row = await sccFindUnique(changeRef);
  if (!row) throw new Error(`row ${changeRef} missing after update`);
  return row;
}

async function sccFindMany(
  ustn: string,
  changeRef?: string,
): Promise<ShipmentChangeControlRow[]> {
  const delegate = sccDelegate();
  if (delegate) {
    const where: Record<string, unknown> = { ustn };
    if (changeRef) where.changeRef = changeRef;
    return (await (delegate as {
      findMany(args: {
        where: Record<string, unknown>;
        orderBy: Record<string, unknown>[];
      }): Promise<ShipmentChangeControlRow[]>;
    }).findMany({
      where,
      orderBy: [{ detectedAt: "desc" }, { createdAt: "desc" }],
    })) as ShipmentChangeControlRow[];
  }
  if (changeRef) {
    return (await (db as unknown as {
      $queryRawUnsafe(sql: string, ...params: unknown[]): Promise<ShipmentChangeControlRow[]>;
    }).$queryRawUnsafe(
      `SELECT ${SCC_COLUMNS} FROM ShipmentChangeControl WHERE ustn = ? AND changeRef = ? ORDER BY detectedAt DESC, createdAt DESC`,
      ustn,
      changeRef,
    )) ?? [];
  }
  return (await (db as unknown as {
    $queryRawUnsafe(sql: string, ...params: unknown[]): Promise<ShipmentChangeControlRow[]>;
  }).$queryRawUnsafe(
    `SELECT ${SCC_COLUMNS} FROM ShipmentChangeControl WHERE ustn = ? ORDER BY detectedAt DESC, createdAt DESC`,
    ustn,
  )) ?? [];
}

/** Is the caught error a changeRef unique-constraint race (both paths)? */
function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; message?: string };
  if (err?.code === "P2002") return true;
  return /UNIQUE constraint/i.test(String(err?.message || ""));
}

// ============ §11 engine functions ============

export interface OpenShipmentChangeControlInput {
  ustn: string;
  shipmentId?: string;
  triggerType: string;
  /** JSON-able detail: { field, oldValue, newValue, source, … } */
  triggerDetail: Record<string, unknown>;
  /** Measured delta percent; falls back to triggerDetail.deltaPct when numeric. */
  deltaPct?: number;
  /** Optional list of changed field names for the impact summary. */
  deltaFields?: string[];
}

export type OpenChangeResult = (SccOk & { change: ShipmentChangeControlView }) | SccError;

/**
 * §11 — open a shipment change control record: build the reassessment chain
 * from the deterministic trigger matrix, evaluate severity, and persist the
 * ShipmentChangeControl row (changeRef `SCC-YYYYMMDD-NNNNN` unique,
 * reassessmentChain JSON, chainStatus "PENDING", outcome "PENDING",
 * approvalRequired from the matrix). The severity evaluation is stored in
 * impactSummary JSON alongside deltaPct/deltaFields.
 */
export async function openShipmentChangeControl(
  input: OpenShipmentChangeControlInput,
): Promise<OpenChangeResult> {
  try {
    if (!input || typeof input.ustn !== "string" || !input.ustn.trim()) {
      return { ok: false, code: "INVALID", reason: "ustn required", status: 400 };
    }
    if (!input.triggerType || typeof input.triggerType !== "string") {
      return { ok: false, code: "INVALID", reason: "triggerType required", status: 400 };
    }
    if (
      !input.triggerDetail ||
      typeof input.triggerDetail !== "object" ||
      Array.isArray(input.triggerDetail)
    ) {
      return { ok: false, code: "INVALID", reason: "triggerDetail (object) required", status: 400 };
    }
    const triggerRaw = input.triggerType.trim().toUpperCase();
    if (!isChangeTriggerType(triggerRaw)) {
      return {
        ok: false,
        code: "UNKNOWN_TRIGGER",
        reason: `unknown triggerType: ${input.triggerType} (expected one of ${CHANGE_TRIGGER_TYPES.join("|")})`,
        status: 422,
      };
    }
    const trigger = triggerRaw as ChangeTriggerType;

    const detailDeltaPct = (input.triggerDetail as Record<string, unknown>).deltaPct;
    const deltaPct =
      typeof input.deltaPct === "number" && Number.isFinite(input.deltaPct)
        ? input.deltaPct
        : typeof detailDeltaPct === "number" && Number.isFinite(detailDeltaPct)
          ? (detailDeltaPct as number)
          : undefined;

    const severity = evaluateChangeSeverity(trigger, {
      oldValue: input.triggerDetail.oldValue,
      newValue: input.triggerDetail.newValue,
      deltaPct,
    });
    const chain = buildReassessmentChain(trigger);
    const now = new Date();
    const impactSummary: Record<string, unknown> = {
      severity: severity.severity,
      requoteRequired: severity.requoteRequired,
      approvalRequired: severity.approvalRequired,
      severityRationale: severity.rationale,
      deltaPct: deltaPct ?? null,
      deltaFields: input.deltaFields ?? null,
    };

    // changeRef with collision-safe retry (unique constraint backs this up).
    let created: ShipmentChangeControlRow | null = null;
    let changeRef = "";
    for (let attempt = 0; attempt < 200 && !created; attempt++) {
      changeRef = generateChangeRef(new Date(now.getTime() + attempt));
      const exists = await sccFindUnique(changeRef).catch(() => null);
      if (exists) continue;
      try {
        created = await sccCreate({
          changeRef,
          ustn: input.ustn.trim(),
          shipmentId: input.shipmentId?.trim() || null,
          triggerType: trigger,
          triggerDetail: JSON.stringify(input.triggerDetail),
          detectedAt: now,
          reassessmentChain: JSON.stringify(chain),
          chainStatus: "PENDING",
          outcome: "PENDING",
          approvalRequired: severity.approvalRequired,
          impactSummary: JSON.stringify(impactSummary),
        });
      } catch (e) {
        // Unique race on changeRef (P2002 / SQLITE UNIQUE) → bump and retry.
        if (isUniqueViolation(e)) continue;
        throw e;
      }
    }
    if (!created) {
      return {
        ok: false,
        code: "INTERNAL",
        reason: "could not allocate a unique changeRef (SCC-YYYYMMDD-NNNNN)",
        status: 500,
      };
    }

    logger.info("[shipment-change-control] change opened", {
      changeRef: created.changeRef,
      ustn: created.ustn,
      triggerType: created.triggerType,
      chainSteps: chain.length,
      severity: severity.severity,
      requoteRequired: severity.requoteRequired,
    });
    return { ok: true, change: serializeShipmentChangeControl(created) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[shipment-change-control] openShipmentChangeControl failed", {
      error: message,
      ustn: input?.ustn,
      triggerType: input?.triggerType,
    });
    return { ok: false, code: "INTERNAL", reason: message, status: 500 };
  }
}

export interface UpdateChainStepInput {
  findings: string[];
  status?: ReassessmentStepStatus;
}

export type UpdateChainStepResult =
  | (SccOk & { change: ShipmentChangeControlView })
  | SccError;

/** Tolerant domain normalization: "eta", "provider acceptance" → canonical. */
function normalizeDomain(raw: string): ReassessmentDomain | null {
  const key = String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z]/g, "");
  if (key === "PROVIDERACCEPTANCE") return "PROVIDER_ACCEPTANCE";
  return (REASSESSMENT_DOMAINS as readonly string[]).includes(key)
    ? (key as ReassessmentDomain)
    : null;
}

/**
 * §11 — update one step of the reassessment chain: re-read the row, map the
 * persisted chain, apply the findings/status to the matching domain, write
 * the chain JSON back. New findings are appended (duplicates collapsed) so
 * the evidence trail is append-only. chainStatus becomes IN_PROGRESS; when
 * every REQUIRED domain is DONE the chain flips to COMPLETE and the outcome
 * to APPROVED_EXECUTABLE (the §11 executable state, pending formal approval
 * stamping via approveChange). Withdrawn or already-approved rows refuse
 * further updates.
 */
export async function updateChainStep(
  changeRef: string,
  domain: string,
  input: UpdateChainStepInput,
): Promise<UpdateChainStepResult> {
  try {
    if (!changeRef || typeof changeRef !== "string") {
      return { ok: false, code: "INVALID", reason: "changeRef required", status: 400 };
    }
    const dom = normalizeDomain(domain);
    if (!dom) {
      return {
        ok: false,
        code: "DOMAIN_UNKNOWN",
        reason: `unknown reassessment domain: ${domain} (expected one of ${REASSESSMENT_DOMAINS.join("|")})`,
        status: 422,
      };
    }
    if (!input || !Array.isArray(input.findings)) {
      return { ok: false, code: "INVALID", reason: "findings (string[]) required", status: 400 };
    }
    const findings = input.findings.filter((f) => typeof f === "string" && f.trim() !== "");
    const status: ReassessmentStepStatus | undefined =
      input.status === "PENDING" || input.status === "IN_PROGRESS" || input.status === "DONE"
        ? input.status
        : undefined;

    const row = await sccFindUnique(changeRef);
    if (!row) {
      return {
        ok: false,
        code: "CHANGE_NOT_FOUND",
        reason: `change control not found: ${changeRef}`,
        status: 422,
      };
    }
    if (row.outcome === "WITHDRAWN") {
      return {
        ok: false,
        code: "ALREADY_WITHDRAWN",
        reason: "change control is WITHDRAWN — chain is frozen",
        status: 422,
      };
    }
    if (row.approvedAt) {
      return {
        ok: false,
        code: "ALREADY_APPROVED",
        reason: "change control is already approved — chain is frozen",
        status: 422,
      };
    }

    const chain = parseChain(row.reassessmentChain);
    const step = chain.find((s) => s.domain === dom);
    if (!step) {
      return {
        ok: false,
        code: "DOMAIN_UNKNOWN",
        reason: `domain ${dom} is not part of the ${row.triggerType} reassessment chain (§11 matrix — chain contains: ${chain
          .map((s) => s.domain)
          .join(", ")})`,
        status: 422,
      };
    }

    // Append-only findings (exact duplicates collapsed).
    const merged = [...step.findings];
    for (const f of findings) {
      if (!merged.includes(f)) merged.push(f);
    }
    step.findings = merged;
    step.status = status ?? (step.status === "PENDING" ? "IN_PROGRESS" : step.status);

    const allRequiredDone = chain
      .filter((s) => s.requirement === "REQUIRED")
      .every((s) => s.status === "DONE");
    const chainStatus: ChainStatus = allRequiredDone ? "COMPLETE" : "IN_PROGRESS";
    const outcome: ChangeOutcome = allRequiredDone ? "APPROVED_EXECUTABLE" : "PENDING";

    const updated = await sccUpdate(changeRef, {
      reassessmentChain: JSON.stringify(chain),
      chainStatus,
      outcome,
    });

    logger.info("[shipment-change-control] chain step updated", {
      changeRef,
      domain: dom,
      stepStatus: step.status,
      findingsAdded: findings.length,
      chainStatus,
    });
    return { ok: true, change: serializeShipmentChangeControl(updated) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[shipment-change-control] updateChainStep failed", {
      error: message,
      changeRef,
      domain,
    });
    return { ok: false, code: "INTERNAL", reason: message, status: 500 };
  }
}

export type ApproveChangeResult = (SccOk & { change: ShipmentChangeControlView }) | SccError;

/**
 * §11 — formally approve a change control. Requires chainStatus COMPLETE
 * (all REQUIRED reassessment domains DONE) — else 422 CHAIN_INCOMPLETE.
 * Sets approvedBy/approvedAt and outcome APPROVED_EXECUTABLE. A second
 * approval attempt returns 422 ALREADY_APPROVED (the approver stamp must
 * never be silently overwritten).
 */
export async function approveChange(
  changeRef: string,
  approverGtid: string,
): Promise<ApproveChangeResult> {
  try {
    if (!changeRef || typeof changeRef !== "string") {
      return { ok: false, code: "INVALID", reason: "changeRef required", status: 400 };
    }
    if (!approverGtid || typeof approverGtid !== "string" || !approverGtid.trim()) {
      return { ok: false, code: "INVALID", reason: "approverGtid required", status: 400 };
    }
    const row = await sccFindUnique(changeRef);
    if (!row) {
      return {
        ok: false,
        code: "CHANGE_NOT_FOUND",
        reason: `change control not found: ${changeRef}`,
        status: 422,
      };
    }
    if (row.outcome === "WITHDRAWN") {
      return {
        ok: false,
        code: "ALREADY_WITHDRAWN",
        reason: "change control is WITHDRAWN — cannot approve",
        status: 422,
      };
    }
    if (row.approvedAt) {
      return {
        ok: false,
        code: "ALREADY_APPROVED",
        reason: "change control already approved — approver stamp is immutable",
        status: 422,
      };
    }
    if (row.chainStatus !== "COMPLETE") {
      return {
        ok: false,
        code: "CHAIN_INCOMPLETE",
        reason: `reassessment chain is ${row.chainStatus} — every REQUIRED domain must be DONE before approval (§11)`,
        status: 422,
      };
    }
    const updated = await sccUpdate(changeRef, {
      approvedBy: approverGtid.trim(),
      approvedAt: new Date(),
      outcome: "APPROVED_EXECUTABLE",
    });

    logger.info("[shipment-change-control] change approved", {
      changeRef,
      approvedBy: approverGtid.trim(),
    });
    return { ok: true, change: serializeShipmentChangeControl(updated) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[shipment-change-control] approveChange failed", {
      error: message,
      changeRef,
    });
    return { ok: false, code: "INTERNAL", reason: message, status: 500 };
  }
}

export type WithdrawChangeResult = (SccOk & { change: ShipmentChangeControlView }) | SccError;

/**
 * §11 — withdraw a change control (the change is abandoned). The reason must
 * be at least 20 characters (a governance-worthy justification). Outcome
 * becomes WITHDRAWN; the chain is frozen for further step updates, and the
 * withdrawal reason is recorded in impactSummary. Withdrawing an
 * already-approved change is permitted only as an explicit reversal — the
 * approval stamp itself is preserved on the row for the audit trail.
 */
export async function withdrawChange(
  changeRef: string,
  reason: string,
): Promise<WithdrawChangeResult> {
  try {
    if (!changeRef || typeof changeRef !== "string") {
      return { ok: false, code: "INVALID", reason: "changeRef required", status: 400 };
    }
    if (typeof reason !== "string" || reason.trim().length < 20) {
      return {
        ok: false,
        code: "REASON_TOO_SHORT",
        reason: `withdrawal reason must be at least 20 characters (got ${reason ? reason.trim().length : 0})`,
        status: 422,
      };
    }
    const row = await sccFindUnique(changeRef);
    if (!row) {
      return {
        ok: false,
        code: "CHANGE_NOT_FOUND",
        reason: `change control not found: ${changeRef}`,
        status: 422,
      };
    }
    if (row.outcome === "WITHDRAWN") {
      return { ok: false, code: "ALREADY_WITHDRAWN", reason: "change control is already WITHDRAWN", status: 422 };
    }
    const updated = await sccUpdate(changeRef, {
      outcome: "WITHDRAWN",
      impactSummary: JSON.stringify({
        ...(parseJsonObj(row.impactSummary) ?? {}),
        withdrawnReason: reason.trim(),
      }),
    });

    logger.info("[shipment-change-control] change withdrawn", {
      changeRef,
      reasonLength: reason.trim().length,
    });
    return { ok: true, change: serializeShipmentChangeControl(updated) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[shipment-change-control] withdrawChange failed", {
      error: message,
      changeRef,
    });
    return { ok: false, code: "INTERNAL", reason: message, status: 500 };
  }
}

export type ListChangesResult = (SccOk & { changes: ShipmentChangeControlView[] }) | SccError;

/**
 * §11 — list change controls for a USTN, newest first. Optionally filtered to
 * a single changeRef.
 */
export async function listChanges(
  ustn: string,
  filter?: { changeRef?: string },
): Promise<ListChangesResult> {
  try {
    if (!ustn || typeof ustn !== "string" || !ustn.trim()) {
      return { ok: false, code: "INVALID", reason: "ustn required", status: 400 };
    }
    const changeRefFilter = filter?.changeRef ? filter.changeRef.trim() : undefined;
    const rows = await sccFindMany(ustn.trim(), changeRefFilter);
    return { ok: true, changes: rows.map(serializeShipmentChangeControl) };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[shipment-change-control] listChanges failed", {
      error: message,
      ustn,
    });
    return { ok: false, code: "INTERNAL", reason: message, status: 500 };
  }
}

/**
 * §11 — read a single change control by changeRef.
 */
export async function getChange(
  changeRef: string,
): Promise<ShipmentChangeControlView | null> {
  if (!changeRef) return null;
  try {
    const row = await sccFindUnique(changeRef);
    return row ? serializeShipmentChangeControl(row) : null;
  } catch (e) {
    logger.error("[shipment-change-control] getChange failed", {
      error: e instanceof Error ? e.message : String(e),
      changeRef,
    });
    return null;
  }
}

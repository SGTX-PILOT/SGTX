// ═══════════════════════════════════════════════════════════════════════════════
// SGTX v19 §26.5 + §27 — Global Implementability Framework: Jurisdiction Packs,
// Corridor Readiness Gate, Trade Pack Pinning, Signature Assurance Matrix.
// Implemented 2026-11-11 (COO/CTO/PM gap-implementation session).
//
// Authorization context (v1.1.1 — PREPARATION AND CONTROLLED PoC):
//   • Pack signing is a Class A governance action. Real multisig (2-of-3
//     Platform Governance Authority) is a production capability — under the PoC
//     it is SIMULATED with an explicit approver list and honest labelling
//     (`provenance: "SIMULATED_CLASS_A"`). It never claims real authority.
//   • Legal opinions / certifications referenced as readiness EVIDENCE are
//     user-supplied strings — the gate checks presence, never fakes content.
//   • Core code never branches on a country name (§27.2): it reads the pack.
// ═══════════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { getAdapterByJurisdiction } from "@/lib/sgtx/customs-gateway/adapter-registry";
import { createHash } from "node:crypto";

// ── §27.2 Pack lifecycle ──────────────────────────────────────────────────────
export const PACK_STATES = ["JP-0", "JP-1", "JP-2", "JP-3", "JP-4", "JP-5"] as const;
export type PackState = (typeof PACK_STATES)[number];

export const PACK_STATE_LABELS: Record<PackState, string> = {
  "JP-0": "Draft",
  "JP-1": "Legal review",
  "JP-2": "Sandbox",
  "JP-3": "Pilot",
  "JP-4": "Live",
  "JP-5": "Deprecated",
};

/** Legal lifecycle moves (§27.2). JP-5 (deprecate) is reachable from JP-4 only;
 *  deprecation sets effectiveTo — pinned in-flight trades continue (AS-21). */
export const PACK_LIFECYCLE_TRANSITIONS: Record<PackState, PackState[]> = {
  "JP-0": ["JP-1"],
  "JP-1": ["JP-2", "JP-0"],
  "JP-2": ["JP-3", "JP-1"],
  "JP-3": ["JP-4", "JP-2"],
  "JP-4": ["JP-5"],
  "JP-5": [],
};

/** §27.2: "Each move is a Governor-gated Class A action (platform governance
 *  multisig, 2-of-3)." PoC simulation threshold. */
export const CLASS_A_QUORUM = 2;

// ── §27.2 The ten pack modules ────────────────────────────────────────────────
export const PACK_MODULE_KEYS = [
  "legal_contract",
  "identity",
  "customs_trade",
  "einvoicing_tax",
  "banking_payments",
  "sanctions_export",
  "data_protection",
  "regulatory_content",
  "localisation",
  "disputes",
] as const;
export type PackModuleKey = (typeof PACK_MODULE_KEYS)[number];

export const PACK_MODULE_DESCRIPTIONS: Record<PackModuleKey, string> = {
  legal_contract: "Allowed governing laws, mandatory clauses, language clause, witness clause wording, recognition of electronic signatures and electronic transferable records",
  identity: "KYB registries (official or licensed), beneficial-ownership rules, national ID and trust-service providers, KYB tier thresholds",
  customs_trade: "Single-window adapter, declaration types, HS edition and national extensions, duty and tax rules, permits, filings by direction",
  einvoicing_tax: "Required e-invoice format and clearance model, VAT or GST treatment of the SGTX fee, withholding rules",
  banking_payments: "Connected banks and tiers, rails, ISO 20022 usage guideline, cut-off times, holiday calendar, day-count and rounding conventions, regulatory delivery option",
  sanctions_export: "Lists to screen, screening cadence, dual-use and licence checks",
  data_protection: "Home cell, residency rules, transfer mechanisms, retention, breach notification deadline",
  regulatory_content: "Product rules (plant and animal health, food safety, organic, halal, deforestation, carbon border rules), effective dates",
  localisation: "Languages, script direction, number and date formats, units, authoritative-language rule",
  disputes: "Valid arbitration institutions and seats, mediation options, evidence admissibility notes",
};

/** GI-06 signature assurance levels. */
export const SIGNATURE_LEVELS = ["SIMPLE", "ADVANCED", "QUALIFIED"] as const;
export type SignatureLevel = (typeof SIGNATURE_LEVELS)[number];
const LEVEL_RANK: Record<SignatureLevel, number> = { SIMPLE: 1, ADVANCED: 2, QUALIFIED: 3 };

// ── §27.3 Corridor readiness — the 14 evidence items ──────────────────────────
export interface ReadinessItemSpec {
  id: number;
  key: string;
  description: string;
  evidenceRequired: string;
}
export const CORRIDOR_READINESS_ITEMS: ReadinessItemSpec[] = [
  { id: 1, key: "packs_jp3", description: "Both packs at JP-3 or higher", evidenceRequired: "Pack register" },
  { id: 2, key: "legal_opinions", description: "Legal opinions: contracts, e-signature, electronic transferable records, witness clause", evidenceRequired: "Opinion letters on file" },
  { id: 3, key: "payment_perimeter_opinions", description: "Payment-initiation perimeter opinion for each paying country (§27.5)", evidenceRequired: "Opinion letters on file" },
  { id: 4, key: "bank_live", description: "At least one Tier 1 or Tier 2 bank live per paying currency", evidenceRequired: "Bank test logs" },
  { id: 5, key: "customs_adapter", description: "Customs adapter or broker-in-the-loop path for both directions", evidenceRequired: "Adapter test report" },
  { id: 6, key: "einvoice_path", description: "E-invoice path for the SGTX fee and for provider invoices", evidenceRequired: "Sandbox clearance proof" },
  { id: 7, key: "sanctions_screening", description: "Sanctions lists loaded and screening tested", evidenceRequired: "Test report" },
  { id: 8, key: "data_cell", description: "Data residency cell provisioned and key ceremony completed", evidenceRequired: "Ceremony record" },
  { id: 9, key: "product_rules", description: "Product rule modules for launch commodities", evidenceRequired: "Module sign-off" },
  { id: 10, key: "providers_onboarded", description: "At least two logistics providers, one lab and one QC body onboarded per end", evidenceRequired: "Onboarding records" },
  { id: 11, key: "e2e_fixtures", description: "End-to-end fixtures COMPLETE, SETTLEMENT_BLOCKED and MULTI_BLOCKED green for the corridor", evidenceRequired: "CI report" },
  { id: 12, key: "support_coverage", description: "Support coverage, local-language templates and escalation contacts", evidenceRequired: "Runbook" },
  { id: 13, key: "playbooks", description: "Incident, fraud and sanctions-hit playbooks rehearsed", evidenceRequired: "Exercise report" },
  { id: 14, key: "pilot_cap_rollback", description: "Pilot cap, manual fallback and rollback plan approved", evidenceRequired: "Approved plan" },
];

export const CORRIDOR_MODES = ["OCEAN", "ROAD", "AIR", "RORO", "RAIL"] as const;
export type CorridorMode = (typeof CORRIDOR_MODES)[number];

// ── Types ─────────────────────────────────────────────────────────────────────
export interface PackModules {
  [key: string]: Record<string, unknown>;
}
export interface CreatePackInput {
  country: string;
  version?: number;
  modules?: PackModules;
  note?: string;
}
export interface ClassAGate {
  ok: boolean;
  error?: string;
  reason?: string;
  provenance: "SIMULATED_CLASS_A";
  approvers: string[];
  quorum: number;
}
export interface SignatureAssuranceCheck {
  ok: boolean;
  documentType: string;
  requiredLevel: SignatureLevel;
  presentedLevel: SignatureLevel;
  reason: string;
}

function nowIso() {
  return new Date().toISOString();
}
function loomHashOf(payload: unknown): string {
  return createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

// ── Pack CRUD ─────────────────────────────────────────────────────────────────
export async function createPack(input: CreatePackInput) {
  try {
    const country = String(input.country || "").trim().toUpperCase();
    if (!/^[A-Z]{2}$|^[A-Z]{2,4}$/.test(country)) {
      return { ok: false as const, error: "INVALID_COUNTRY", reason: "country must be an ISO alpha-2 code (or a registered bloc code such as EU)." };
    }
    // Next version for the country (or the explicit one — first pack may be v1).
    const existing = await db.jurisdictionPack.findMany({ where: { country }, orderBy: { version: "desc" } });
    const version = input.version ?? (existing.length ? existing[0].version + 1 : 1);
    if (existing.some((p) => p.version === version)) {
      return { ok: false as const, error: "VERSION_EXISTS", reason: `Pack ${country} v${version} already exists.` };
    }
    // §27.2 blueprint: a new pack starts as a copy of the latest live/pilot pack
    // of the country when one exists (pack factory semantics), else fresh scaffold.
    const base = existing.find((p) => p.state === "JP-4") || existing.find((p) => p.state === "JP-3");
    const modules: PackModules = input.modules ?? (base ? JSON.parse(base.modules || "{}") : {});
    for (const k of PACK_MODULE_KEYS) if (!modules[k]) modules[k] = { description: PACK_MODULE_DESCRIPTIONS[k], content: {} };

    const packId = `JP-${country}-${version}`;
    const row = await db.jurisdictionPack.create({
      data: {
        packId,
        country,
        version,
        state: "JP-0",
        modules: JSON.stringify(modules),
        loomHash: loomHashOf({ packId, country, version, createdAt: nowIso() }),
      },
    });
    logger.info("jurisdiction-pack: created", { packId, country, version, basedOn: base?.packId ?? null });
    return { ok: true as const, pack: row, basedOn: base?.packId ?? null };
  } catch (err) {
    logger.error("jurisdiction-pack: create failed", { error: String(err) });
    return { ok: false as const, error: "CREATE_FAILED", reason: String(err) };
  }
}

export async function listPacks(filter?: { country?: string; state?: PackState }) {
  try {
    const where: any = {};
    if (filter?.country) where.country = filter.country.toUpperCase();
    if (filter?.state) where.state = filter.state;
    const rows = await db.jurisdictionPack.findMany({ where, orderBy: [{ country: "asc" }, { version: "desc" }] });
    return rows.map((r) => ({ ...r, modulesParsed: JSON.parse(r.modules || "{}") }));
  } catch {
    return [];
  }
}

export async function getPack(packId: string) {
  const row = await db.jurisdictionPack.findUnique({ where: { packId } });
  if (!row) return null;
  return { ...row, modulesParsed: JSON.parse(row.modules || "{}") };
}

/** §27.2: "Core code never branches on a country name; it reads the pack."
 *  Resolve the pack version EFFECTIVE at a moment in time (default now). */
export async function resolvePackForTrade(country: string, at?: Date) {
  const when = at ?? new Date();
  const rows = await db.jurisdictionPack.findMany({ where: { country: country.toUpperCase() }, orderBy: { version: "desc" } });
  const live = rows.find(
    (p) => p.state === "JP-4" && p.effectiveFrom && p.effectiveFrom <= when && (!p.effectiveTo || p.effectiveTo > when),
  );
  if (live) return live;
  const pilot = rows.find((p) => p.state === "JP-3");
  if (pilot) return pilot;
  const any = rows.find((p) => p.state !== "JP-5");
  return any ?? null;
}

// ── Class A gate (SIMULATED under v1.1.1 — honestly labelled) ─────────────────
export function assertClassAGate(approvers: unknown): ClassAGate {
  const list = Array.isArray(approvers) ? approvers.map((a) => String(a || "").trim()).filter(Boolean) : [];
  const unique = Array.from(new Set(list));
  if (unique.length < CLASS_A_QUORUM) {
    return {
      ok: false,
      error: "CLASS_A_QUORUM_NOT_MET",
      reason: `Class A actions require platform-governance multisig ${CLASS_A_QUORUM}-of-3; got ${unique.length} distinct approver(s).`,
      provenance: "SIMULATED_CLASS_A",
      approvers: unique,
      quorum: CLASS_A_QUORUM,
    };
  }
  return { ok: true, provenance: "SIMULATED_CLASS_A", approvers: unique, quorum: CLASS_A_QUORUM };
}

// ── Lifecycle ─────────────────────────────────────────────────────────────────
export async function advancePackState(input: {
  packId: string;
  targetState: PackState;
  approvers: unknown;
  evidence?: string;
}) {
  try {
    const gate = assertClassAGate(input.approvers);
    if (!gate.ok) return { ok: false as const, ...gate };

    const pack = await db.jurisdictionPack.findUnique({ where: { packId: input.packId } });
    if (!pack) return { ok: false as const, error: "PACK_NOT_FOUND" };
    const from = pack.state as PackState;
    const to = input.targetState;
    if (!PACK_STATES.includes(to)) return { ok: false as const, error: "INVALID_STATE", reason: `Unknown state ${to}.` };
    if (!PACK_LIFECYCLE_TRANSITIONS[from].includes(to)) {
      return {
        ok: false as const,
        error: "ILLEGAL_TRANSITION",
        reason: `${from} → ${to} is not a legal pack lifecycle move (legal moves from ${from}: ${PACK_LIFECYCLE_TRANSITIONS[from].join(", ") || "none — terminal"}).`,
      };
    }

    const data: any = { state: to, signedBy: JSON.stringify({ approvers: gate.approvers, provenance: gate.provenance, evidence: input.evidence ?? null, at: nowIso() }) };
    if (to === "JP-4") {
      // Going live: effective immediately unless an explicit date is supplied.
      data.effectiveFrom = pack.effectiveFrom ?? new Date();
    }
    if (to === "JP-5") {
      // Deprecation closes the effectiveness window. §27.3/AS-21: pinned
      // in-flight trades CONTINUE under their pinned version.
      data.effectiveTo = new Date();
    }
    const row = await db.jurisdictionPack.update({ where: { packId: input.packId }, data });
    logger.info("jurisdiction-pack: state advanced", { packId: input.packId, from, to, approvers: gate.approvers });
    return { ok: true as const, pack: row, gate };
  } catch (err) {
    return { ok: false as const, error: "ADVANCE_FAILED", reason: String(err) };
  }
}

// ── AS-21 trade pack pinning ──────────────────────────────────────────────────
export async function pinTradeToPacks(input: {
  ustn: string;
  originCountry: string;
  destinationCountry: string;
  note?: string;
}) {
  try {
    const ustn = String(input.ustn || "").trim();
    if (!ustn) return { ok: false as const, error: "USTN_REQUIRED", reason: "Pinning requires the trade USTN." };
    const existing = await db.tradePackPin.findUnique({ where: { ustn } });
    if (existing) {
      return {
        ok: true as const,
        alreadyPinned: true,
        pin: existing,
        reason: "Trade already pinned — pins are immutable for the life of the trade (AS-21).",
      };
    }
    const originPack = await resolvePackForTrade(input.originCountry);
    const destinationPack = await resolvePackForTrade(input.destinationCountry);
    if (!originPack || !destinationPack) {
      return {
        ok: false as const,
        error: "NO_EFFECTIVE_PACK",
        reason: `No effective jurisdiction pack for ${!originPack ? input.originCountry.toUpperCase() : input.destinationCountry.toUpperCase()} — create and advance a pack (JP-3+) before trading into that jurisdiction.`,
      };
    }
    const pin = await db.tradePackPin.create({
      data: {
        ustn,
        originPackId: originPack.packId,
        destinationPackId: destinationPack.packId,
        originCountry: input.originCountry.toUpperCase(),
        destinationCountry: input.destinationCountry.toUpperCase(),
        note: input.note ?? null,
      },
    });
    logger.info("jurisdiction-pack: trade pinned", { ustn, originPack: originPack.packId, destinationPack: destinationPack.packId });
    return { ok: true as const, pin, originPack: originPack.packId, destinationPack: destinationPack.packId };
  } catch (err) {
    return { ok: false as const, error: "PIN_FAILED", reason: String(err) };
  }
}

export async function resolvePinnedPack(ustn: string) {
  const pin = await db.tradePackPin.findUnique({ where: { ustn } });
  if (!pin) return null;
  const [originPack, destinationPack] = await Promise.all([
    db.jurisdictionPack.findUnique({ where: { packId: pin.originPackId } }),
    db.jurisdictionPack.findUnique({ where: { packId: pin.destinationPackId } }),
  ]);
  return { pin, originPack, destinationPack };
}

// ── GI-06 signature assurance matrix ──────────────────────────────────────────
/** Each pack maps document types to a minimum signature level. Class C
 *  signatures are checked against that matrix at signing and at lock. */
export function checkSignatureAssurance(
  packModules: PackModules,
  documentType: string,
  presentedLevel: SignatureLevel,
): SignatureAssuranceCheck {
  const matrix = (packModules.signature_assurance as Record<string, SignatureLevel> | undefined) ?? undefined;
  const requiredLevel = matrix?.[documentType] ?? "ADVANCED"; // §27.6 default when the pack is silent
  const ok = LEVEL_RANK[presentedLevel] >= LEVEL_RANK[requiredLevel];
  return {
    ok,
    documentType,
    requiredLevel,
    presentedLevel,
    reason: ok
      ? `Presented ${presentedLevel} meets the pack minimum ${requiredLevel} for ${documentType}.`
      : `Presented ${presentedLevel} is below the pack minimum ${requiredLevel} for ${documentType} — the signature assurance matrix (GI-06) rejects it at signing and at lock.`,
  };
}

// ── §27.3 Corridor readiness gate ─────────────────────────────────────────────
export interface ReadinessEvaluationItem {
  id: number;
  key: string;
  description: string;
  status: "PASS" | "FAIL" | "EVIDENCED";
  reason: string;
  evidence?: string | null;
}

export interface CustomsPathCheck {
  ok: boolean;
  origin: { country: string; adapterId: string | null; classification: string | null };
  destination: { country: string; adapterId: string | null; classification: string | null };
  reason: string;
}

/** AS-20 + §27.4: whatever the class (A direct / B gateway / C broker-in-the-loop),
 *  a corridor needs a customs path for BOTH directions. No adapter AND no broker
 *  path ⇒ fail closed with a plain-language reason. */
export function verifyCustomsPathForCorridor(originCountry: string, destinationCountry: string): CustomsPathCheck {
  const check = (c: string) => {
    const direct = getAdapterByJurisdiction(c.toUpperCase());
    // Broker-in-the-loop (Class C) is available wherever SGTX can track a
    // broker-confirmed filing — represented by the CBR capability in the
    // customs-gateway adapter family. Any registered adapter for the country
    // (class A/B/C) satisfies "adapter or broker path".
    return { adapterId: direct?.adapterId ?? null, classification: direct?.classification ?? null };
  };
  const origin = { country: originCountry.toUpperCase(), ...check(originCountry) };
  const destination = { country: destinationCountry.toUpperCase(), ...check(destinationCountry) };
  const missing = [origin, destination].filter((s) => !s.adapterId);
  const ok = missing.length === 0;
  return {
    ok,
    origin,
    destination,
    reason: ok
      ? `Customs path present both directions (${origin.adapterId} ${origin.classification}; ${destination.adapterId} ${destination.classification}).`
      : `Fail closed (AS-20): no customs adapter and no broker-in-the-loop path for ${missing.map((m) => m.country).join(" and ")}. Trades on this corridor cannot proceed until a Class A, B or C path exists — the Governor returns this plain-language reason and nothing is auto-faked.`,
  };
}

export interface CorridorReadinessResult {
  ok: boolean;
  corridorId: string;
  originPack: string;
  destinationPack: string;
  mode: CorridorMode;
  items: ReadinessEvaluationItem[];
  customsPath: CustomsPathCheck;
  failedItems: number;
  reason: string;
}

export async function evaluateCorridorReadiness(input: {
  originPackId: string;
  destinationPackId: string;
  mode: CorridorMode;
  commodityClasses?: string[];
}) {
  const originPack = await db.jurisdictionPack.findUnique({ where: { packId: input.originPackId } });
  const destinationPack = await db.jurisdictionPack.findUnique({ where: { packId: input.destinationPackId } });
  if (!originPack || !destinationPack) {
    return { ok: false as const, error: "PACK_NOT_FOUND", reason: "Both origin and destination packs must exist." };
  }
  const corridorId = `${originPack.country}-${destinationPack.country}-${input.mode}${input.commodityClasses?.length ? "-" + input.commodityClasses.join("+").toUpperCase() : ""}`;

  // Item 1 — packs at JP-3+ (§27.3 #1)
  const stateRank: Record<string, number> = { "JP-0": 0, "JP-1": 1, "JP-2": 2, "JP-3": 3, "JP-4": 4, "JP-5": 5 };
  const packsReady =
    stateRank[originPack.state] >= 3 && stateRank[destinationPack.state] >= 3 && originPack.state !== "JP-5" && destinationPack.state !== "JP-5";

  // Item 5 — customs adapter or broker path both directions (AS-20)
  const customsPath = verifyCustomsPathForCorridor(originPack.country, destinationPack.country);

  // Items 2-4, 6-14 — evidence-backed. The stored readiness items (from a
  // previous evaluate/activate call) carry the evidence strings; anything
  // unevidenced FAILS. Presence is checked — content is never faked.
  const prior = await db.corridorActivation.findUnique({ where: { corridorId } });
  const priorItems: Record<string, string> = prior ? JSON.parse(prior.readinessItems || "{}") : {};

  const items: ReadinessEvaluationItem[] = CORRIDOR_READINESS_ITEMS.map((spec) => {
    if (spec.key === "packs_jp3") {
      return {
        id: spec.id,
        key: spec.key,
        description: spec.description,
        status: packsReady ? "PASS" : "FAIL",
        reason: packsReady
          ? `Origin ${originPack.packId} (${originPack.state}) and destination ${destinationPack.packId} (${destinationPack.state}) at JP-3 or higher.`
          : `Origin ${originPack.packId} (${originPack.state}) / destination ${destinationPack.packId} (${destinationPack.state}) — both must be JP-3+ (not deprecated).`,
      };
    }
    if (spec.key === "customs_adapter") {
      return {
        id: spec.id,
        key: spec.key,
        description: spec.description,
        status: customsPath.ok ? "PASS" : "FAIL",
        reason: customsPath.reason,
      };
    }
    const evidence = priorItems[spec.key];
    return {
      id: spec.id,
      key: spec.key,
      description: spec.description,
      status: evidence ? "EVIDENCED" : "FAIL",
      reason: evidence ? `${spec.evidenceRequired}: ${evidence}` : `${spec.evidenceRequired} not on file — corridor cannot activate.`,
      evidence: evidence ?? null,
    };
  });

  const failedItems = items.filter((i) => i.status === "FAIL").length;
  const ok = failedItems === 0;
  return {
    ok,
    corridorId,
    originPack: originPack.packId,
    destinationPack: destinationPack.packId,
    mode: input.mode,
    items,
    customsPath,
    failedItems,
    reason: ok
      ? `Corridor ${corridorId}: all 14 readiness items evidenced — eligible for activation.`
      : `Corridor ${corridorId}: ${failedItems} of 14 readiness items not yet evidenced. Activation is refused until every item has evidence (gate-driven, not opinion).`,
  } satisfies CorridorReadinessResult;
}

export async function recordReadinessEvidence(input: {
  corridorId: string;
  originPackId: string;
  destinationPackId: string;
  mode: CorridorMode;
  itemKey: string;
  evidence: string;
}) {
  try {
    const spec = CORRIDOR_READINESS_ITEMS.find((i) => i.key === input.itemKey);
    if (!spec) return { ok: false as const, error: "UNKNOWN_ITEM", reason: `Unknown readiness item ${input.itemKey}.` };
    const evidence = String(input.evidence || "").trim();
    if (evidence.length < 4) return { ok: false as const, error: "EVIDENCE_REQUIRED", reason: "Evidence reference must name the artefact (report id, letter id, runbook id…)." };
    const prior = await db.corridorActivation.findUnique({ where: { corridorId: input.corridorId } });
    const items: Record<string, string> = prior ? JSON.parse(prior.readinessItems || "{}") : {};
    items[input.itemKey] = evidence;
    const data = {
      corridorId: input.corridorId,
      originPack: input.originPackId,
      destinationPack: input.destinationPackId,
      mode: input.mode,
      readinessItems: JSON.stringify(items),
    };
    const row = prior ? await db.corridorActivation.update({ where: { corridorId: input.corridorId }, data }) : await db.corridorActivation.create({ data });
    return { ok: true as const, row };
  } catch (err) {
    return { ok: false as const, error: "EVIDENCE_FAILED", reason: String(err) };
  }
}

export async function activateCorridor(input: {
  originPackId: string;
  destinationPackId: string;
  mode: CorridorMode;
  commodityClasses?: string[];
  approvers: unknown;
}) {
  try {
    // Authorization BEFORE evaluation — unauthorized callers never trigger the
    // (heavier) readiness evaluation, and quorum failures are unambiguous.
    const gate = assertClassAGate(input.approvers);
    if (!gate.ok) return { ok: false as const, ...gate };
    const evaluation = await evaluateCorridorReadiness(input);
    if (!("corridorId" in evaluation)) return evaluation;
    if (!evaluation.ok) {
      return { ok: false as const, error: "READINESS_GATE_FAILED", failedItems: evaluation.failedItems, items: evaluation.items, reason: evaluation.reason };
    }
    const row = await db.corridorActivation.update({
      where: { corridorId: evaluation.corridorId },
      data: {
        commodityClasses: JSON.stringify(input.commodityClasses ?? []),
        gateResults: JSON.stringify({ items: evaluation.items, provenance: "SIMULATED_CLASS_A", approvers: gate.approvers, at: nowIso() }),
        state: "ACTIVE",
        activatedAt: new Date(),
        activatedBy: JSON.stringify(gate.approvers),
      },
    });
    logger.info("jurisdiction-pack: corridor activated", { corridorId: evaluation.corridorId, approvers: gate.approvers });
    return { ok: true as const, corridor: row, evaluation, gate };
  } catch (err) {
    return { ok: false as const, error: "ACTIVATE_FAILED", reason: String(err) };
  }
}

export async function listCorridors(state?: string) {
  try {
    const where: any = state ? { state } : {};
    return await db.corridorActivation.findMany({ where, orderBy: { createdAt: "desc" } });
  } catch {
    return [];
  }
}

// ── v21.3 §36.1 / AT-J-06 — Landlocked transit-dossier gate ───────────────────
// "A landlocked country needs a transit jurisdiction dossier for sea
// carriage": a route that crosses a landlocked country without that
// country's pack at the required maturity FAILS CLOSED with the missing
// pack named.
export const LANDLOCKED_COUNTRIES: readonly string[] = [
  // Africa (16)
  "BW", "BF", "BI", "CF", "TD", "ER", "SZ", "ET", "LS", "MW", "ML", "NE", "RW", "SS", "SD", "UG", "ZM", "ZW",
  // Asia (12)
  "AF", "AM", "AZ", "BT", "KZ", "KG", "LA", "MN", "NP", "KP", "UZ", "XK",
  // Europe (12)
  "AT", "BY", "CZ", "HU", "LI", "LU", "MD", "MK", "SM", "RS", "SK", "CH",
  // South America (2)
  "BO", "PY",
  // Special (per §36.10)
  "VA",
];

export interface LandlockedTransitCheck {
  ok: boolean;
  blocked: boolean;
  reason: string;
  missingPacks: string[];
}

/**
 * AT-J-06 — sea carriage through a landlocked country requires that
 * country's transit dossier (a JurisdictionPack with a transit module at the
 * required maturity). Any landlocked country on the route without a pack at
 * `minStateRank` (default JP-3) blocks the route plan.
 */
export async function checkLandlockedTransitRule(input: {
  routeCountries: string[];
  mode: "OCEAN" | "RORO" | "AIR" | "ROAD" | "RAIL";
  minStateRank?: number;
}): Promise<LandlockedTransitCheck> {
  const stateRank: Record<string, number> = { "JP-0": 0, "JP-1": 1, "JP-2": 2, "JP-3": 3, "JP-4": 4, "JP-5": 5 };
  const minRank = input.minStateRank ?? 3;
  const seaMode = input.mode === "OCEAN" || input.mode === "RORO";
  const missingPacks: string[] = [];
  const reasons: string[] = [];
  for (const c of input.routeCountries.map((x) => x.toUpperCase())) {
    if (!LANDLOCKED_COUNTRIES.includes(c)) continue;
    if (seaMode) {
      // Sea route through a landlocked country — always suspicious; require
      // the transit dossier explicitly.
      const pack = await db.jurisdictionPack.findFirst({ where: { country: c }, orderBy: { version: "desc" } });
      if (!pack || (stateRank[pack.state] ?? 0) < minRank) {
        missingPacks.push(`JP-${c}`);
        reasons.push(`${c} is landlocked — sea carriage requires its transit jurisdiction dossier (pack at JP-${minRank}+; found ${pack ? pack.state : "no pack"}).`);
      }
    } else {
      // Land modes may cross landlocked countries, but §35.1 "Transit is a
      // jurisdiction role" still requires the transit module.
      const pack = await db.jurisdictionPack.findFirst({ where: { country: c }, orderBy: { version: "desc" } });
      if (!pack) {
        missingPacks.push(`JP-${c}`);
        reasons.push(`${c} is on the route with no jurisdiction pack — the transit module (permits, guarantees, declarations, sanctions, local rules) cannot be resolved.`);
      }
    }
  }
  const blocked = missingPacks.length > 0;
  return {
    ok: !blocked,
    blocked,
    reason: blocked ? reasons.join(" ") : "No landlocked transit gap on this route.",
    missingPacks,
  };
}

// ── v21.3 §34.3 / AT-J-04 — Payment perimeter-opinion gate ────────────────────
// "The payments, banking, tax and settlement law of each jurisdiction
// involved must be checked before any payment, settlement or banking content
// is activated for a corridor." A pack whose banking_payments module carries
// activation content WITHOUT a recorded perimeter opinion fails closed.
export interface PaymentPerimeterCheck {
  ok: boolean;
  reason: string;
  hasOpinion: boolean;
  hasBankingContent: boolean;
}

export async function checkPaymentPerimeterOpinion(packId: string): Promise<PaymentPerimeterCheck> {
  const pack = await db.jurisdictionPack.findUnique({ where: { packId } });
  if (!pack) {
    return { ok: false, reason: `Pack ${packId} not found.`, hasOpinion: false, hasBankingContent: false };
  }
  let modules: any = {};
  try { modules = JSON.parse(pack.modules || "{}"); } catch { /* empty */ }
  const banking = modules.banking_payments || {};
  const content = (banking.content ?? banking) as Record<string, unknown>;
  const opinion = content.perimeterOpinion ?? (content.banking_and_payments as any)?.perimeterOpinion;
  const hasBankingContent = Object.keys(content).some(
    (k) => !["status", "description", "provenance", "dossierFieldSchema"].includes(k) &&
      content[k] && typeof content[k] === "object" && Object.keys(content[k] as object).length > 0 &&
      (content[k] as any).status !== "to_populate",
  );
  if (!hasBankingContent) {
    return { ok: true, reason: `Pack ${packId} carries no activatable banking content — perimeter opinion not yet required.`, hasOpinion: !!opinion, hasBankingContent: false };
  }
  if (!opinion || String(opinion).startsWith("Not verified") || String(opinion) === "to_populate") {
    return {
      ok: false,
      reason: `Pack ${packId} carries banking/payment content but NO payment-initiation perimeter opinion (§27.5 / §34.3). Activation of any payment, settlement or banking station for this jurisdiction is refused until counsel records the opinion.`,
      hasOpinion: false,
      hasBankingContent: true,
    };
  }
  return { ok: true, reason: `Perimeter opinion on file for ${packId}.`, hasOpinion: true, hasBankingContent: true };
}

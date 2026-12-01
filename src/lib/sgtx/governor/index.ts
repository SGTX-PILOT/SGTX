// SGTX Governor Service (Blueprint Part 1.1-1.8)
// Simulates the Rust+Axum Governor in TypeScript:
// - OPA (Rego) policy evaluation → business rules, RBAC, dual-mode
// - WasmEdge constitutional modules → fee bounds, jurisdiction, incoterms, dual_mode
// - AI consult (A1-A3) via the AI Orchestrator
// - Decision Merger → final verdict
// - Loom hash chain (SHA256-linked, tamper-evident)
// - Ed25519 signing (simulated with SHA256)
// - Tenant message generation (AI)

import { db } from "@/lib/db";
import { createHash } from "crypto";
import { runAI } from "@/lib/sgtx/ai/orchestrator";
import { signWithPlatformKeySync } from "@/lib/sgtx/crypto/platform-key";
import { logger } from "@/lib/sgtx/logger";
import { appendGovernorDecision, getChainTip } from "@/lib/sgtx/governor/loom";

// ============ Types ============
export type Verdict = "ALLOW" | "DENY" | "CONDITIONAL";

export interface GovernorRequest {
  action: string; // contract.sign | trade.create | fee.collect | ...
  actorGtid?: string;
  actorEmployeeId?: string;
  traderMode?: string; // BUY | SELL | DUAL
  resourceUstn?: string;
  payload?: any;
}

export interface GovernorCondition {
  condition_id: string;
  label: string;
  status: "unmet" | "met";
  action_url?: string;
}

export interface GovernorResponse {
  decisionId: string;
  verdict: Verdict;
  conditions: GovernorCondition[];
  tenantMessage?: string;
  loomHash: string;
  previousHash: string | null;
  signature: string;
  moduleVersions: Record<string, string>;
  aiConfidence?: number;
  /**
   * AI CONSULT advisory suggestion (Part 1.4 — AI Authority Ladder).
   * Populated AFTER the WasmEdge/OPA modules run and BEFORE the decision merger.
   * ADVISORY ONLY — never overrides a deterministic DENY; can only ADD conditions.
   * If AI says DENY but WasmEdge says ALLOW, final verdict becomes CONDITIONAL.
   * Undefined when the AI call fails or times out (50ms hard timeout).
   */
  aiSuggestion?: DecisionSuggestion;
  createdAt: string;
}

/**
 * Structured AI advisory suggestion returned by the AI CONSULT step in the
 * Governor pipeline (Blueprint Part 1.4). The AI runs AFTER WasmEdge/OPA
 * modules and BEFORE the decision merger. Its output is ADVISORY ONLY:
 *
 *   • It NEVER overrides a WasmEdge DENY or OPA DENY.
 *   • It can only ADD conditions (never remove them).
 *   • If AI says DENY but WasmEdge says ALLOW, the final verdict is
 *     CONDITIONAL (not DENY) with the AI's conditions added.
 *   • A5 prohibition is unchanged: AI can never autonomously execute.
 */
export interface DecisionSuggestion {
  recommendation: "ALLOW" | "CONDITIONAL" | "DENY";
  confidence: number; // 0-1
  reasoning: string;
  conditions: string[];
}

// ============ Constitutional Modules (Part 1.3 WasmEdge simulation) ============
// Each module returns a verdict; the Governor merges them.

const MODULE_VERSIONS = {
  constitutional_rules: "v1.0.0-immutable",
  jurisdiction_matrix: "v2026.06.17-ria",
  incoterms_engine: "v2020-incoterms",
  fee_gate: "v1.0.0-immutable",
  distressed_country_gate: "v2026.06.17-ria",
  dual_mode_gate: "v1.0.0-immutable",
  reserve_rules: "v1.0.0-immutable",
};

// 1.3.2 constitutional_rules.wasm — fee bounds, A5 prohibition, multisig
function constitutionalRules(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  const conditions: GovernorCondition[] = [];
  // Fee bounds check — CONSTITUTIONAL floor 0.03% / ceiling 1.50% of CFB
  // (fee-engine/constants.ts RATE_FLOOR / RATE_CEILING; Workflow PDF Part C
  // Fee model). No special rate or AI recommendation may exceed these.
  if (input.feeRate != null) {
    if (input.feeRate < 0.0003 || input.feeRate > 0.015) {
      return { verdict: "DENY", conditions: [{ condition_id: "fee_out_of_bounds", label: `Fee rate ${(input.feeRate * 100).toFixed(3)}% violates constitutional bounds (0.03%-1.50% of CFB)`, status: "unmet" }] };
    }
  }
  // A5 prohibition — no autonomous execution
  if (input.autonomous === true) {
    return { verdict: "DENY", conditions: [{ condition_id: "a5_violation", label: "A5 FORBIDDEN: Autonomous execution blocked at WASM compile time.", status: "unmet" }] };
  }
  return { verdict: "ALLOW", conditions };
}

// 1.3.2 jurisdiction_matrix.wasm — strictest rule among parties
// FAIL-CLOSED: any party country NOT found in the Jurisdiction table returns
// CONDITIONAL with a `jurisdiction_unrated_{cc}` condition requiring manual
// compliance review. Only countries explicitly seeded as FULL/STANDARD pass
// cleanly to ALLOW. (Fixes prior audit finding M-021 / AUDIT-3 #10.)
//
// ROOT-CAUSE FIX (2026-11-18): the 50ms hard timeout (MODULE_TIMEOUT_MS) was
// designed for pure in-memory WASM, but findUnique-per-country is real DB I/O
// (up to 4 round-trips) that can exceed 50ms under load → spurious DENY. The
// Jurisdiction table is reference data (country ratings rarely change), so we
// cache it in-memory with a 5-minute TTL. First call hydrates the cache in a
// single findMany; subsequent calls are O(1) Map lookups (<1ms), keeping the
// module safely within the constitutional 50ms budget.
//
// DEEPER ROOT CAUSE (2026-11-19): module-level `let` state is NOT shared
// across Next.js dev (Turbopack) route bundles — each compiled route gets its
// own module instance, so the instrumentation-hook pre-warm populated a
// different cache than the one the route reads → the route's FIRST call still
// hydrated inside the 50ms window → spurious DENY on first request only.
// FIX: store the cache on `globalThis` (the same singleton pattern used for
// the Prisma client in src/lib/db.ts) so every module instance — the
// instrumentation hook, every API route, and the dev proxy — shares ONE cache.
const JUR_CACHE_TTL_MS = 5 * 60 * 1000;
const globalForJur = globalThis as unknown as {
  __sgtxJurCache?: Map<string, { tier: string }> | null;
  __sgtxJurCacheAt?: number;
  __sgtxJurCacheRefresh?: Promise<void> | null;
};
async function hydrateJurisdictionCache(): Promise<Map<string, { tier: string }>> {
  const rows = await db.jurisdiction.findMany({ select: { countryCode: true, tier: true } });
  const map = new Map(rows.map((r) => [r.countryCode, { tier: r.tier }]));
  globalForJur.__sgtxJurCache = map;
  globalForJur.__sgtxJurCacheAt = Date.now();
  return map;
}
/**
 * Stale-while-revalidate cache read. After the boot pre-warm this NEVER blocks
 * on DB inside the 50ms constitutional window:
 *  - hot  → returned immediately (O(1)).
 *  - stale→ returned immediately; refresh kicked off in the background.
 *  - cold → synchronous hydrate (only possible if the boot pre-warm failed).
 */
async function getJurisdictionCache(): Promise<Map<string, { tier: string }>> {
  const cached = globalForJur.__sgtxJurCache;
  if (cached) {
    const age = Date.now() - (globalForJur.__sgtxJurCacheAt || 0);
    if (age >= JUR_CACHE_TTL_MS && !globalForJur.__sgtxJurCacheRefresh) {
      globalForJur.__sgtxJurCacheRefresh = hydrateJurisdictionCache()
        .catch(() => {})
        .finally(() => {
          globalForJur.__sgtxJurCacheRefresh = null;
        });
    }
    return cached;
  }
  return hydrateJurisdictionCache();
}
/** Pre-warm the jurisdiction cache at server boot so the first Governor call
 *  does not hydrate inside the 50ms constitutional timeout. Fire-and-forget. */
export async function warmJurisdictionCache(): Promise<number> {
  try {
    const c = await getJurisdictionCache();
    return c.size;
  } catch {
    return 0;
  }
}
async function jurisdictionMatrix(input: any): Promise<{ verdict: Verdict; conditions: GovernorCondition[] }> {
  const countries = [input.buyerCountry, input.sellerCountry, input.logisticsCountry, input.financierCountry].filter(Boolean);
  const conditions: GovernorCondition[] = [];
  let strictestTier = "FULL";
  const tierRank = { FULL: 0, STANDARD: 1, LIMITED: 2, RESTRICTED: 3, BLOCKED: 4 };

  const cache = await getJurisdictionCache();
  for (const cc of countries) {
    const jur = cache.get(cc) || null;
    if (!jur) {
      // Unknown / un-seeded jurisdiction → FAIL-CLOSED.
      // Do NOT silently ALLOW. Require manual compliance review.
      conditions.push({
        condition_id: `jurisdiction_unrated_${cc}`,
        label: `Jurisdiction ${cc} is not rated — manual compliance review required.`,
        status: "unmet",
        action_url: "/compliance",
      });
      // Treat unknown as strictly more restrictive than FULL so a downstream
      // ALLOW verdict is impossible without resolving the unrated condition.
      strictestTier = "LIMITED";
      continue;
    }
    if ((tierRank as any)[jur.tier] > (tierRank as any)[strictestTier]) strictestTier = jur.tier;
    if (jur.tier === "BLOCKED") {
      return { verdict: "DENY", conditions: [{ condition_id: "blocked_jurisdiction", label: `Jurisdiction ${cc} is BLOCKED — trade cannot proceed.`, status: "unmet" }] };
    }
    if (jur.tier === "RESTRICTED") {
      conditions.push({ condition_id: `restricted_${cc}`, label: `Jurisdiction ${cc} is RESTRICTED — enhanced due diligence required.`, status: "unmet", action_url: "/compliance" });
    }
    if (jur.tier === "LIMITED") {
      conditions.push({ condition_id: `limited_${cc}`, label: `Jurisdiction ${cc} is LIMITED — pre-approved corridors only.`, status: "unmet" });
    }
  }

  if (strictestTier === "RESTRICTED" || strictestTier === "LIMITED") {
    return { verdict: "CONDITIONAL", conditions };
  }
  return { verdict: "ALLOW", conditions };
}

// 1.3.2 incoterms_engine.wasm — validates logistics cost entries match incoterm
function incotermsEngine(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  if (!input.incoterm || !input.logisticsCosts) return { verdict: "ALLOW", conditions: [] };
  const costs = input.logisticsCosts;
  // FOB: buyer pays freight after loading; seller shouldn't include sea freight
  if (input.incoterm === "FOB" && costs.oceanFreight && costs.oceanFreightPaidBy === "seller") {
    return { verdict: "DENY", conditions: [{ condition_id: "incoterm_mismatch", label: "FOB incoterm mismatch: seller cannot pay ocean freight.", status: "unmet" }] };
  }
  // EXW: buyer handles all logistics; seller shouldn't include any transport
  if (input.incoterm === "EXW" && (costs.trucking || costs.oceanFreight)) {
    return { verdict: "CONDITIONAL", conditions: [{ condition_id: "exw_mismatch", label: "EXW incoterm: seller should not include transport costs.", status: "unmet" }] };
  }
  return { verdict: "ALLOW", conditions: [] };
}

// 1.3.2 fee_gate.wasm — validates gross-up, split instructions
function feeGate(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  if (input.tradeValue && input.feeAmount) {
    const expectedFee = input.tradeValue * 0.015; // 1.5%
    if (Math.abs(input.feeAmount - expectedFee) > 0.01) {
      return { verdict: "DENY", conditions: [{ condition_id: "fee_mismatch", label: `Fee amount ${input.feeAmount} does not match 1.5% of trade value (${expectedFee}).`, status: "unmet" }] };
    }
  }
  return { verdict: "ALLOW", conditions: [] };
}

// 1.3.2 dual_mode_gate.wasm — prevents buyer acting as seller and vice versa
function dualModeGate(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  if (!input.traderMode || !input.action) return { verdict: "ALLOW", conditions: [] };
  const sellerActions = [
    "quote.submit",
    "exw.lock",
    "packing.lock",
    "logistics.addenda.sign",
    // P0 Core Integrity — seller-only logistics actions
    "logistics.quote.create",
    "logistics.quote.select",
    "logistics.fallback.activate",
  ];
  const buyerActions = ["trade.request.create", "quote.accept", "settlement.approve"];
  if (input.traderMode === "BUY" && sellerActions.includes(input.action)) {
    return { verdict: "DENY", conditions: [{ condition_id: "wrong_mode", label: `You are in Buyer mode. Action "${input.action}" requires Seller mode.`, status: "unmet", action_url: "/switch-mode" }] };
  }
  if (input.traderMode === "SELL" && buyerActions.includes(input.action)) {
    return { verdict: "DENY", conditions: [{ condition_id: "wrong_mode", label: `You are in Seller mode. Action "${input.action}" requires Buyer mode.`, status: "unmet", action_url: "/switch-mode" }] };
  }
  return { verdict: "ALLOW", conditions: [] };
}

// 1.3.6 reserve_rules.wasm — reserve composition (50% USD, 25% EUR, ≥15% gold, ≤10% other, ≥110% backing)
function reserveRules(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  if (input.reserveComposition) {
    const r = input.reserveComposition;
    if (r.usd !== 50 || r.eur !== 25 || r.gold < 15 || r.other > 10) {
      return { verdict: "DENY", conditions: [{ condition_id: "reserve_violation", label: "Reserve composition violates constitution (50% USD, 25% EUR, ≥15% gold, ≤10% other).", status: "unmet" }] };
    }
    if (r.backingRatio < 1.10) {
      return { verdict: "DENY", conditions: [{ condition_id: "insufficient_reserves", label: `Insufficient reserves (${(r.backingRatio * 100).toFixed(0)}% < 110% backing).`, status: "unmet" }] };
    }
  }
  return { verdict: "ALLOW", conditions: [] };
}

// 1.3.2 distressed_country_gate.wasm — applies country-specific factor to distressed cargo fee (1.5% × factor)
async function distressedCountryGate(input: any): Promise<{ verdict: Verdict; conditions: GovernorCondition[] }> {
  if (!input.isDistressed || !input.destCountry) return { verdict: "ALLOW", conditions: [] };
  const jur = await db.jurisdiction.findUnique({ where: { countryCode: input.destCountry } });
  if (!jur) return { verdict: "ALLOW", conditions: [] };
  // Distressed fee factor by tier: FULL=1.0, STANDARD=1.2, LIMITED=1.5, RESTRICTED=2.0, BLOCKED=DENY
  const factors: Record<string, number> = { FULL: 1.0, STANDARD: 1.2, LIMITED: 1.5, RESTRICTED: 2.0 };
  if (jur.tier === "BLOCKED") {
    return { verdict: "DENY", conditions: [{ condition_id: "distressed_blocked", label: `Distressed cargo cannot be sold to BLOCKED jurisdiction ${input.destCountry}.`, status: "unmet" }] };
  }
  const factor = factors[jur.tier] || 1.0;
  if (factor > 1.0) {
    return { verdict: "CONDITIONAL", conditions: [{ condition_id: "distressed_factor", label: `Distressed cargo fee factor ${factor}x applied for ${jur.tier} jurisdiction ${input.destCountry}.`, status: "unmet" }] };
  }
  return { verdict: "ALLOW", conditions: [] };
}

// ============ OPA Policy Engine (Part 1.2 simulation) ============
// Evaluates RBAC, permissions, data scopes, dual-mode context, reserve composition (Part 1.2 reserve.rego)
function opaEvaluate(input: any): { verdict: Verdict; conditions: GovernorCondition[] } {
  const conditions: GovernorCondition[] = [];
  // Permission check (simplified RBAC)
  const actionPerms: Record<string, string[]> = {
    "contract.sign": ["OWNER", "ADMIN", "OPERATOR"],
    "trade.create": ["OWNER", "ADMIN", "OPERATOR"],
    "fee.collect": ["OWNER", "ADMIN"],
    "financing.request": ["OWNER", "ADMIN"],
    "dispute.file": ["OWNER", "ADMIN", "OPERATOR"],
    "settlement.approve": ["OWNER", "ADMIN"],
  };
  const requiredRoles = actionPerms[input.action] || [];
  if (requiredRoles.length > 0 && input.actorRole && !requiredRoles.includes(input.actorRole)) {
    return { verdict: "DENY", conditions: [{ condition_id: "insufficient_role", label: `Role "${input.actorRole}" lacks permission for "${input.action}". Required: ${requiredRoles.join(" or ")}.`, status: "unmet" }] };
  }
  // Readiness check (Part 2.8.8) — trade.create requires score ≥70%
  if (input.action === "trade.create" && input.readinessScore != null && input.readinessScore < 70) {
    conditions.push({ condition_id: "readiness_below_threshold", label: `Trade readiness score ${input.readinessScore}% is below required 70%.`, status: "unmet", action_url: "/admin/readiness" });
    return { verdict: "CONDITIONAL", conditions };
  }
  // Part 1.2 reserve.rego — minimum backing ratio ≥110%; freeze new trades if below
  // Only applies to actions that create or settle obligations (trade.create, financing.request, settlement.approve)
  const reserveActions = ["trade.create", "financing.request", "settlement.approve"];
  if (reserveActions.includes(input.action) && input.reserveRatio != null) {
    if (input.reserveRatio < 1.1) {
      conditions.push({
        condition_id: "reserve_below_110",
        label: `Reserve backing ratio ${(input.reserveRatio * 100).toFixed(0)}% is below the constitutional 110% minimum. New trades are frozen and CBE has been alerted.`,
        status: "unmet",
        action_url: "/admin/reserve",
      });
      return { verdict: "DENY", conditions };
    }
    if (input.quarterlyAttestation === false) {
      conditions.push({
        condition_id: "quarterly_attestation_missing",
        label: "Quarterly reserve attestation by external auditor (Big Four) is required.",
        status: "unmet",
        action_url: "/admin/reserve",
      });
      return { verdict: "CONDITIONAL", conditions };
    }
  }
  return { verdict: "ALLOW", conditions };
}

// ============ Loom Hash Chain (Part 1.6) ============
function sha256(data: string): string {
  return "sha256:" + createHash("sha256").update(data).digest("hex");
}

async function getPreviousLoomHash(): Promise<string | null> {
  // DEPRECATED (L-4 remediation): retained for compatibility; delegates to the
  // canonical chain-tip reader. New code must use getChainTip()/appendGovernorDecision().
  const tip = await getChainTip();
  return tip?.loomHash || null;
}

function signEd25519(decisionJson: string): string {
  // Real platform key signature (HMAC-SHA256 with platform key — not forgeable)
  return signWithPlatformKeySync(decisionJson);
}

// ============ Tenant Message Generation (Part 1.5) ============
async function generateTenantMessage(action: string, verdict: Verdict, conditions: GovernorCondition[], actorGtid?: string): Promise<string> {
  const condLabels = conditions.map((c) => c.label);
  const result = await runAI({
    agent_name: "tenant_message_generator",
    authority_level: "A1",
    system_prompt: "You are the SGTX Governor Message Generator. Write a 2-3 sentence plain-language message explaining why an action was blocked or made conditional. Never expose OPA rule IDs, WasmEdge codes, or Loom hashes. Be empathetic and actionable. Mention the specific conditions to resolve. Non-marketplace: never suggest alternative counterparties.",
    user_prompt: `Action attempted: ${action}\nVerdict: ${verdict}\nConditions: ${condLabels.join("; ")}\nActor: ${actorGtid || "unknown"}\n\nWrite the tenant message.`,
    max_tokens: 120,
    temperature: 0.4,
  });
  return result.content;
}

// ============ AI CONSULT — Decision Suggestion (Part 1.4 AI Authority Ladder) ============
// Runs AFTER the WasmEdge/OPA modules complete and BEFORE the Decision Merger.
// The AI reviews the action + payload + per-module verdicts and returns a
// structured DecisionSuggestion. The output is ADVISORY ONLY:
//   • It NEVER overrides a WasmEdge DENY or OPA DENY.
//   • It can only ADD conditions (never remove them).
//   • If AI says DENY but WasmEdge says ALLOW, final verdict becomes CONDITIONAL.
//   • A5 prohibition is unchanged: AI can never autonomously execute.
//
// Caller is responsible for enforcing the 50ms hard timeout (via withTimeout).
// On any failure (timeout, parse error, exception), the helper returns a neutral
// ALLOW suggestion so the Governor proceeds with the deterministic verdict only.
async function getGovernorDecisionSuggestion(input: {
  action: string;
  actorGtid?: string;
  payload?: any;
  moduleResults: { verdict: Verdict; conditions: GovernorCondition[] }[];
}): Promise<DecisionSuggestion> {
  const result = await runAI({
    agent_name: "governor_decision_advisor",
    authority_level: "A1",
    system_prompt:
      "You are the SGTX Governor AI Decision Advisor (advisory only — Part 1.4). Analyze the action, payload, and the per-module verdicts, and return a STRICT JSON object with this exact shape: " +
      '{"recommendation":"ALLOW"|"CONDITIONAL"|"DENY","confidence":0.0-1.0,"reasoning":"short string","conditions":["string",...]}. ' +
      "Do not include markdown, prose, or any text outside the JSON. " +
      "You are ADVISORY ONLY — you can never override a DENY from WasmEdge/OPA. You can only suggest additional conditions. " +
      "Non-marketplace: never suggest alternative counterparties, providers, or routes.",
    user_prompt: JSON.stringify({
      action: input.action,
      actorGtid: input.actorGtid,
      payload: input.payload,
      moduleVerdicts: input.moduleResults.map((r, i) => ({
        moduleIndex: i,
        verdict: r.verdict,
        conditions: r.conditions.map((c) => c.label),
      })),
    }),
    max_tokens: 200,
    temperature: 0.2,
  });

  // Parse the JSON content. Be defensive — the AI may wrap in markdown or
  // return malformed output. On any parse failure, return a neutral ALLOW.
  try {
    const raw = (result.content || "").trim();
    // Strip markdown code fences if present.
    const jsonStart = raw.indexOf("{");
    const jsonEnd = raw.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd === -1 || jsonEnd < jsonStart) {
      return neutralSuggestion("AI advisory parse failed — no JSON object found.");
    }
    const slice = raw.slice(jsonStart, jsonEnd + 1);
    const parsed = JSON.parse(slice);
    const recommendation = (["ALLOW", "CONDITIONAL", "DENY"].includes(parsed?.recommendation)
      ? parsed.recommendation
      : "ALLOW") as DecisionSuggestion["recommendation"];
    const confidence =
      typeof parsed?.confidence === "number"
        ? Math.max(0, Math.min(1, parsed.confidence))
        : 0.5;
    const reasoning =
      typeof parsed?.reasoning === "string" ? parsed.reasoning.slice(0, 500) : "";
    const conditions = Array.isArray(parsed?.conditions)
      ? parsed.conditions.filter((c: any) => typeof c === "string").slice(0, 20)
      : [];
    return { recommendation, confidence, reasoning, conditions };
  } catch {
    return neutralSuggestion("AI advisory parse failed — JSON malformed.");
  }
}

function neutralSuggestion(reason: string): DecisionSuggestion {
  return {
    recommendation: "ALLOW",
    confidence: 0.5,
    reasoning: reason,
    conditions: [],
  };
}

// ============ Main Governor Decision Pipeline ============
export async function governorDecide(req: GovernorRequest): Promise<GovernorResponse> {
  const { action, actorGtid, actorEmployeeId, traderMode, resourceUstn, payload } = req;

  // Gather context
  let buyerCountry: string | undefined, sellerCountry: string | undefined;
  let actorRole: string | undefined, readinessScore: number | undefined;
  if (actorGtid) {
    const tenant = await db.tenant.findUnique({ where: { gtid: actorGtid } });
    if (tenant) {
      actorRole = "OWNER"; // simplified
      if (action.includes("buyer") || traderMode === "BUY") buyerCountry = tenant.country;
      if (action.includes("seller") || traderMode === "SELL") sellerCountry = tenant.country;
      const readiness = await db.tradeReadiness.findUnique({ where: { tenantGtid: actorGtid } });
      if (readiness) readinessScore = readiness.score;
    }
  }
  if (resourceUstn) {
    const trade = await db.trade.findUnique({ where: { ustn: resourceUstn }, include: { buyer: true, seller: true } });
    if (trade) {
      buyerCountry = trade.buyer?.country;
      sellerCountry = trade.seller?.country;
    }
  }

  const moduleInput = {
    action, actorGtid, traderMode, buyerCountry, sellerCountry,
    incoterm: payload?.incoterm, logisticsCosts: payload?.logisticsCosts,
    tradeValue: payload?.tradeValue, feeAmount: payload?.feeAmount, feeRate: payload?.feeRate,
    reserveComposition: payload?.reserveComposition, autonomous: payload?.autonomous,
    reserveRatio: payload?.reserveRatio, quarterlyAttestation: payload?.quarterlyAttestation,
    actorRole, readinessScore,
  };

  // Run all constitutional modules + OPA with 50ms hard timeout (blueprint 1.3.4)
  // Modules exceeding timeout are treated as DENY + constitutional violation logged
  const MODULE_TIMEOUT_MS = 50;
  function withTimeout<T>(promise: Promise<T>, moduleName: string): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(`Constitutional module ${moduleName} exceeded ${MODULE_TIMEOUT_MS}ms hard timeout — treated as DENY`)), MODULE_TIMEOUT_MS)
      ),
    ]);
  }

  const modulePromises = [
    { name: "constitutional_rules.wasm", fn: () => constitutionalRules(moduleInput) },
    { name: "jurisdiction_matrix.wasm", fn: () => jurisdictionMatrix(moduleInput) },
    { name: "incoterms_engine.wasm", fn: () => incotermsEngine(moduleInput) },
    { name: "fee_gate.wasm", fn: () => feeGate(moduleInput) },
    { name: "dual_mode_gate.wasm", fn: () => dualModeGate(moduleInput) },
    { name: "reserve_rules.wasm", fn: () => reserveRules(moduleInput) },
    { name: "distressed_country_gate.wasm", fn: () => distressedCountryGate(moduleInput) },
    { name: "opa (rego)", fn: () => opaEvaluate(moduleInput) },
  ];

  const results = await Promise.all(
    modulePromises.map(async (m) => {
      try {
        return await withTimeout(Promise.resolve(m.fn()), m.name);
      } catch (err: any) {
        // Module timed out or crashed — return DENY with constitutional violation (blueprint 1.3.4)
        logger.error(`[Governor] Constitutional violation: ${m.name} — ${err.message}`);
        return { verdict: "DENY" as Verdict, conditions: [{ condition_id: `timeout_${m.name}`, label: `Constitutional module ${m.name} failed: ${err.message}`, status: "unmet" as const }] };
      }
    })
  );

  // ── AI CONSULT (Part 1.4 AI Authority Ladder) ────────────────────────────
  // Runs AFTER WasmEdge/OPA modules complete and BEFORE the Decision Merger.
  // The AI suggestion is ADVISORY ONLY:
  //   • It NEVER overrides a WasmEdge DENY or OPA DENY.
  //   • It can only ADD conditions (never remove them).
  //   • If AI says DENY but WasmEdge says ALLOW, the final verdict becomes
  //     CONDITIONAL (not DENY) with the AI's conditions added.
  //   • A5 prohibition is unchanged: AI can never autonomously execute.
  // The AI call respects the same MODULE_TIMEOUT_MS (50ms) hard timeout as
  // the constitutional modules. On timeout or failure, the suggestion is
  // skipped silently — the Governor proceeds with the deterministic verdict only.
  let aiSuggestion: DecisionSuggestion | undefined;
  try {
    aiSuggestion = await withTimeout(
      getGovernorDecisionSuggestion({
        action,
        actorGtid,
        payload,
        moduleResults: results,
      }),
      "ai_consult",
    );
  } catch (err: any) {
    // AI consult failed or timed out — skip silently (Part 1.4 spec).
    // The Governor proceeds with the deterministic verdict only.
    aiSuggestion = undefined;
  }

  // Decision Merger — strictest verdict wins
  const allConditions: GovernorCondition[] = [];
  let finalVerdict: Verdict = "ALLOW";
  for (const r of results) {
    if (r.verdict === "DENY") { finalVerdict = "DENY"; allConditions.push(...r.conditions); break; }
    if (r.verdict === "CONDITIONAL" && finalVerdict === "ALLOW") { finalVerdict = "CONDITIONAL"; }
    allConditions.push(...r.conditions);
  }

  // ── Apply AI advisory suggestion (Part 1.4) ──────────────────────────────
  // Advisory only — never overrides a deterministic DENY. Can only ADD conditions.
  // AI DENY on a deterministic ALLOW downgrades to CONDITIONAL with AI conditions.
  if (aiSuggestion && finalVerdict !== "DENY") {
    const aiSaysDeny = aiSuggestion.recommendation === "DENY";
    const aiSaysConditional = aiSuggestion.recommendation === "CONDITIONAL";
    if ((aiSaysDeny || aiSaysConditional) && finalVerdict === "ALLOW") {
      finalVerdict = "CONDITIONAL";
    }
    // Append AI conditions (with a stable prefix so the Loom chain captures them
    // as AI-advisory, not module-sourced). Conditions are added regardless of
    // the final verdict — they're informational and may help the tenant resolve
    // downstream issues.
    for (const cond of aiSuggestion.conditions) {
      allConditions.push({
        condition_id: `ai_advisory_${Math.random().toString(36).slice(2, 10)}`,
        label: `AI Advisory: ${cond}`,
        status: "unmet" as const,
      });
    }
  }

  // Generate tenant message if not ALLOW
  let tenantMessage: string | undefined;
  if (finalVerdict !== "ALLOW") {
    tenantMessage = await generateTenantMessage(action, finalVerdict, allConditions, actorGtid);
  }

  // Loom hash chain — L-4 remediation: ALL appends go through the single
  // conflict-controlled atomic primitive (unique seq + unique previousHash,
  // retry-on-conflict). No call site may build its own chain link.
  const decisionId = "dec-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const appended = await appendGovernorDecision({
    decisionId,
    action,
    actorGtid: actorGtid || null,
    actorEmployeeId: actorEmployeeId || null,
    traderMode: traderMode || null,
    resourceUstn: resourceUstn || null,
    payload: payload ?? null,
    verdict: finalVerdict,
    conditions: allConditions,
    tenantMessage: tenantMessage || null,
    moduleVersions: MODULE_VERSIONS,
    // Persist AI confidence (Part 1.4) when the AI consult step ran.
    aiConfidence: aiSuggestion?.confidence ?? null,
  });
  const { loomHash, previousHash, signature } = appended;

  return {
    decisionId, verdict: finalVerdict, conditions: allConditions, tenantMessage,
    loomHash, previousHash, signature, moduleVersions: MODULE_VERSIONS,
    aiConfidence: aiSuggestion?.confidence,
    aiSuggestion,
    createdAt: new Date().toISOString(),
  };
}

// ============ Logistics Governor Gates (P0 Core Integrity) ============
//
// Each of these wraps `governorDecide` with a logistics-specific action
// namespace, validating logistics integrity *before* the trade can move
// forward. Returns the full GovernorResponse (verdict + conditions + Loom
// hash + signature) — never short-circuits the constitutional pipeline.
//
// Importantly: NO match-score, NO ranking, NO recommendation is performed
// here. The Governor only answers "is this logistics action permitted?"
// based on the binary eligibility / capacity / feasibility gates.

export interface LogisticsGovernorPayload {
  quoteId: string;
  ustn?: string;
  providerGtid?: string;
  serviceType?: string;
  sellerGtid?: string;
  bookingRef?: string;
  level?: string; // PRIMARY | BACKUP | EMERGENCY
  jurisdiction?: string;
}

export async function governorLogisticsQuoteCreate(
  payload: LogisticsGovernorPayload,
  actorGtid?: string,
  traderMode?: string,
): Promise<GovernorResponse> {
  return governorDecide({
    action: "logistics.quote.create",
    actorGtid,
    traderMode,
    resourceUstn: payload.ustn,
    payload,
  });
}

export async function governorLogisticsQuoteSelect(
  payload: LogisticsGovernorPayload,
  actorGtid?: string,
  traderMode?: string,
): Promise<GovernorResponse> {
  return governorDecide({
    action: "logistics.quote.select",
    actorGtid,
    traderMode,
    resourceUstn: payload.ustn,
    payload,
  });
}

export async function governorLogisticsCapacityConfirm(
  payload: LogisticsGovernorPayload,
  actorGtid?: string,
  traderMode?: string,
): Promise<GovernorResponse> {
  return governorDecide({
    action: "logistics.capacity.confirm",
    actorGtid,
    traderMode,
    resourceUstn: payload.ustn,
    payload,
  });
}

export async function governorLogisticsBookingConfirm(
  payload: LogisticsGovernorPayload,
  actorGtid?: string,
  traderMode?: string,
): Promise<GovernorResponse> {
  return governorDecide({
    action: "logistics.booking.confirm",
    actorGtid,
    traderMode,
    resourceUstn: payload.ustn,
    payload,
  });
}

export async function governorLogisticsFallbackActivate(
  payload: LogisticsGovernorPayload,
  actorGtid?: string,
  traderMode?: string,
): Promise<GovernorResponse> {
  // Fallback activation is the most sensitive logistics action — seller
  // explicitly opts in, and the Governor must validate that an eligible
  // backup/emergency quote exists. The seller-initiated requirement is
  // enforced at the route layer (we reject any caller that doesn't supply
  // a sellerGtid); here we simply record the action in the Loom chain.
  return governorDecide({
    action: "logistics.fallback.activate",
    actorGtid,
    traderMode,
    resourceUstn: payload.ustn,
    payload,
  });
}

// ============ Loom Chain Verification (Part 1.11) ============
export async function verifyLoomChain(ustn: string): Promise<{
  ustn: string;
  genesisHash: string;
  latestHash: string | null;
  chainVerified: boolean;
  chainLength: number;
  decisions: any[];
}> {
  const decisions = await db.governorDecision.findMany({
    where: { resourceUstn: ustn },
    orderBy: { createdAt: "asc" },
  });

  let previousHash: string | null = null;
  let chainVerified = true;
  const decisionHashes: any[] = [];

  for (const d of decisions) {
    // Recompute hash
    const decisionJson = JSON.stringify({
      decisionId: d.decisionId, action: d.action, actorGtid: d.actorGtid,
      verdict: d.verdict, conditions: JSON.parse(d.conditions || "[]"), previousHash: d.previousHash,
    });
    const recomputed = sha256((d.previousHash || "genesis") + decisionJson + d.signature);
    const matches = recomputed === d.loomHash;
    if (!matches) chainVerified = false;
    decisionHashes.push({ decisionId: d.decisionId, loomHash: d.loomHash, previousHash: d.previousHash, timestamp: d.createdAt, verified: matches });
    previousHash = d.loomHash;
  }

  return {
    ustn,
    genesisHash: "sha256:" + createHash("sha256").update(JSON.stringify(MODULE_VERSIONS)).digest("hex"),
    latestHash: previousHash,
    chainVerified,
    chainLength: decisions.length,
    decisions: decisionHashes,
  };
}

// ============ Full Loom Chain Audit (Part 1.6 audit-chain-verifier cron) ============
// Recalculates every Governor decision hash from genesis (not filtered by USTN).
// Any mismatch → returns the offending decisions so the caller (audit-cron) can
// raise a P0 Incident + Smart Inbox to the Platform Governance Authority.
export interface LoomMismatch {
  decisionId: string;
  action: string;
  actorGtid: string | null;
  storedHash: string;
  recomputedHash: string;
  storedPreviousHash: string | null;
  expectedPreviousHash: string | null;
  timestamp: string;
  reason: "hash_mismatch" | "previous_hash_mismatch" | "seq_gap_or_disorder";
}

export async function auditFullLoomChain(): Promise<{
  chainVerified: boolean;
  decisionCount: number;
  genesisHash: string;
  latestHash: string | null;
  mismatches: LoomMismatch[];
  // L-4 invariants (audit 2026-12-01)
  orderingMode: "seq" | "legacy-createdAt-id";
  seqContiguous: boolean;
  uniquePredecessors: boolean;
  forkedLinks: number;
}> {
  let decisions = await db.governorDecision.findMany({
    // Deterministic total order — MUST match the append-time ordering.
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  // L-4: when the chain is seq-migrated, the seq column IS the authoritative
  // total order (immune to same-millisecond ambiguity). Rows without seq
  // (pre-migration databases) keep the legacy (createdAt, id) walk.
  const anySeq = decisions.some((d: any) => d.seq !== null && d.seq !== undefined);
  const orderingMode: "seq" | "legacy-createdAt-id" = anySeq ? "seq" : "legacy-createdAt-id";
  if (anySeq) {
    decisions = [...decisions].sort((a: any, b: any) => {
      const sa = a.seq ?? Number.MAX_SAFE_INTEGER; // un-numbered stragglers sort last
      const sb = b.seq ?? Number.MAX_SAFE_INTEGER;
      if (sa !== sb) return sa - sb;
      return a.id < b.id ? -1 : 1;
    });
  }

  // L-4 invariant: seq must be strictly contiguous 1..N (no gaps, no dupes).
  let seqContiguous = true;
  if (anySeq) {
    const seqs = decisions.map((d: any) => d.seq).filter((v: any) => v !== null && v !== undefined) as number[];
    const sorted = [...seqs].sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      if (sorted[i] !== i + 1) { seqContiguous = false; break; }
    }
  }

  // L-4 invariant: every non-genesis predecessor hash must be claimed exactly once.
  const predecessorClaims = new Map<string, number>();
  let forkedLinks = 0;
  for (const d of decisions) {
    if (d.previousHash) {
      const n = (predecessorClaims.get(d.previousHash) || 0) + 1;
      predecessorClaims.set(d.previousHash, n);
      if (n > 1) forkedLinks++;
    }
  }
  const uniquePredecessors = forkedLinks === 0;

  const genesisHash = "sha256:" + createHash("sha256").update(JSON.stringify(MODULE_VERSIONS)).digest("hex");
  let expectedPrevious: string | null = null;
  const mismatches: LoomMismatch[] = [];

  for (const d of decisions) {
    // Recompute the decision hash the same way governorDecide() builds it
    const decisionJson = JSON.stringify({
      decisionId: d.decisionId,
      action: d.action,
      actorGtid: d.actorGtid,
      verdict: d.verdict,
      conditions: JSON.parse(d.conditions || "[]"),
      previousHash: d.previousHash,
    });
    const recomputed = sha256((d.previousHash || "genesis") + decisionJson + d.signature);

    if (recomputed !== d.loomHash) {
      mismatches.push({
        decisionId: d.decisionId,
        action: d.action,
        actorGtid: d.actorGtid,
        storedHash: d.loomHash,
        recomputedHash: recomputed,
        storedPreviousHash: d.previousHash,
        expectedPreviousHash: expectedPrevious,
        timestamp: d.createdAt.toISOString(),
        reason: "hash_mismatch",
      });
    }
    // Chain linkage check — the stored previousHash should equal the prior decision's loomHash
    if (d.previousHash !== expectedPrevious) {
      mismatches.push({
        decisionId: d.decisionId,
        action: d.action,
        actorGtid: d.actorGtid,
        storedHash: d.loomHash,
        recomputedHash: recomputed,
        storedPreviousHash: d.previousHash,
        expectedPreviousHash: expectedPrevious,
        timestamp: d.createdAt.toISOString(),
        reason: "previous_hash_mismatch",
      });
    }
    expectedPrevious = d.loomHash;
  }

  // L-4: seq/linkage consistency — each row's seq must be exactly one greater
  // than its predecessor's seq (when seq-migrated).
  if (anySeq) {
    let prevSeq: number | null = null;
    for (const d of decisions) {
      const rowSeq = (d as any).seq ?? null;
      if (rowSeq !== null && prevSeq !== null && rowSeq !== prevSeq + 1) {
        mismatches.push({
          decisionId: d.decisionId,
          action: d.action,
          actorGtid: d.actorGtid,
          storedHash: d.loomHash,
          recomputedHash: d.loomHash,
          storedPreviousHash: d.previousHash,
          expectedPreviousHash: null,
          timestamp: d.createdAt.toISOString(),
          reason: "seq_gap_or_disorder",
        });
      }
      if (rowSeq !== null) prevSeq = rowSeq;
    }
  }

  return {
    // chainVerified now also requires the L-4 invariants to hold.
    chainVerified: mismatches.length === 0 && seqContiguous && uniquePredecessors,
    decisionCount: decisions.length,
    genesisHash,
    latestHash: expectedPrevious,
    mismatches,
    orderingMode,
    seqContiguous,
    uniquePredecessors,
    forkedLinks,
  };
}

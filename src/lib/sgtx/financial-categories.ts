// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — THREE INDEPENDENT FINANCIAL CATEGORIES (Master Logistics Baseline §2)
// ═══════════════════════════════════════════════════════════════════════════════
// LOCKED POLICY (baseline Part I §2, document control SGTX-LOG-ARCH-CORR-001):
//
//   "Government charges and SGTX fees are spot-payment obligations.
//    Logistics provider charges follow the signed agreement. An ordinary
//    logistics credit agreement cannot defer government or SGTX fees."
//
//   | Category           | Policy                          | Ordinary deferral      |
//   |--------------------|---------------------------------|------------------------|
//   | GOVERNMENT         | Spot via official channel       | NOT PERMITTED          |
//   | SGTX               | Spot via authorized SGTX channel| NOT PERMITTED          |
//   | LOGISTICS_PROVIDER | Prepaid/milestone/deferred/     | PERMITTED within       |
//   |                    | credit/hybrid per signed        | contract scope         |
//   |                    | agreement                       |                        |
//
// AUDIT CONTEXT (2026-11-11 findings register LOG-A §2): the policy was
// ACTIVELY violated — DeferredFee.feeType admitted SGTX_FEE|CUSTOMS,
// createDeferredPayment defaulted to the STAGE1 stage (the split that
// bundles the SGTX platform fee + customs/phyto/quarantine government
// fees), and triggerDeferredFees minted deferred GOVERNMENT_FEE settlement
// instructions. This engine is the root-cause guard.
//
// Authorized exceptions (baseline §4.1): SGTX fee deadline changes require
// an authorized SGTX financial authority + the applicable controlled
// exception process — neither is an ordinary provider-credit extension.
// Government deadline amendments must follow the competent authority's
// official process. The guard therefore accepts an exception ONLY with
// exceptionAuthority === "SGTX_FINANCIAL_AUTHORITY" and a documented
// reason (≥ 20 chars) that is recorded, never silent.
// ═══════════════════════════════════════════════════════════════════════════════

// ── Category taxonomy (baseline §2 table) ─────────────────────────────────────
export const FINANCIAL_CATEGORIES = ["GOVERNMENT", "SGTX", "LOGISTICS_PROVIDER"] as const;
export type FinancialCategory = (typeof FINANCIAL_CATEGORIES)[number];

// Logistics provider payment arrangements (baseline §2.3) — permitted per
// signed agreement only; percentages/triggers/deadlines never hardcoded.
export const LOGISTICS_PAYMENT_ARRANGEMENTS = [
  "PREPAID",
  "MILESTONE",
  "DEFERRED",
  "CREDIT_ACCOUNT",
  "HYBRID",
] as const;
export type LogisticsPaymentArrangement = (typeof LOGISTICS_PAYMENT_ARRANGEMENTS)[number];

// ── Fee-type → category classification ───────────────────────────────────────
// SGTX fee types: platform fee, witness fee, SGTX service fees.
const SGTX_FEE_TYPES = new Set([
  "SGTX_FEE",
  "SGTX_PLATFORM_FEE",
  "SGTX_PLATFORM",
  "SGTX_WITNESS_FEE",
  "SGTX_SERVICE_FEE",
  "PLATFORM_FEE",
]);

// Government fee types: customs duties/taxes/fees, phytosanitary, quarantine,
// NFSA, COO, port state charges, CargoX submission fees charged BY the
// government gateway, official clearance charges.
const GOVERNMENT_FEE_TYPES = new Set([
  "CUSTOMS",
  "CUSTOMS_FEE",
  "CUSTOMS_INSPECTION_FEE",
  "DUTY",
  "TAX",
  "VAT",
  "GOVERNMENT_FEE",
  "GOVERNMENT",
  "PHYTOSANITARY",
  "PHYTO",
  "QUARANTINE",
  "NFSA",
  "COO",
  "CERTIFICATE_OF_ORIGIN",
  "PORT_STATE_FEE",
  "CARGOX_OFFICIAL_FEE",
  "NAFEZA_OFFICIAL_FEE",
  "OFFICIAL_CLEARANCE",
]);

// The STAGE1 PSP split bundles the SGTX platform fee + customs + phyto +
// NFSA + COO + lab + broker + port fees (psp-split.ts:6) — i.e. the
// government + SGTX spot categories. Deferring a STAGE1 payment request
// therefore defers gov + SGTX fees: blocked by the locked policy.
export const SPOT_ONLY_STAGES = new Set(["STAGE1"]);

// STAGE2 (ocean freight + destination THC + import clearance) is
// logistics-dominant; destination government import charges flow through
// the official channel separately. Treated as deferrable-with-note.
export const MIXED_LOGISTICS_STAGES = new Set(["STAGE2"]);

export function classifyFeeType(feeType?: string | null): FinancialCategory {
  if (!feeType) return "LOGISTICS_PROVIDER"; // unspecified → logistics default
  const t = String(feeType).toUpperCase().trim();
  if (SGTX_FEE_TYPES.has(t)) return "SGTX";
  if (GOVERNMENT_FEE_TYPES.has(t)) return "GOVERNMENT";
  // Common prefixes that denote government payees (e.g. EG-CUSTOMS,
  // EG-PLANT-QUARANTINE payee refs from the PSP split map)
  if (t.startsWith("EG-CUSTOMS") || t.startsWith("EG-PLANT") || t.startsWith("EG-")) return "GOVERNMENT";
  if (t.startsWith("SGTX")) return "SGTX";
  return "LOGISTICS_PROVIDER";
}

export type DeferralDecision = {
  category: FinancialCategory;
  deferrable: boolean;
  policy:
    | "SPOT_PAYMENT_REQUIRED"
    | "PERMITTED_WITHIN_CONTRACT_SCOPE"
    | "AUTHORIZED_EXCEPTION_REQUIRED";
  detail: string;
};

export type DeferralException = {
  exceptionAuthority: string; // must be "SGTX_FINANCIAL_AUTHORITY"
  exceptionReason: string; // ≥ 20 chars, recorded
  exceptionRef?: string; // controlled exception process reference
};

/**
 * The LOCKED-POLICY guard: may this fee be deferred (due-date extension /
 * guarantee-held deferral / credit account)?
 *
 *   GOVERNMENT        → NEVER by ordinary agreement. Deadline amendment only
 *                       via the competent authority's official process.
 *   SGTX              → NEVER by ordinary agreement. Deadline change only via
 *                       authorized SGTX financial authority + controlled
 *                       exception process.
 *   LOGISTICS_PROVIDER→ permitted within signed-agreement scope.
 */
export function canDeferFee(
  feeType?: string | null,
  exception?: DeferralException,
): DeferralDecision {
  const category = classifyFeeType(feeType);
  if (category === "LOGISTICS_PROVIDER") {
    return {
      category,
      deferrable: true,
      policy: "PERMITTED_WITHIN_CONTRACT_SCOPE",
      detail:
        "Logistics provider charges follow the signed agreement — deferral permitted within contract scope (baseline §2.3)",
    };
  }

  // Government / SGTX — spot only. An authorized exception may exist for
  // SGTX fees ONLY (government deadline amendments follow the official
  // process and cannot be granted by SGTX at all).
  if (category === "SGTX" && exception) {
    const authorized =
      exception.exceptionAuthority === "SGTX_FINANCIAL_AUTHORITY" &&
      (exception.exceptionReason || "").trim().length >= 20;
    if (authorized) {
      return {
        category,
        deferrable: true,
        policy: "AUTHORIZED_EXCEPTION_REQUIRED",
        detail:
          `Authorized SGTX financial authority exception accepted (ref: ${exception.exceptionRef || "unreferenced"}; reason recorded). ` +
          `This is NOT an ordinary provider-credit extension (baseline §4.1).`,
      };
    }
  }

  return {
    category,
    deferrable: false,
    policy: "SPOT_PAYMENT_REQUIRED",
    detail:
      category === "GOVERNMENT"
        ? "Government charges are spot-payment obligations through the applicable official channel; ordinary deferral is NOT PERMITTED (baseline §2.1). Deadline amendments follow the competent authority's official process."
        : "SGTX fees are spot-payment obligations through the authorized SGTX payment channel; ordinary deferral is NOT PERMITTED (baseline §2.2). Deadline changes require the authorized SGTX financial authority + controlled exception process (baseline §4.1).",
  };
}

/**
 * Guard for PSP-split stages: a deferral covering a spot-only stage is
 * rejected unless the authorized exception is supplied. STAGE1 bundles
 * the SGTX platform fee + customs/phyto/NFSA/COO/port government fees.
 */
export function canDeferStage(
  stage?: string | null,
  exception?: DeferralException,
): DeferralDecision {
  if (!stage) {
    // No stage supplied → treated as an unspecified fee; classify as
    // logistics (deferred-leg default from deferred-payments engine).
    return canDeferFee(null, exception);
  }
  const s = String(stage).toUpperCase().trim();
  if (SPOT_ONLY_STAGES.has(s)) {
    // STAGE1 = gov + SGTX bundle → SGTX category rule (exception path).
    return canDeferFee("SGTX_FEE", exception);
  }
  if (MIXED_LOGISTICS_STAGES.has(s)) {
    return {
      category: "LOGISTICS_PROVIDER",
      deferrable: true,
      policy: "PERMITTED_WITHIN_CONTRACT_SCOPE",
      detail:
        "STAGE2 is logistics-dominant (ocean freight + destination THC); destination government import charges flow through the official channel separately (baseline §2)",
    };
  }
  return canDeferFee(stage, exception);
}

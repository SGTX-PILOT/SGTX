// SGTX Workflow Advance Gates — Task 4-A
// =========================================================================
// Domain-aware pre-flight checks for POST /api/sgtx/workflow/advance.
//
// A workflow step is only "advanceable" when the trade's domain state makes
// the advance truthful. These gates read the trade's actual logistics /
// customs / execution data (pure DB reads — never writes) and classify
// problems into:
//
//   • errors    — the advance would be FALSE (always blocking, e.g. asking
//                 to "complete" financing that was never requested)
//   • warnings  — the advance is premature/missing context, but the caller
//                 (a supervised platform or a demo) may still proceed
//   • strictOnly— the problem class: "strict-only" issues (logistics not
//                 configured / no customs declaration) are downgraded to
//                 warnings in the default SOFT mode (SGX_STRICT_WORKFLOW_GATES
//                 unset or !== "1") and promoted to hard errors in STRICT mode.
//
// The gate function NEVER throws — on internal failure it degrades to a
// warning and lets the route proceed (fail-open, like the rest of the
// workflow: a gate bug must never brick the trade chain).
//
// Data sources (verified against prisma/schema.prisma):
//   ServiceQuotation { ustn, status }  — accepted quote statuses in actual
//        use: "SELECTED" (logistics selection flows) and "ACCEPTED"
//        (provider-quotations acceptQuotation flow).
//   Shipment { ustn }                  — physical shipment exists.
//   CustomsDeclaration { tradeId }     — filed SAD/ACI declarations.
//   Milestone { ustn, type, status }   — departure-equivalent milestone
//        types: DEPARTED | FLIGHT_DEPARTED | TRUCK_DISPATCHED (see
//        src/app/api/sgtx/milestone/confirm/route.ts MILESTONE_CHAINS).

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import {
  brokerSelectionRules,
  quoteGatingFor,
} from "@/lib/sgtx/logistics-intelligence";

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------
export interface AdvanceGateResult {
  /** True when the advance must be rejected outright (errors found). */
  blocked: boolean;
  /** True when at least one "strict-only" issue was found (see header). */
  strictOnly: boolean;
  /** Advisory problems — surfaced in the advance response; hard blocks only
   *  when strict mode is enabled. */
  warnings: string[];
  /** Blocking problems — the advance would be false. Always a 422. */
  errors: string[];
}

/** Structural view of the Prisma Trade row the gates actually need. */
export interface GateTrade {
  id?: string;
  buyerFinancingRequired?: boolean | null;
  incoterm?: string | null;
  logisticsModeGtids?: string | null;
  buyerCustomsBrokerGtid?: string | null;
  sellerCustomsBrokerGtid?: string | null;
}

export interface AdvanceGateParams {
  ustn: string;
  stepId: string;
  trade: GateTrade;
}

// ---------------------------------------------------------------------------
// Strict mode
// ---------------------------------------------------------------------------
/**
 * Workflow gate strictness (default: SOFT).
 * SGX_STRICT_WORKFLOW_GATES === "1" enables STRICT mode:
 *   • strict-only issues (G3 logistics-unconfigured, G4 no declaration)
 *     become hard errors instead of warnings;
 *   • any warning becomes a hard block in the advance route.
 */
export function strictModeEnabled(): boolean {
  return process.env.SGX_STRICT_WORKFLOW_GATES === "1";
}

// ---------------------------------------------------------------------------
// Internal constants
// ---------------------------------------------------------------------------
/** ServiceQuotation statuses that count as "the trader accepted this quote". */
const ACCEPTED_QUOTE_STATUSES = ["SELECTED", "ACCEPTED"];

/** Milestone types whose confirmation means "physical execution started". */
const DEPARTURE_MILESTONE_TYPES = ["DEPARTED", "FLIGHT_DEPARTED", "TRUCK_DISPATCHED"];

/** Milestone statuses that count as confirmed. */
const CONFIRMED_MILESTONE_STATUSES = ["CONFIRMED", "AUTO_CONFIRMED"];

// ---------------------------------------------------------------------------
// evaluateAdvanceGates
// ---------------------------------------------------------------------------
export async function evaluateAdvanceGates(
  params: AdvanceGateParams,
): Promise<AdvanceGateResult> {
  try {
    const { ustn, stepId, trade } = params;
    const warnings: string[] = [];
    const strictErrors: string[] = [];

    switch (stepId) {
      case "G2B_FINANCING": {
        // Financing is an opt-in step: when the buyer never requested it in
        // the trade request, "completing" the step would fabricate a facility
        // approval on the hash chain. The step must be SKIPPED instead.
        if (!trade?.buyerFinancingRequired) {
          return {
            blocked: true,
            strictOnly: false,
            warnings: [],
            errors: [
              "G2B is not applicable — use the skip action (buyerFinancingRequired=false)",
            ],
          };
        }
        return { blocked: false, strictOnly: false, warnings: [], errors: [] };
      }

      case "G3_LOGISTICS": {
        // 1. Quotation state — has the trader actually SELECTED/ACCEPTED a
        //    logistics quote for this USTN?
        const quotes = await db.serviceQuotation.findMany({
          where: { ustn },
          select: { status: true },
        });
        const selectedQuotes = quotes.filter(q =>
          ACCEPTED_QUOTE_STATUSES.includes(q.status),
        ).length;

        // 2. Any physical/logistics footprint at all?
        const shipmentCount = await db.shipment.count({ where: { ustn } });
        const modeGtidsConfigured = hasLogisticsModeConfig(trade?.logisticsModeGtids);
        const logisticsConfigured =
          modeGtidsConfigured || quotes.length > 0 || shipmentCount > 0;

        // 3. Customs broker assignment per Incoterm responsibility rules.
        const incoterm = trade?.incoterm || "the agreed incoterm";
        const brokerRules = brokerSelectionRules(incoterm);
        if (brokerRules) {
          if (
            brokerRules.exportBrokerChooser === "SELLER" &&
            !trade?.sellerCustomsBrokerGtid
          ) {
            warnings.push(
              `Export customs broker not assigned (seller side) — required for ${incoterm}`,
            );
          } else if (
            brokerRules.exportBrokerChooser === "BUYER" &&
            !trade?.buyerCustomsBrokerGtid
          ) {
            warnings.push(
              `Export customs broker not assigned (buyer side) — required for ${incoterm}`,
            );
          }
          if (
            brokerRules.importBrokerChooser === "BUYER" &&
            !trade?.buyerCustomsBrokerGtid
          ) {
            warnings.push(
              `Import customs broker not assigned (buyer side) — required for ${incoterm}`,
            );
          } else if (
            brokerRules.importBrokerChooser === "SELLER" &&
            !trade?.sellerCustomsBrokerGtid
          ) {
            warnings.push(
              `Import customs broker not assigned (seller side) — required for ${incoterm}`,
            );
          }
        }

        // 4. Quote gating rule — the Incoterm-specific quote-completeness
        //    requirement (fullQuotePending etc.). quoteGatingFor's explanation
        //    already embeds the incoterm, so it is used verbatim.
        if (selectedQuotes === 0) {
          const gating = quoteGatingFor(incoterm);
          const gatingText = gating
            ? gating.explanation
            : `under ${incoterm} the seller cannot submit until the mandatory logistics quotes are in place`;
          warnings.push(`No logistics quote has been SELECTED yet — ${gatingText}`);
        }

        // 5. Strict-only: NOTHING logistics-shaped exists for this trade.
        if (!logisticsConfigured) {
          strictErrors.push("Logistics not configured for this trade");
        }

        return finalizeGate(warnings, strictErrors);
      }

      case "G4_CUSTOMS": {
        // A customs step is only truthful when at least one declaration
        // (EXPORT or IMPORT regime) has been filed for the trade.
        const declarationCount = await db.customsDeclaration.count({
          where: { tradeId: trade?.id ?? "" },
        });
        if (declarationCount === 0) {
          strictErrors.push(
            "No customs declaration exists — assign customs brokers first (contract step)",
          );
        }
        return finalizeGate(warnings, strictErrors);
      }

      case "G5_EXECUTION": {
        // Physical execution starts at departure — check the milestone
        // chain for a confirmed departure-equivalent milestone.
        const departed = await db.milestone.findFirst({
          where: {
            ustn,
            type: { in: DEPARTURE_MILESTONE_TYPES },
            status: { in: CONFIRMED_MILESTONE_STATUSES },
          },
          select: { id: true },
        });
        if (!departed) {
          warnings.push(
            "No DEPARTED milestone confirmed yet — physical execution not started",
          );
        }
        return finalizeGate(warnings, strictErrors);
      }

      default:
        // All other steps carry no domain gate (yet).
        return { blocked: false, strictOnly: false, warnings: [], errors: [] };
    }
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    logger.warn("[workflow/advance-gates] gate evaluation failed", {
      ustn: params?.ustn,
      stepId: params?.stepId,
      error: message,
    });
    // Fail-open: never brick the trade chain on a gate bug.
    return {
      blocked: false,
      strictOnly: false,
      warnings: [`gate evaluation failed: ${message}`],
      errors: [],
    };
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Mode-aware result assembly:
 *  • STRICT mode  → strict-only issues become hard errors.
 *  • SOFT mode    → strict-only issues are downgraded to warnings (the
 *                   response still surfaces them, so callers see the gap).
 */
function finalizeGate(warnings: string[], strictErrors: string[]): AdvanceGateResult {
  const strict = strictModeEnabled();
  const errors = strict ? strictErrors : [];
  const finalWarnings = strict ? warnings : [...warnings, ...strictErrors];
  return {
    blocked: errors.length > 0,
    strictOnly: strictErrors.length > 0,
    warnings: finalWarnings,
    errors,
  };
}

/**
 * logisticsModeGtids holds a JSON payload of the Mode B/C provider
 * assignments — in practice an object keyed by service name
 * ({ trucking: { gtids: [...], mode: "B", ... } }), historically sometimes an
 * array. Non-empty object/array ⇒ configured. Unparseable/empty ⇒ not
 * configured (fall through to the quote/shipment checks).
 */
function hasLogisticsModeConfig(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== "string" || !raw.trim()) return false;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.length > 0;
    if (parsed && typeof parsed === "object") return Object.keys(parsed).length > 0;
    return false;
  } catch {
    return false;
  }
}

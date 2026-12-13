// SGTX Workflow Advance Gates — Task 4-A (v21.3 fail-closed edition)
// =========================================================================
// Domain-aware pre-flight checks for POST /api/sgtx/workflow/advance.
//
// v21.3 §32.7 / Ch.33 MOD-27 — the v20.0 fail-open behaviour is WITHDRAWN:
// "All advance gates fail closed." On any internal gate failure the advance
// is BLOCKED, an incident is raised (E2E-10), and the operator may use the
// manual-continuity path (a supervised, hash-chained compensation) rather
// than silently proceeding. A gate bug can no longer fabricate a truthful
// advance.
//
// Result classes (§32.7): "Errors return a plain-language DENY or
// CONDITIONAL; warnings are advisory; strict mode is honoured."
//
//   • errors    — the advance would be FALSE, or the gate itself failed.
//                 Always blocking (422 + Governor record).
//   • warnings  — advisory gaps surfaced in the advance response. Never
//                 blocking in default mode; promoted to errors when strict
//                 mode is enabled (SGX_STRICT_WORKFLOW_GATES=1).
//   • strictOnly— retained for observability: issues that historically were
//                 downgraded in SOFT mode. v21.3 makes them ERRORS in every
//                 mode (fail-closed); the flag now only reports provenance.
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
//   Incident                            — E2E-10 escalation sink for gate
//        defects (fail-closed + incident + manual continuity).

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
  /** True when the advance must be rejected outright (errors found or gate failed). */
  blocked: boolean;
  /** True when at least one historically-strict-only issue was found (observability). */
  strictOnly: boolean;
  /** Advisory problems — surfaced in the advance response; never blocking
   *  except in strict mode. */
  warnings: string[];
  /** Blocking problems — the advance would be false or the gate failed. Always a 422. */
  errors: string[];
  /** Set when the gate itself failed (fail-closed + incident raised, E2E-10). */
  gateFailure?: boolean;
  /** Incident id when a gate defect was escalated. */
  incidentId?: string;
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
 * Workflow gate strictness (default: fail-closed).
 * SGX_STRICT_WORKFLOW_GATES === "1" additionally promotes ADVISORY warnings
 * to hard errors. Strict-only issues are hard errors in EVERY mode (v21.3).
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
// E2E-10 — gate-defect escalation (fail closed + incident + manual continuity)
// ---------------------------------------------------------------------------
async function raiseGateIncident(
  params: AdvanceGateParams,
  message: string,
): Promise<string | undefined> {
  try {
    const incident = await db.incident.create({
      data: {
        severity: "P2",
        status: "OPEN",
        title: `Workflow advance gate failure (${params?.stepId || "unknown"})`,
        description:
          `Advance gate evaluation failed and was BLOCKED (fail-closed, v21.3 MOD-27 / E2E-10). ` +
          `USTN: ${params?.ustn || "—"}, step: ${params?.stepId || "—"}. ` +
          `Error: ${message}. Manual continuity: a supervised operator may record a ` +
          `hash-chained compensation event after verifying the underlying domain state.`,
        affectedSystems: JSON.stringify(["workflow/advance", "advance-gates"]),
        rootCause: `gate evaluation exception: ${message}`,
      },
    });
    return incident.id;
  } catch (incErr: unknown) {
    // Incident sink unavailable — the block stands (fail-closed); log loudly.
    logger.error("[workflow/advance-gates] incident escalation ALSO failed", {
      ustn: params?.ustn,
      stepId: params?.stepId,
      incidentError: incErr instanceof Error ? incErr.message : String(incErr),
      originalError: message,
    });
    return undefined;
  }
}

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

        // 5. Fail-closed (v21.3): NOTHING logistics-shaped exists for this
        //    trade — the advance would be false. Hard error in every mode.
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
        // v21.3 fail-closed: an unstarted execution makes the advance FALSE.
        const departed = await db.milestone.findFirst({
          where: {
            ustn,
            type: { in: DEPARTURE_MILESTONE_TYPES },
            status: { in: CONFIRMED_MILESTONE_STATUSES },
          },
          select: { id: true },
        });
        if (!departed) {
          strictErrors.push(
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
    logger.error("[workflow/advance-gates] gate evaluation failed — BLOCKING (fail-closed)", {
      ustn: params?.ustn,
      stepId: params?.stepId,
      error: message,
    });
    // v21.3 MOD-27 / E2E-10 — fail CLOSED: raise an incident and block.
    // Manual continuity (supervised, hash-chained compensation) is the only
    // path forward; a gate bug must never fabricate a truthful advance.
    const incidentId = await raiseGateIncident(params, message);
    return {
      blocked: true,
      strictOnly: false,
      warnings: [],
      errors: [
        `Advance blocked (fail-closed): gate evaluation failed${incidentId ? ` — incident ${incidentId} raised` : ""}. ` +
        `A supervised operator may record a manual-continuity compensation after verifying the domain state. (${message})`,
      ],
      gateFailure: true,
      incidentId,
    };
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Mode-aware result assembly (v21.3 fail-closed):
 *  • strict-only issues are ERRORS in every mode (fail-closed default);
 *  • advisory warnings stay warnings, except in STRICT mode where they are
 *    promoted to errors ("strict mode is honoured", §32.7).
 */
function finalizeGate(warnings: string[], strictErrors: string[]): AdvanceGateResult {
  const strict = strictModeEnabled();
  const errors = [...strictErrors, ...(strict ? warnings : [])];
  const finalWarnings = strict ? [] : warnings;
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

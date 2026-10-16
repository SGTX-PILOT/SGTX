// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Governor Enforcement Helper
// ═══════════════════════════════════════════════════════════════════════════════
// P0 SECURITY FIX (Finding 4): This helper makes it trivial for mutation
// route handlers to enforce Governor decisions. Instead of each route
// implementing its own Governor call, routes import `requireGovernor()`
// and call it at the top of their handler.
//
// Usage:
//   const govResult = await requireGovernor(req, {
//     action: "contract.lock",
//     actorGtid: body.signerGtid,
//     resourceUstn: body.ustn,
//     payload: body,
//   });
//   if (govResult) return govResult; // DENY or CONDITIONAL → return to client
//   // ALLOW → handler proceeds normally
//
// The helper returns null on ALLOW (handler continues) or a NextResponse
// on DENY (403) / CONDITIONAL (200 with conditions).
// ═══════════════════════════════════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { governorDecide } from "@/lib/sgtx/governor";
import { logger } from "@/lib/sgtx/logger";

export interface RequireGovernorOptions {
  action: string;            // e.g. "contract.lock", "clearance.approve"
  actorGtid?: string;        // signer GTID from request body
  actorEmployeeId?: string;  // employee ID from session
  traderMode?: string;      // "BUY" | "SELL" | "DUAL"
  resourceUstn?: string;     // USTN being operated on
  payload?: any;             // the full request body (bound to decision)
}

/**
 * Enforce a Governor decision on a mutation operation.
 *
 * Returns:
 *   - null → ALLOW (handler should proceed normally)
 *   - NextResponse → DENY (403) or CONDITIONAL (200 with conditions) or ERROR (500)
 *
 * The handler should call this at the top and return immediately if non-null:
 *   const gov = await requireGovernor(req, { action: "...", ... });
 *   if (gov) return gov;
 */
export async function requireGovernor(
  req: Request,
  opts: RequireGovernorOptions
): Promise<NextResponse | null> {
  try {
    const result = await governorDecide({
      action: opts.action,
      actorGtid: opts.actorGtid,
      actorEmployeeId: opts.actorEmployeeId,
      traderMode: opts.traderMode,
      resourceUstn: opts.resourceUstn,
      payload: opts.payload,
    });

    if (result.verdict === "DENY") {
      logger.warn("[governor] DENY", {
        action: opts.action,
        actorGtid: opts.actorGtid,
        ustn: opts.resourceUstn,
        decisionId: result.decisionId,
        loomHash: result.loomHash,
      });
      return NextResponse.json(
        {
          error: "Governor DENY",
          decisionId: result.decisionId,
          verdict: "DENY",
          conditions: result.conditions,
          tenantMessage: result.tenantMessage,
          loomHash: result.loomHash,
        },
        { status: 403 }
      );
    }

    if (result.verdict === "CONDITIONAL" && result.conditions.length > 0) {
      // CONDITIONS must be met — return them so the client can resolve
      logger.info("[governor] CONDITIONAL", {
        action: opts.action,
        actorGtid: opts.actorGtid,
        ustn: opts.resourceUstn,
        decisionId: result.decisionId,
        conditions: result.conditions.map(c => c.condition_id),
      });
      return NextResponse.json(
        {
          warning: "Governor CONDITIONAL — conditions must be met",
          decisionId: result.decisionId,
          verdict: "CONDITIONAL",
          conditions: result.conditions,
          tenantMessage: result.tenantMessage,
          loomHash: result.loomHash,
        },
        { status: 200 }
      );
    }

    // ALLOW — log for audit trail
    logger.info("[governor] ALLOW", {
      action: opts.action,
      actorGtid: opts.actorGtid,
      ustn: opts.resourceUstn,
      decisionId: result.decisionId,
      loomHash: result.loomHash,
    });

    return null; // Handler proceeds normally
  } catch (e: any) {
    // P0 FIX: Fail CLOSED — if the Governor itself errors, DENY the operation.
    // This is the correct security posture: when in doubt, block.
    logger.error("[governor] ERROR — failing closed", {
      action: opts.action,
      error: e?.message,
    });
    return NextResponse.json(
      {
        error: "Governor evaluation failed — operation blocked (fail-closed)",
        action: opts.action,
      },
      { status: 503 }
    );
  }
}

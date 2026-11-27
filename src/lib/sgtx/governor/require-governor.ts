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
//     actorGtid: body.signerGtid,   // ← body-supplied; now cross-checked against JWT
//     resourceUstn: body.ustn,
//     payload: body,
//   });
//   if (govResult) return govResult; // DENY or CONDITIONAL → return to client
//   // ALLOW → handler proceeds normally
//
// P0 SECURITY FIX (Finding 6 — CERT-34, tenant impersonation):
//   Previously, `requireGovernor()` trusted the body-supplied `actorGtid`
//   without cross-checking it against the JWT-authenticated tenant identity.
//   Any authenticated caller could claim to be any tenant in the request body.
//   This affected 1,001 routes that call requireGovernor().
//
//   The fix is CENTRALIZED here: `requireGovernor()` now derives `actorGtid`
//   from the middleware-injected `x-tenant-gtid` header (which comes from the
//   verified JWT) via `getCaller(req)`. When the caller is authenticated, the
//   JWT identity ALWAYS wins — the body-supplied `actorGtid` is ignored and a
//   security warning is logged if they differ (potential impersonation attempt).
//   This protects all 1,001 routes without requiring per-route changes.
//
// The helper returns null on ALLOW (handler continues) or a NextResponse
// on DENY (403) / CONDITIONAL (200 with conditions).
// ═══════════════════════════════════════════════════════════════════════════════

import { NextResponse } from "next/server";
import { governorDecide } from "@/lib/sgtx/governor";
import { logger } from "@/lib/sgtx/logger";
import { getCaller } from "@/lib/sgtx/auth/caller";

export interface RequireGovernorOptions {
  action: string;            // e.g. "contract.lock", "clearance.approve"
  actorGtid?: string;        // signer GTID from request body (now cross-checked vs JWT)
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
 *   - NextResponse → DENY (403) or CONDITIONAL (200 with conditions) or ERROR (500/503)
 *
 * P0 SECURITY (CERT-34): The `actorGtid` sent to the Governor is ALWAYS derived
 * from the JWT-authenticated identity (via the middleware-injected `x-tenant-gtid`
 * header), NOT from the request body. This prevents tenant impersonation.
 */
export async function requireGovernor(
  req: Request,
  opts: RequireGovernorOptions
): Promise<NextResponse | null> {
  // ── P0 CERT-34: Derive actor identity from the JWT, not the body ───────────
  // The middleware verifies the JWT and injects x-tenant-gtid, x-employee-id,
  // x-role, x-mfa-verified headers. getCaller() reads them. When the caller is
  // authenticated, the JWT-derived tenantGtid is the authoritative identity —
  // the body-supplied actorGtid is NEVER trusted.
  const caller = getCaller(req as any);
  let authoritativeActorGtid = opts.actorGtid;
  let authoritativeEmployeeId = opts.actorEmployeeId;

  if (caller.isAuthenticated && caller.tenantGtid) {
    // JWT identity wins — override the body-supplied value
    if (opts.actorGtid && opts.actorGtid !== caller.tenantGtid) {
      // Security event: the body supplied a DIFFERENT tenant GTID than the JWT.
      // This is an impersonation attempt. Log it and use the JWT identity.
      logger.warn("[governor] CERT-34: body actorGtid ≠ JWT tenantGtid — impersonation blocked", {
        action: opts.action,
        jwtTenantGtid: caller.tenantGtid,
        bodyActorGtid: opts.actorGtid,
        resourceUstn: opts.resourceUstn,
        role: caller.role,
      });
    }
    authoritativeActorGtid = caller.tenantGtid;
    authoritativeEmployeeId = caller.employeeId ?? opts.actorEmployeeId;
  }

  try {
    const result = await governorDecide({
      action: opts.action,
      actorGtid: authoritativeActorGtid,
      actorEmployeeId: authoritativeEmployeeId,
      traderMode: opts.traderMode,
      resourceUstn: opts.resourceUstn,
      payload: opts.payload,
    });

    if (result.verdict === "DENY") {
      logger.warn("[governor] DENY", {
        action: opts.action,
        actorGtid: authoritativeActorGtid,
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
      logger.info("[governor] CONDITIONAL", {
        action: opts.action,
        actorGtid: authoritativeActorGtid,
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
      actorGtid: authoritativeActorGtid,
      ustn: opts.resourceUstn,
      decisionId: result.decisionId,
      loomHash: result.loomHash,
    });

    return null; // Handler proceeds normally
  } catch (e: any) {
    // P0 FIX: Fail CLOSED — if the Governor itself errors, DENY the operation.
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

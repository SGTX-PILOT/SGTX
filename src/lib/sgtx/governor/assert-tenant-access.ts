// P0 FIX (F-006/F-007): IDOR prevention helper
// Compares the JWT-authenticated tenant GTID with the body-supplied tenant GTID
// to prevent cross-tenant access (IDOR). Routes that accept tenantGtid from
// the request body MUST call this helper before using the body value.
//
// R1 SAFETY-NET WIRING (renovation/r1-safety-net): `assertTenantAccess`
// existed but was imported NOWHERE — it was dead code. It is now wired into
// the tenant-isolation boundary via `requireSameTenant()` below and enforced
// by tests/tenant-isolation/assert-tenant-access.test.ts (unit + boundary
// validation) and tests/tenant-isolation/body-tenant-coverage.test.ts
// (static CI enforcement: every /api/sgtx route that reads a body-supplied
// tenantGtid must call it or carry a documented exemption).

import { NextRequest, NextResponse } from "next/server";
import { getCaller } from "@/lib/sgtx/auth/caller";

interface SessionPayload {
  sub: string;
  tenantGtid?: string;
  role?: string;
  [key: string]: any;
}

/**
 * Assert that the session's tenant GTID matches the body-supplied GTID.
 * Returns null if access is allowed, or a 403 NextResponse if denied.
 *
 * Usage in route handlers:
 *   const idor = assertTenantAccess(session, body.tenantGtid);
 *   if (idor) return idor;
 */
export function assertTenantAccess(
  session: SessionPayload,
  bodyTenantGtid: string,
): NextResponse | null {
  const jwtGtid = session.tenantGtid || session.sub;
  const isAdmin = session.role === "ADMIN" || session.role === "SGTX_ADMIN";

  // Admins can access any tenant's data
  if (isAdmin) return null;

  // If the body supplies a different tenant GTID than the JWT, deny
  if (bodyTenantGtid && bodyTenantGtid !== jwtGtid) {
    return NextResponse.json(
      {
        error: `Cross-tenant access denied — your session (${jwtGtid}) does not match the requested tenant (${bodyTenantGtid})`,
        code: "IDOR_DENIED",
        session_gtid: jwtGtid,
      },
      { status: 403 },
    );
  }

  return null; // Access allowed
}

// ───────────────────────────────────────────────────────────────────────────────
// R1 route-level wrapper
// ───────────────────────────────────────────────────────────────────────────────

/**
 * Platform admin role codes that may legitimately operate across tenants.
 * The demo-login role vocabulary uses PLATFORM_ADMIN for the admin portal
 * (plus OWNER for tenant owners on /api/v1 routes); the original helper's
 * ADMIN / SGTX_ADMIN literals predate that vocabulary. The wrapper maps the
 * platform vocabulary onto the helper's admin exemption — the helper itself
 * is unchanged.
 */
const ADMIN_ROLE_CODES = new Set(["ADMIN", "SGTX_ADMIN", "PLATFORM_ADMIN", "OWNER"]);

/**
 * Route-handler convenience for the tenant-isolation boundary.
 *
 * Resolves the VERIFIED caller identity from the middleware-injected
 * `x-tenant-gtid` / `x-role` headers (which are only set after the JWT is
 * verified by src/proxy.ts) and cross-checks it against a request-supplied
 * tenant GTID using {@link assertTenantAccess}.
 *
 * Behavior:
 *   - Unauthenticated caller (no x-tenant-gtid): returns null. The middleware
 *     already enforces authentication on protected routes; public routes keep
 *     their existing (demo/onboarding) behavior. No behavior change.
 *   - Authenticated caller, same tenant: returns null (unchanged).
 *   - Authenticated caller, platform admin: returns null (admin exemption).
 *   - Authenticated caller targeting a DIFFERENT tenant: 403 IDOR_DENIED.
 *
 * Usage:
 *   const idor = requireSameTenant(req, body.tenantGtid);
 *   if (idor) return idor;
 */
export function requireSameTenant(
  req: NextRequest,
  bodyTenantGtid: string | undefined | null,
): NextResponse | null {
  if (!bodyTenantGtid) return null;
  const caller = getCaller(req);
  if (!caller.isAuthenticated || !caller.tenantGtid) return null;
  const session: SessionPayload = {
    sub: caller.tenantGtid,
    tenantGtid: caller.tenantGtid,
    role: ADMIN_ROLE_CODES.has(caller.role) ? "ADMIN" : caller.role,
  };
  return assertTenantAccess(session, String(bodyTenantGtid));
}

export default assertTenantAccess;

// P0 FIX (F-006/F-007): IDOR prevention helper
// Compares the JWT-authenticated tenant GTID with the body-supplied tenant GTID
// to prevent cross-tenant access (IDOR). Routes that accept tenantGtid from
// the request body MUST call this helper before using the body value.

import { NextResponse } from "next/server";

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

export default assertTenantAccess;

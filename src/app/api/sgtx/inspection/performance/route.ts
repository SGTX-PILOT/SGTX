// GET /api/sgtx/inspection/performance?agencyGtid=X
//
// Returns aggregated inspection agency performance metrics — combining the
// latest InspectionAgencyPerformance row with live accreditation counts.
//
// SECURITY HOTFIX (2026-11-25, CERT-8): this route was previously listed in
// PUBLIC_ROUTES and returned agency performance rollups (acceptance rate,
// override rate, dispute rate, rating, accreditation counts) for ANY
// ?agencyGtid= value with no authentication — an unauthenticated
// cross-tenant data exposure. It is now a protected route:
//
//   * Authentication — the proxy middleware (src/proxy.ts) verifies the
//     session JWT and rejects unauthenticated callers with 401 before this
//     handler runs.
//   * Authorization — the caller's verified tenant GTID (middleware-injected
//     x-tenant-gtid, derived from the JWT and OVERWRITTEN on the protected
//     path, so it cannot be spoofed by client-supplied headers) must equal
//     the requested agencyGtid. Anything else is 403 TENANT_SCOPE_VIOLATION.
//   * No admin bypass — platform-admin cross-tenant reads of agency
//     performance are intentionally NOT granted here. If a governance-
//     approved admin or counterparty view is ever needed it must be added
//     as an explicitly reviewed rule, not a blanket exemption.
//
// Query params:
//   ?agencyGtid=GTID-AGENCY-...    (required, must match the caller's tenant)
//
// Response:
//   { agencyGtid, totalInspections, acceptanceRate, overrideRate, disputeRate,
//     rating, activeAccreditations, verifiedAccreditations, lastAssessment }

import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { rollupAgencyPerformance } from "@/lib/sgtx/inspection";

import { mapDomainError } from "@/lib/sgtx/http-error-map";

// Tenant-scoped data must never be cached by intermediaries.
const NO_STORE = { "Cache-Control": "no-store" } as const;

export async function GET(req: NextRequest) {
  try {
    // Verified caller identity: injected by the proxy middleware from the
    // session JWT. On this protected path the middleware overwrites any
    // client-supplied value, so this header cannot be spoofed. A missing
    // header means the request did not pass the middleware's verified
    // path — fail closed.
    const callerTenantGtid = req.headers.get("x-tenant-gtid");
    if (!callerTenantGtid) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: NO_STORE },
      );
    }

    const url = new URL(req.url);
    const agencyGtid = url.searchParams.get("agencyGtid");
    if (!agencyGtid) {
      return NextResponse.json(
        { error: "Missing required query param: agencyGtid" },
        { status: 400, headers: NO_STORE },
      );
    }

    // Tenant-scope authorization: the requested agency must be the caller's
    // own tenant. This preserves an agency's access to its own performance
    // data while closing the unauthenticated + cross-tenant enumeration
    // vector.
    if (agencyGtid !== callerTenantGtid) {
      return NextResponse.json(
        {
          error: `Cross-tenant access denied — your session (${callerTenantGtid}) is not authorized for agency ${agencyGtid}`,
          code: "TENANT_SCOPE_VIOLATION",
          param: "agencyGtid",
          session_gtid: callerTenantGtid,
        },
        { status: 403, headers: NO_STORE },
      );
    }

    const rollup = await rollupAgencyPerformance(agencyGtid);
    return NextResponse.json(rollup, { headers: NO_STORE });
  } catch (e: any) {
    logger.error("[inspection/performance] error", { error: e?.message || String(e) });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

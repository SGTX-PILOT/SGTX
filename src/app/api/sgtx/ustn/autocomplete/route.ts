import { NextRequest, NextResponse } from "next/server";
import { autocompleteUstns, checkRateLimit } from "@/lib/sgtx/ustn";
import { verifyToken } from "@/lib/v1/auth";

// GET /api/sgtx/ustn/autocomplete?query=...&tenant=...  (Part 3.10 — trie-like search)
//
// Task 4-c hardening — this route is in the proxy PUBLIC_ROUTES list and
// previously enumerated ANY supplied tenant's USTNs for anonymous callers
// (the `tenant` param was caller-controlled and unauthenticated).
//
// Access model now:
//   * SGTX_ENABLE_DEMO_LOGIN=true → demo mode: previous behavior preserved
//     verbatim (tenant param required, rate-limited per tenant param) so the
//     operator demo keeps working.
//   * Otherwise the caller must be authenticated:
//       - a `sgtx-session` cookie or Bearer JWT, verified server-side with
//         verifyToken(), or
//       - the `x-tenant-gtid` header the middleware injects for verified
//         tokens on public routes.
//     Neither present → 401.
//   * The `tenant` param must equal the authenticated caller's own gtid (or
//     be omitted — it then defaults to the caller). Cross-tenant enumeration
//     is rejected with 403. Rate limiting keys on the CALLER, not the query
//     param, so buckets cannot be multiplied by rotating the param.
export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get("query") || "";
  const tenantParam = req.nextUrl.searchParams.get("tenant");

  // ── Demo mode: allow as-is (operator demo) ──
  if (process.env.SGTX_ENABLE_DEMO_LOGIN === "true") {
    if (!tenantParam) return NextResponse.json({ error: "tenant required" }, { status: 400 });
    const rl = checkRateLimit(tenantParam);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded (100/min)", resetIn: rl.resetIn },
        { status: 429 },
      );
    }
    const results = await autocompleteUstns(query, tenantParam);
    return NextResponse.json({ results, rateLimit: { remaining: rl.remaining, resetIn: rl.resetIn } });
  }

  // ── Resolve the caller ──
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "");
  const sessionCookie = req.cookies.get("sgtx-session")?.value || "";
  const token = bearer || sessionCookie;

  let callerGtid: string | null = null;
  if (token) {
    const payload = verifyToken(token);
    if (!payload) {
      return NextResponse.json(
        { error: "Authentication required — invalid or expired session" },
        { status: 401 },
      );
    }
    callerGtid = String(payload.tenantGtid || payload.sub || "");
  } else {
    // No credential: accept the middleware-injected x-tenant-gtid header
    // (present only when a verified token accompanied the request).
    const headerGtid = req.headers.get("x-tenant-gtid");
    if (!headerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    callerGtid = headerGtid;
  }
  if (!callerGtid) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  // ── Tenant scoping: callers may enumerate only their OWN USTNs ──
  if (tenantParam && tenantParam !== callerGtid) {
    return NextResponse.json(
      { error: "Forbidden — tenant parameter must match the authenticated caller" },
      { status: 403 },
    );
  }
  const tenant = tenantParam || callerGtid;

  const rl = checkRateLimit(callerGtid);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded (100/min)", resetIn: rl.resetIn },
      { status: 429 },
    );
  }
  const results = await autocompleteUstns(query, tenant);
  return NextResponse.json({ results, rateLimit: { remaining: rl.remaining, resetIn: rl.resetIn } });
}

import { NextRequest, NextResponse } from "next/server";
import { resolveUSTN } from "@/lib/sgtx/ustn";
import { verifyToken } from "@/lib/v1/auth";
import { db } from "@/lib/db";

// GET /api/sgtx/ustn/resolve?ustn=...&role=buyer  (Part 3.5 — role-filtered)
//
// Task 4-c hardening — this route is in the proxy PUBLIC_ROUTES list, so the
// middleware passes anonymous callers straight through, and the previous
// implementation trusted a SELF-DECLARED `role` query param: role=seller or
// role=financier returned the full USTN master object (commercial terms,
// payment plan, risk assessment, documents) to anyone who asked.
//
// Access model now:
//   * SGTX_ENABLE_DEMO_LOGIN=true → demo mode: previous behavior preserved
//     verbatim (self-declared role, default buyer) — the operator demo
//     depends on it.
//   * Otherwise the caller must present a credential:
//       - a `sgtx-session` cookie or Bearer JWT, verified server-side with
//         verifyToken() → the VERIFIED caller gtid, or
//       - the `x-tenant-gtid` header the middleware injects for verified
//         tokens on public routes (accepted per the task's check, but treated
//         as UNVERIFIED — it can never raise the caller's role).
//     Neither present → 401.
//   * The role is DERIVED from the caller's binding to the trade parties
//     (seller / buyer); every other caller — including unverified
//     header-only callers — gets the least-privileged "buyer" view. The
//     `role` query param is ignored outside demo mode.
export async function GET(req: NextRequest) {
  const ustn = req.nextUrl.searchParams.get("ustn");
  if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

  // ── Demo mode: allow as-is (operator demo) ──
  if (process.env.SGTX_ENABLE_DEMO_LOGIN === "true") {
    const role = req.nextUrl.searchParams.get("role") || "buyer";
    const result = await resolveUSTN(ustn, role);
    if (result.error) return NextResponse.json(result, { status: 404 });
    return NextResponse.json(result);
  }

  // ── Resolve the caller ──
  const authHeader = req.headers.get("authorization") || "";
  const bearer = authHeader.replace(/^Bearer\s+/i, "");
  const sessionCookie = req.cookies.get("sgtx-session")?.value || "";
  const token = bearer || sessionCookie;

  let callerGtid: string | null = null; // VERIFIED caller (JWT payload)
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
    // (set only when a verified token was presented) — anything else is 401.
    const headerGtid = req.headers.get("x-tenant-gtid");
    if (!headerGtid) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    // header-only callers stay UNVERIFIED — role derivation is skipped below.
  }

  // ── Derive the role from the caller's binding to the trade parties ──
  // A verified caller bound to the trade gets its party view; everyone else
  // gets the least-privileged buyer view.
  let role = "buyer";
  if (callerGtid) {
    try {
      const trade = await db.trade.findUnique({
        where: { ustn },
        select: { buyerGtid: true, sellerGtid: true },
      });
      if (trade) {
        if (callerGtid === trade.sellerGtid) role = "seller";
        else if (callerGtid === trade.buyerGtid) role = "buyer";
      }
    } catch {
      // Binding lookup failed — keep the least-privileged buyer view.
    }
  }

  const result = await resolveUSTN(ustn, role);
  if (result.error) return NextResponse.json(result, { status: 404 });
  return NextResponse.json(result);
}

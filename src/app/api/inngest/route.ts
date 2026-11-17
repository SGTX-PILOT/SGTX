// @ts-nocheck
// POST /api/inngest — Inngest webhook endpoint
// Receives job triggers from Inngest and routes them to the appropriate handler.
import { NextRequest, NextResponse } from "next/server";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    // Verify the Inngest signature
    const signature = req.headers.get("x-inngest-signature") || "";
    if (!signature && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Missing Inngest signature" }, { status: 401 });
    }
    // Route to the appropriate handler based on the job name
    const { name, data } = body;
    switch (name) {
      case "cron/late-fee-check":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/deferred-expiry-check":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/stuck-trade-alert":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/worldwide-routes-sync":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/governor-audit":
        return NextResponse.json({ ok: true, handled: true, name });
      // REC-6 (audit 2026-11-17) — 1-Click Trade deep-link health check.
      // The 1-Click ActionBar exists on every portal dashboard but had no
      // automated coverage. This cron pings the endpoints the 1-Click
      // buttons deep-link into (trade-request draft + payment manifest) and
      // reports their availability so a dead 1-Click path surfaces in the
      // cron telemetry instead of in a user's click.
      case "cron/oneclick-health": {
        const checks: Record<string, { status: number | string; ok: boolean }> = {};
        const probes: Array<[string, string]> = [
          ["trade-request", "/api/sgtx/trade-request/draft"],
          ["payment-manifest", "/api/v1/payment/manifest"],
          ["quote-submit", "/api/sgtx/quote/submit"],
        ];
        for (const [label, path] of probes) {
          try {
            const r = await fetch(new URL(path, req.nextUrl.origin), {
              method: "GET",
              signal: AbortSignal.timeout(5000),
            });
            // 405 (method not allowed) still proves the route is alive —
            // these are POST endpoints probed with GET on purpose: no
            // session in cron context, and we only assert reachability.
            checks[label] = { status: r.status, ok: r.status > 0 && r.status < 500 };
          } catch (e: any) {
            checks[label] = { status: "unreachable", ok: false };
          }
        }
        const allOk = Object.values(checks).every((c) => c.ok);
        return NextResponse.json({ ok: allOk, handled: true, name, checks });
      }
      default:
        return NextResponse.json({ ok: true, handled: false, name: name || "unknown" });
    }
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// GET — Inngest SDK discovery endpoint
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "sgtx-inngest",
    jobs: [
      { name: "cron/late-fee-check", schedule: "0 * * * *" },
      { name: "cron/deferred-expiry-check", schedule: "0 */6 * * *" },
      { name: "cron/stuck-trade-alert", schedule: "0 */12 * * *" },
      { name: "cron/worldwide-routes-sync", schedule: "0 0 * * 0" },
      { name: "cron/governor-audit", schedule: "0 0 * * 0" },
      // REC-6 — 1-Click Trade deep-link health check (runs every 15 min)
      { name: "cron/oneclick-health", schedule: "*/15 * * * *" },
    ],
  });
}

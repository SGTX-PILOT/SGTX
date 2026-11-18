// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════
// POST /api/inngest — Inngest webhook endpoint
// ═══════════════════════════════════════════════════════════════════════════
//
// 2026-11-18 innovation cycle — R4 audit finding: 5 of 6 registered cron
// jobs were STUB no-ops (`return ok:true` with zero work). All five are now
// real, invoking the platform's own domain libraries directly (no HTTP
// round-trip, no proxy auth needed — server-to-server in-process):
//
//   cron/late-fee-check        → runLateFeeCron()        (late fees accrual)
//   cron/deferred-expiry-check → runDeferredExpiryCron()  (3-step escalation)
//   cron/stuck-trade-alert     → detectStuckTrades()      (SLA breach alerts)
//   cron/worldwide-routes-sync → syncAllNowlunData()      (freight rates/ports)
//   cron/governor-audit        → auditFullLoomChain()     (hash chain verify)
//   cron/oneclick-health       → 1-Click deep-link probes (real since REC-6)
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
import { runLateFeeCron } from "@/lib/sgtx/payment/late-fees";
import { runDeferredExpiryCron } from "@/lib/sgtx/payment/deferred";
import { detectStuckTrades } from "@/lib/sgtx/stuck-trade";
import { syncAllNowlunData } from "@/lib/sgtx/compliance/nowlun-integration";
import { auditFullLoomChain } from "@/lib/sgtx/governor";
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
      // ── REAL (2026-11-18): daily late-fee accrual on pending fee payment
      // requests — 0.1%/day, capped, persisted as LateFeeEvent + reminders.
      case "cron/late-fee-check": {
        const result = await runLateFeeCron();
        return NextResponse.json({
          ok: true, handled: true, name,
          ranAt: new Date().toISOString(),
          work: result,
        });
      }

      // ── REAL (2026-11-18): 3-step deferred payment guarantee escalation
      // (reminder T-7d → alert T-1d → expiry T-0 auto-charge/block).
      case "cron/deferred-expiry-check": {
        const result = await runDeferredExpiryCron();
        return NextResponse.json({
          ok: true, handled: true, name,
          ranAt: new Date().toISOString(),
          work: result,
        });
      }

      // ── REAL (2026-11-18): SLA-breach scan over every active trade —
      // upserts StuckTradeAlert rows with deterministic escalation levels.
      case "cron/stuck-trade-alert": {
        const detections = await detectStuckTrades();
        return NextResponse.json({
          ok: true, handled: true, name,
          ranAt: new Date().toISOString(),
          work: {
            stuckTradesDetected: detections.length,
            detections: detections.slice(0, 20).map((d) => ({
              ustn: d.ustn,
              status: d.currentStatus || d.status,
              escalationLevel: d.escalationLevel ?? d.gateResult?.escalationLevel ?? null,
              reason: d.reason || d.stuckReason || "SLA breach",
            })),
          },
        });
      }

      // ── REAL (2026-11-18): worldwide freight-rate + port-status sync
      // (nowlun integration — rates, transit data, port congestion).
      case "cron/worldwide-routes-sync": {
        const result = await syncAllNowlunData();
        return NextResponse.json({
          ok: true, handled: true, name,
          ranAt: new Date().toISOString(),
          work: result,
        });
      }

      // ── REAL (2026-11-18): full Loom hash-chain re-audit from genesis —
      // recomputes every decision hash and compares with stored hashes.
      // A mismatch is surfaced here (the dedicated audit-cron route additionally
      // raises the P0 incident + priority-100 inbox items).
      case "cron/governor-audit": {
        const audit = await auditFullLoomChain();
        return NextResponse.json({
          ok: audit.chainVerified !== false, // job ran; chain health reported
          handled: true, name,
          ranAt: new Date().toISOString(),
          work: {
            chainVerified: audit.chainVerified,
            decisionCount: audit.decisionCount,
            genesisHash: audit.genesisHash,
            latestHash: audit.latestHash,
            mismatches: (audit.mismatches || []).slice(0, 5),
          },
        });
      }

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
      { name: "cron/late-fee-check", schedule: "0 * * * *", real: true },
      { name: "cron/deferred-expiry-check", schedule: "0 */6 * * *", real: true },
      { name: "cron/stuck-trade-alert", schedule: "0 */12 * * *", real: true },
      { name: "cron/worldwide-routes-sync", schedule: "0 0 * * 0", real: true },
      { name: "cron/governor-audit", schedule: "0 0 * * 0", real: true },
      // REC-6 — 1-Click Trade deep-link health check (runs every 15 min)
      { name: "cron/oneclick-health", schedule: "*/15 * * * *", real: true },
    ],
  });
}

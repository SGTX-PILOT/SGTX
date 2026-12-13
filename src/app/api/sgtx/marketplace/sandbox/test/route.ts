import { NextRequest, NextResponse } from "next/server";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
// POST /api/sgtx/marketplace/sandbox/test — Sandbox API test runner
// Body: { partnerGtid?, endpoint, payload }
//
// Proxies a partner's sandbox API call to the corresponding internal SGTX
// marketplace route and returns the response + timing. No production data
// is mutated — every proxied route is read-only or sandbox-scoped.
//
// Allowed endpoints (must match the SANDBOX_ENDPOINTS list in money/page.tsx):
//   POST /v1/partner/intent/analyze    → /api/sgtx/marketplace/intent/analyze
//   POST /v1/partner/trade/initiate    → /api/sgtx/marketplace/trade/initiate
//   GET  /v1/partner/suppliers/match   → /api/sgtx/marketplace/suppliers/match
//   GET  /v1/partner/analytics         → /api/sgtx/marketplace/analytics
//
// v18 §16.8.14 Tab 5 (Integration Guide & Test Sandbox).

const DEFAULT_PARTNER_GTID = "SGTX-ZZ-MKT-000001-C3D4";
const PROXY_TIMEOUT_MS = 15_000;

// Allowlist mapping partner-facing endpoint → internal route + HTTP method.
const ENDPOINT_MAP: Record<string, { path: string; method: "GET" | "POST" }> = {
  "POST /v1/partner/intent/analyze": { path: "/api/sgtx/marketplace/intent/analyze", method: "POST" },
  "POST /v1/partner/trade/initiate": { path: "/api/sgtx/marketplace/trade/initiate", method: "POST" },
  "GET /v1/partner/suppliers/match": { path: "/api/sgtx/marketplace/suppliers/match", method: "GET" },
  "GET /v1/partner/analytics": { path: "/api/sgtx/marketplace/analytics", method: "GET" },
};

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}) as Record<string, unknown>);
    const govResult = await requireGovernor(req, {
      action: "sgtx.marketplace.sandbox.test",
      actorGtid: (body as any)?.actorGtid || (body as any)?.signerGtid,
      resourceUstn: (body as any)?.ustn,
      payload: body,
    });
    if (govResult) return govResult;

    const partnerGtid = String((body as any).partnerGtid || DEFAULT_PARTNER_GTID);
    const endpoint = String((body as any).endpoint || "").trim();
    const payload = (body as any).payload;

    if (!endpoint) {
      return NextResponse.json({ error: "endpoint required" }, { status: 400 });
    }
    const mapped = ENDPOINT_MAP[endpoint];
    if (!mapped) {
      return NextResponse.json(
        { error: `Unsupported endpoint. Allowed: ${Object.keys(ENDPOINT_MAP).join(", ")}` },
        { status: 400 },
      );
    }

    const partner = await db.marketplacePartner.findUnique({ where: { partnerGtid } });
    if (!partner) {
      return NextResponse.json({ error: "partner not found" }, { status: 404 });
    }

    // Build the internal proxy URL. The sandbox runs against the same origin
    // so the partner's auth context (resolved by middleware on the original
    // request) carries through via the internal fetch.
    const base = new URL(req.url).origin;
    const proxyUrl = new URL(mapped.path, base);
    if (mapped.method === "GET" && payload && typeof payload === "object") {
      for (const [k, v] of Object.entries(payload as Record<string, unknown>)) {
        if (v !== undefined && v !== null) proxyUrl.searchParams.set(k, String(v));
      }
    }

    const t0 = Date.now();
    let internalStatus = 0;
    let internalBody: unknown = null;
    let errorMsg: string | null = null;

    try {
      const init: RequestInit = {
        method: mapped.method,
        headers: {
          "Content-Type": "application/json",
          // Forward the partner's identity so the internal route can scope
          // its response to this partner (matches the X-tenant-gtid pattern
          // used by the middleware JWT-derived identity headers).
          "X-tenant-gtid": partnerGtid,
        },
        signal: AbortSignal.timeout(PROXY_TIMEOUT_MS),
      };
      if (mapped.method === "POST") init.body = JSON.stringify(payload ?? {});
      const res = await fetch(proxyUrl.toString(), init);
      internalStatus = res.status;
      internalBody = await res.json().catch(() => null);
    } catch (e: any) {
      errorMsg = e?.name === "TimeoutError" ? "Proxied request timed out" : (e?.message || "Proxy failed");
    }
    const responseMs = Date.now() - t0;

    return NextResponse.json({
      ok: true,
      endpoint,
      method: mapped.method,
      proxiedTo: mapped.path,
      payload,
      response: internalBody,
      responseStatus: internalStatus,
      responseMs,
      sandbox: true,
      error: errorMsg,
      partner: { partnerGtid: partner.partnerGtid, partnerName: partner.partnerName },
    });
  } catch (e: any) {
    logger.error("[marketplace/sandbox/test] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

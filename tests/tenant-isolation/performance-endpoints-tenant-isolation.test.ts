// ═══════════════════════════════════════════════════════════════════════════════
// SECURITY HOTFIX (2026-11-25) — CERT-8 tenant isolation for the performance
// rollup endpoints (inspection agency + broker liability)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Both endpoints were previously listed in PUBLIC_ROUTES and returned
// performance rollups for any ?agencyGtid= / ?brokerGtid= value WITHOUT
// authentication — an unauthenticated cross-tenant data exposure.
//
// This matrix verifies the hotfix end to end, at every boundary:
//
//   Middleware boundary (real proxy() invocation with real signed JWTs):
//     1. Unauthenticated request               → 401
//     2. Invalid token                         → 401
//     3. Authenticated same-tenant request     → passthrough + verified identity
//     4. Spoofed x-tenant-gtid header          → overwritten with the JWT value
//     5. Spoofed x-role header                 → overwritten with the JWT value
//
//   Handler boundary (real route GET invocation):
//     6. Missing verified-identity header      → 401 (fail closed)
//     7. Same-tenant request                   → 200 + rollup shape + no-store
//     8. Cross-tenant request                  → 403 TENANT_SCOPE_VIOLATION
//     9. Low-privilege role, cross-tenant      → 403 (no role escapes the boundary)
//    10. PLATFORM_ADMIN, cross-tenant          → 403 (no blanket admin exemption)
//    11. Missing query param                   → 400
//
//   Source pins (regression guards):
//    12. The two routes must not be re-added to PUBLIC_ROUTES.
//    13. Both handlers must keep the tenant-scope enforcement.

import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";

const ROOT = process.cwd();
const TENANT_A = "SGTX-EG-AGY-002139-7F3A";
const TENANT_B = "SGTX-DE-BRK-001234-5B6C";

const TEST_SESSION_SECRET = "test-session-secret-32-chars-aaaaaa";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function signJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", TEST_SESSION_SECRET).update(header + "." + body).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function tokenFor(tenantGtid: string, role: string): string {
  return signJwt({ sub: `${tenantGtid}:emp1`, tenantGtid, role, type: "access", csrf: "csrf-test" });
}

function makeReq(url: string, headers: Record<string, string>): NextRequest {
  return new NextRequest(new URL(`http://localhost${url}`), { headers, method: "GET" });
}

/** Downstream request headers the middleware would deliver (x-middleware-request-*). */
function downstreamHeaders(res: Response): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of res.headers.entries()) {
    if (k.startsWith("x-middleware-request-")) out[k.replace("x-middleware-request-", "")] = v;
  }
  return out;
}

type ProxyFn = (req: NextRequest) => Promise<Response>;
type Handler = (req: NextRequest) => Promise<Response>;

let proxyFn: ProxyFn;
let inspectionGet: Handler;
let brokerGet: Handler;

beforeAll(async () => {
  // Environment must be configured BEFORE importing the modules under test:
  // the proxy resolves SGTX_SESSION_SECRET for token verification and the
  // route handlers transitively import the Prisma client at module scope.
  process.env.NODE_ENV = "test";
  process.env.SGTX_SESSION_SECRET = TEST_SESSION_SECRET;
  process.env.SGTX_REFRESH_SECRET = TEST_SESSION_SECRET;
  if (!process.env.DATABASE_URL) process.env.DATABASE_URL = "file:./db/hotfix-test.db";
  delete process.env.CRON_SECRET; // cron routes fail closed without it — not under test here

  const proxyMod = (await import("../../src/proxy")) as unknown as { proxy: ProxyFn };
  proxyFn = proxyMod.proxy;
  const inspectionMod = (await import("../../src/app/api/sgtx/inspection/performance/route")) as unknown as { GET: Handler };
  inspectionGet = inspectionMod.GET;
  const brokerMod = (await import("../../src/app/api/sgtx/broker-liability/performance/route")) as unknown as { GET: Handler };
  brokerGet = brokerMod.GET;
});

// ─────────────────────────────────────────────────────────────────────────────
// Part 1 — Middleware boundary (real proxy() invocation)
// ─────────────────────────────────────────────────────────────────────────────

function middlewareBoundarySuite(label: string, path: string, param: string): void {
  describe(`hotfix: middleware boundary — ${label}`, () => {
    it("1. unauthenticated request is rejected with 401", async () => {
      const res = await proxyFn(makeReq(`${path}?${param}=${TENANT_A}`, {}));
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toContain("Authentication required");
    });

    it("2. an invalid token is rejected with 401", async () => {
      const res = await proxyFn(makeReq(`${path}?${param}=${TENANT_A}`, { authorization: "Bearer not-a-jwt" }));
      expect(res.status).toBe(401);
    });

    it("3. authenticated same-tenant request passes through with the verified identity", async () => {
      const res = await proxyFn(makeReq(`${path}?${param}=${TENANT_A}`, { authorization: `Bearer ${tokenFor(TENANT_A, "QC")}` }));
      expect(res.status).toBe(200);
      expect(res.headers.get("x-middleware-next")).toBe("1");
      const down = downstreamHeaders(res);
      expect(down["x-tenant-gtid"]).toBe(TENANT_A);
    });

    it("4. a spoofed x-tenant-gtid header cannot shift the verified identity", async () => {
      const res = await proxyFn(
        makeReq(`${path}?${param}=${TENANT_A}`, {
          authorization: `Bearer ${tokenFor(TENANT_A, "QC")}`,
          "x-tenant-gtid": TENANT_B,
        }),
      );
      expect(res.status).toBe(200);
      const down = downstreamHeaders(res);
      expect(down["x-tenant-gtid"]).toBe(TENANT_A); // verified JWT wins over the spoof
    });

    it("5. a spoofed x-role header cannot escalate the verified role", async () => {
      const res = await proxyFn(
        makeReq(`${path}?${param}=${TENANT_A}`, {
          authorization: `Bearer ${tokenFor(TENANT_A, "USER")}`,
          "x-role": "PLATFORM_ADMIN",
        }),
      );
      expect(res.status).toBe(200);
      const down = downstreamHeaders(res);
      expect(down["x-role"]).toBe("USER"); // verified JWT wins over the spoof
    });
  });
}

middlewareBoundarySuite("inspection/performance", "/api/sgtx/inspection/performance", "agencyGtid");
middlewareBoundarySuite("broker-liability/performance", "/api/sgtx/broker-liability/performance", "brokerGtid");

// ─────────────────────────────────────────────────────────────────────────────
// Part 2 — Handler boundary (real route GET invocation)
// ─────────────────────────────────────────────────────────────────────────────

function handlerBoundarySuite(label: string, path: string, param: string, get: () => Handler): void {
  describe(`hotfix: handler boundary — ${label}`, () => {
    it("6. a request without the verified-identity header fails closed with 401", async () => {
      const res = await get()(makeReq(`${path}?${param}=${TENANT_A}`, {}));
      expect(res.status).toBe(401);
      const body = await res.json();
      expect(body.error).toContain("Authentication required");
    });

    it("7. same-tenant request returns 200 with the rollup shape and no-store", async () => {
      const res = await get()(makeReq(`${path}?${param}=${TENANT_A}`, { "x-tenant-gtid": TENANT_A }));
      expect(res.status).toBe(200);
      const body = await res.json();
      // The rollup echoes the requested tenant and is a zeroed shape when no
      // data exists (the rollup helpers never throw for unknown GTIDs).
      expect(body[param]).toBe(TENANT_A);
      expect(res.headers.get("cache-control")).toBe("no-store");
    });

    it("8. cross-tenant request is denied with 403 TENANT_SCOPE_VIOLATION", async () => {
      const res = await get()(makeReq(`${path}?${param}=${TENANT_B}`, { "x-tenant-gtid": TENANT_A }));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.code).toBe("TENANT_SCOPE_VIOLATION");
      expect(body.param).toBe(param);
      expect(body.session_gtid).toBe(TENANT_A);
      expect(body.error).toContain(TENANT_B);
    });

    it("9. a low-privilege role cannot cross the tenant boundary", async () => {
      const res = await get()(
        makeReq(`${path}?${param}=${TENANT_B}`, { "x-tenant-gtid": TENANT_A, "x-role": "USER" }),
      );
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("TENANT_SCOPE_VIOLATION");
    });

    it("10. PLATFORM_ADMIN gets no blanket cross-tenant exemption on performance data", async () => {
      // Deliberate hotfix decision: no admin bypass on these rollups. Any
      // admin/counterparty visibility requirement must be added as an
      // explicitly reviewed rule, not a blanket exemption.
      const res = await get()(
        makeReq(`${path}?${param}=${TENANT_B}`, { "x-tenant-gtid": TENANT_A, "x-role": "PLATFORM_ADMIN" }),
      );
      expect(res.status).toBe(403);
      expect((await res.json()).code).toBe("TENANT_SCOPE_VIOLATION");
    });

    it("11. a missing query param returns 400", async () => {
      const res = await get()(makeReq(path, { "x-tenant-gtid": TENANT_A }));
      expect(res.status).toBe(400);
      const body = await res.json();
      expect(body.error).toContain(param);
    });
  });
}

handlerBoundarySuite("inspection/performance", "/api/sgtx/inspection/performance", "agencyGtid", () => inspectionGet);
handlerBoundarySuite("broker-liability/performance", "/api/sgtx/broker-liability/performance", "brokerGtid", () => brokerGet);

// ─────────────────────────────────────────────────────────────────────────────
// Part 3 — Source pins (regression guards)
// ─────────────────────────────────────────────────────────────────────────────

describe("hotfix: source pins (regression guards)", () => {
  const proxySrc = readFileSync(resolve(ROOT, "src/proxy.ts"), "utf-8");
  const inspectionSrc = readFileSync(resolve(ROOT, "src/app/api/sgtx/inspection/performance/route.ts"), "utf-8");
  const brokerSrc = readFileSync(resolve(ROOT, "src/app/api/sgtx/broker-liability/performance/route.ts"), "utf-8");

  it("12. the two performance routes are not re-added to PUBLIC_ROUTES", () => {
    // The quoted array-entry form only appears when a path is listed as a
    // public route. (The hotfix comments deliberately reference the paths
    // unquoted so this pin cannot be confused by documentation.)
    expect(proxySrc.includes(`"/api/sgtx/inspection/performance"`), "inspection/performance must not be public").toBe(false);
    expect(proxySrc.includes(`"/api/sgtx/broker-liability/performance"`), "broker-liability/performance must not be public").toBe(false);
  });

  it("13. both handlers keep the tenant-scope enforcement", () => {
    for (const [name, src] of [["inspection", inspectionSrc], ["broker-liability", brokerSrc]] as const) {
      expect(src.includes("x-tenant-gtid"), `${name} must read the verified identity header`).toBe(true);
      expect(src.includes("TENANT_SCOPE_VIOLATION"), `${name} must enforce the tenant scope`).toBe(true);
      expect(src.includes("no-store"), `${name} must set Cache-Control no-store`).toBe(true);
    }
  });
});

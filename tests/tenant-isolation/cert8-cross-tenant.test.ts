// ═══════════════════════════════════════════════════════════════════════════════
// R1-A CLOSE-OUT — CERT-8 cross-tenant security tests (TASK 2 mandate)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Mandated scenario matrix (operator directive):
//   1. Same-tenant access                    → allowed
//   2. Cross-tenant access                   → 403 denial
//   3. Unauthenticated access                → middleware 401
//   4. Unauthorized roles                    → denied cross-tenant
//   5. Platform administrator access         → allowed (existing model preserved)
//   6. Caller-supplied tenant substitution   → 403
//   7. Query-parameter manipulation          → 403 (middleware query guard)
//   8. Header spoofing                       → stripped on unverified passthrough
//   9. Middleware bypass attempts            → no bypass (matcher + injection paths)
//  10. Missing tenant context                → guard no-ops (behavior unchanged)
//
// Plus the CI no-escape gate: every protected route that reads a caller-
// supplied tenant identifier must be query-guarded, in-route wired, or carry a
// documented exemption — recomputed LIVE from the inventory builder so the
// check can never drift from the audited classification.

import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import {
  checkQueryTenantScope,
  QUERY_TENANT_SCOPE,
} from "@/lib/sgtx/governor/query-tenant-scope";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { buildInventoryRows } from "../../scripts/cert/cert8-route-inventory";

const ROOT = process.cwd();
const TENANT_A = "SGTX-EG-TRD-002139-7F3A";
const TENANT_B = "SGTX-DE-TRD-001234-5B6C";
const ADMIN_TENANT = "SGTX-ZZ-ADM-000001-A1B2";

// ─────────────────────────────────────────────────────────────────────────────
// Part 1 — Unit: the middleware query-parameter tenant-scope guard
// ─────────────────────────────────────────────────────────────────────────────

function sp(entries: Record<string, string>): URLSearchParams {
  return new URLSearchParams(entries);
}

describe("CERT-8: checkQueryTenantScope — the query-parameter boundary", () => {
  it("scenario 1 — same-tenant query param is allowed (null)", () => {
    expect(checkQueryTenantScope("/api/sgtx/performance", "GET", sp({ tenantGtid: TENANT_A }), TENANT_A, "TRADER_SELLER")).toBeNull();
  });

  it("scenario 2/7 — cross-tenant query parameter is denied with 403 TENANT_SCOPE_VIOLATION", async () => {
    const res = checkQueryTenantScope("/api/sgtx/performance", "GET", sp({ tenantGtid: TENANT_B }), TENANT_A, "TRADER_SELLER");
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body.code).toBe("TENANT_SCOPE_VIOLATION");
    expect(body.param).toBe("tenantGtid");
    expect(body.session_gtid).toBe(TENANT_A);
    expect(body.error).toContain(TENANT_B);
  });

  it("the alternate ?gtid spelling on /api/sgtx/performance is also denied", async () => {
    const res = checkQueryTenantScope("/api/sgtx/performance", "GET", sp({ gtid: TENANT_B }), TENANT_A, "LAB");
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body.code).toBe("TENANT_SCOPE_VIOLATION");
  });

  it("scenario 10 — missing tenant context (absent param) is a no-op", () => {
    expect(checkQueryTenantScope("/api/sgtx/performance", "GET", sp({ role: "LAB" }), TENANT_A, "TRADER_SELLER")).toBeNull();
    expect(checkQueryTenantScope("/api/sgtx/performance", "GET", sp({ tenantGtid: "" }), TENANT_A, "TRADER_SELLER")).toBeNull();
  });

  it("scenario 5 — platform administrator roles keep cross-tenant access (existing authorization model preserved)", () => {
    for (const role of ["ADMIN", "SGTX_ADMIN", "PLATFORM_ADMIN", "OWNER"]) {
      expect(
        checkQueryTenantScope("/api/sgtx/performance", "GET", sp({ tenantGtid: TENANT_B }), ADMIN_TENANT, role),
        `role ${role} must keep admin cross-tenant access`,
      ).toBeNull();
    }
  });

  it("scenario 4 — non-admin roles are all denied cross-tenant", () => {
    for (const role of ["USER", "REGULATOR", "BANK", "LAB", "CUSTOMS_BROKER", "TRADER_BUYER", "TRADER_SELLER", "GOV"]) {
      const res = checkQueryTenantScope("/api/sgtx/analytics", "GET", sp({ tenantGtid: TENANT_B }), TENANT_A, role);
      expect(res, `role ${role} must be denied cross-tenant`).not.toBeNull();
      expect(res!.status).toBe(403);
    }
  });

  it("unregistered (counterparty) paths are untouched — cross-party trade workflows preserved", () => {
    // These are the documented counterparty classes: buyer↔seller documents,
    // due-diligence lookups, provider catalogues — NOT registered by design.
    expect(checkQueryTenantScope("/api/sgtx/proforma", "GET", sp({ buyerGtid: TENANT_B }), TENANT_A, "TRADER_BUYER")).toBeNull();
    expect(checkQueryTenantScope("/api/sgtx/party-standing", "GET", sp({ gtid: TENANT_B }), TENANT_A, "TRADER_BUYER")).toBeNull();
    expect(checkQueryTenantScope("/api/sgtx/providers/catalogue", "GET", sp({ providerGtid: TENANT_B }), TENANT_A, "TRADER_BUYER")).toBeNull();
    expect(checkQueryTenantScope("/api/sgtx/reputation", "GET", sp({ gtid: TENANT_B }), TENANT_A, "TRADER_BUYER")).toBeNull();
  });

  it("registry sanity — entries are static real routes with non-empty params and documented reasons", () => {
    expect(QUERY_TENANT_SCOPE.length).toBeGreaterThan(50);
    const seen = new Set<string>();
    for (const rule of QUERY_TENANT_SCOPE) {
      expect(rule.path.startsWith("/api/"), rule.path).toBe(true);
      expect(rule.path.includes("["), `${rule.path} must be static (no [param] templates)`).toBe(false);
      expect(seen.has(rule.path), `${rule.path} duplicated`).toBe(false);
      seen.add(rule.path);
      expect(rule.reason.length, `${rule.path} needs a reviewed justification`).toBeGreaterThan(20);
      if (!rule.methods) expect(rule.params.length, `${rule.path} needs params`).toBeGreaterThan(0);
      const file = join(ROOT, "src", "app", rule.path.slice(1), "route.ts");
      expect(existsSync(file), `${rule.path} must map to a real route file`).toBe(true);
    }
  });

  it("the CERT-8 named route (/api/sgtx/performance) is registered with both param spellings", () => {
    const rule = QUERY_TENANT_SCOPE.find((r) => r.path === "/api/sgtx/performance");
    expect(rule).toBeDefined();
    expect(rule!.params).toEqual(expect.arrayContaining(["tenantGtid", "gtid"]));
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Part 2 — End-to-end middleware: the real proxy() with real signed JWTs
// ─────────────────────────────────────────────────────────────────────────────

const TEST_SESSION_SECRET = "test-session-secret-32-chars-aaaaaa";

function signJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", TEST_SESSION_SECRET).update(header + "." + body).digest("base64url");
  return `${header}.${body}.${sig}`;
}

function tokenFor(tenantGtid: string, role: string): string {
  return signJwt({ sub: `${tenantGtid}:emp1`, tenantGtid, role, type: "access", csrf: "csrf-test" });
}

async function importProxy() {
  const prev = process.env.NODE_ENV;
  (process.env as Record<string, string | undefined>).NODE_ENV = "test";
  process.env.SGTX_SESSION_SECRET = TEST_SESSION_SECRET;
  process.env.SGTX_REFRESH_SECRET = TEST_SESSION_SECRET;
  delete process.env.CRON_SECRET; // cron routes fail closed without it — not under test here
  const mod = await import("../../src/proxy");
  (process.env as Record<string, string | undefined>).NODE_ENV = prev;
  return mod;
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

// Module-scope proxyFn + import so both the Part 2 trust-boundary suite and
// the Part 2b close-out suite can invoke the real middleware.
let proxyFn: (req: NextRequest) => Promise<Response>;

beforeAll(async () => {
  const mod = await importProxy();
  proxyFn = (mod as unknown as { proxy: (req: NextRequest) => Promise<Response> }).proxy;
});

describe("CERT-8: middleware trust boundary (real proxy invocation)", () => {
  it("scenario 1 — same-tenant query param passes through with verified identity", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/performance?role=LAB&tenantGtid=${TENANT_A}`, { authorization: `Bearer ${tokenFor(TENANT_A, "LAB")}` }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
    const down = downstreamHeaders(res);
    expect(down["x-tenant-gtid"]).toBe(TENANT_A);
  });

  it("scenario 2/7 — query-parameter manipulation (?tenantGtid=victim) is denied at the middleware", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/performance?role=LAB&tenantGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(TENANT_A, "LAB")}` }));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("TENANT_SCOPE_VIOLATION");
    expect(body.session_gtid).toBe(TENANT_A);
  });

  it("scenario 6 — caller-supplied tenant substitution via ?gtid is denied", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/tenant/export?tenantGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(TENANT_A, "TRADER_SELLER")}` }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("TENANT_SCOPE_VIOLATION");
  });

  it("scenario 3 — unauthenticated access to a protected route is rejected with 401", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/performance?role=LAB&tenantGtid=${TENANT_B}`, {}));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toContain("Authentication required");
  });

  it("scenario 3b — an invalid/expired token is rejected with 401", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/performance?role=LAB`, { authorization: "Bearer not-a-jwt" }));
    expect(res.status).toBe(401);
  });

  it("scenario 5 — platform admin keeps cross-tenant read access", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/performance?role=LAB&tenantGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(ADMIN_TENANT, "PLATFORM_ADMIN")}` }));
    expect(res.status).toBe(200);
    const down = downstreamHeaders(res);
    expect(down["x-tenant-gtid"]).toBe(ADMIN_TENANT);
    expect(down["x-role"]).toBe("PLATFORM_ADMIN");
  });

  it("scenario 8 — header spoofing on a PUBLIC route without a token: identity headers are STRIPPED", async () => {
    // Before the close-out hardening, these spoofed headers passed through to
    // the route handler verbatim on public routes without a token.
    const res = await proxyFn(
      makeReq("/api/sgtx/voice/history", {
        "x-tenant-gtid": TENANT_B,
        "x-role": "PLATFORM_ADMIN",
        "x-employee-id": "forged-employee",
        "x-mfa-verified": "true",
        "x-sgtx-payload": JSON.stringify({ tenantGtid: TENANT_B, role: "PLATFORM_ADMIN" }),
      }),
    );
    expect(res.status).toBe(200); // public passthrough
    const down = downstreamHeaders(res);
    expect(down["x-tenant-gtid"]).toBeUndefined();
    expect(down["x-role"]).toBeUndefined();
    expect(down["x-employee-id"]).toBeUndefined();
    expect(down["x-mfa-verified"]).toBeUndefined();
    expect(down["x-sgtx-payload"]).toBeUndefined();
    const overridden = res.headers.get("x-middleware-override-headers") || "";
    for (const h of ["x-tenant-gtid", "x-role", "x-employee-id", "x-mfa-verified", "x-sgtx-payload"]) {
      expect(overridden.includes(h), `spoofed ${h} must not be forwarded`).toBe(false);
    }
  });

  it("scenario 8b — a VALID token on a public route overwrites spoofed headers with verified identity", async () => {
    const res = await proxyFn(
      makeReq("/api/sgtx/voice/history", {
        authorization: `Bearer ${tokenFor(TENANT_A, "LAB")}`,
        "x-tenant-gtid": TENANT_B,
        "x-role": "PLATFORM_ADMIN",
      }),
    );
    expect(res.status).toBe(200);
    const down = downstreamHeaders(res);
    expect(down["x-tenant-gtid"]).toBe(TENANT_A); // verified value, not the spoof
    expect(down["x-role"]).toBe("LAB");
  });

  it("scenario 9 — middleware bypass attempt: spoofed x-role cannot escalate on a protected route", async () => {
    // The JWT carries role LAB; the caller spoofs x-role: PLATFORM_ADMIN. The
    // middleware must inject the VERIFIED role and the query guard must use it.
    const res = await proxyFn(
      makeReq(`/api/sgtx/performance?role=LAB&tenantGtid=${TENANT_B}`, {
        authorization: `Bearer ${tokenFor(TENANT_A, "LAB")}`,
        "x-role": "PLATFORM_ADMIN",
      }),
    );
    expect(res.status).toBe(403); // spoof did NOT grant the admin bypass
    const down = downstreamHeaders(res);
    expect(down["x-role"]).toBeUndefined(); // 403 short-circuits injection
  });

  it("scenario 9b — middleware bypass attempt: spoofed x-tenant-gtid cannot shift the session on a protected route", async () => {
    const res = await proxyFn(
      makeReq(`/api/sgtx/performance?role=LAB&tenantGtid=${TENANT_A}`, {
        authorization: `Bearer ${tokenFor(TENANT_A, "LAB")}`,
        "x-tenant-gtid": TENANT_B,
      }),
    );
    expect(res.status).toBe(200);
    const down = downstreamHeaders(res);
    expect(down["x-tenant-gtid"]).toBe(TENANT_A); // verified JWT wins over the spoof
  });

  it("scenario 10 — missing tenant context: an employee JWT without tenantGtid falls back to sub for the query comparison", async () => {
    const token = signJwt({ sub: TENANT_A, role: "TRADER_SELLER", type: "access", csrf: "csrf-test" }); // no tenantGtid claim
    const same = await proxyFn(makeReq(`/api/sgtx/analytics?tenantGtid=${TENANT_A}`, { authorization: `Bearer ${token}` }));
    expect(same.status).toBe(200);
    const cross = await proxyFn(makeReq(`/api/sgtx/analytics?tenantGtid=${TENANT_B}`, { authorization: `Bearer ${token}` }));
    expect(cross.status).toBe(403);
  });

  it("counterparty routes keep working cross-tenant by design (no regression to trade workflows)", async () => {
    // /api/sgtx/proforma is a buyer↔seller document — the counterparty class is NOT registered.
    const res = await proxyFn(makeReq(`/api/sgtx/proforma?sellerGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(TENANT_A, "TRADER_BUYER")}` }));
    expect(res.status).toBe(200); // passes the middleware; the route handles party scoping
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Part 2b — R1-A CLOSE-OUT (2026-11-25): performance leaks + qc self-context
//           + provider counterparty scenarios
// ─────────────────────────────────────────────────────────────────────────────

describe("R1-A CLOSE-OUT: performance leaks + qc self-context + provider counterparty", () => {
  it("inspection/performance — unauthenticated request is rejected with 401", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/inspection/performance?agencyGtid=${TENANT_A}`, {}));
    expect(res.status).toBe(401);
  });

  it("inspection/performance — cross-tenant ?agencyGtid is denied 403 TENANT_SCOPE_VIOLATION", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/inspection/performance?agencyGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(TENANT_A, "QC")}` }));
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.code).toBe("TENANT_SCOPE_VIOLATION");
    expect(body.param).toBe("agencyGtid");
    expect(body.session_gtid).toBe(TENANT_A);
  });

  it("inspection/performance — same-tenant ?agencyGtid passes the guard", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/inspection/performance?agencyGtid=${TENANT_A}`, { authorization: `Bearer ${tokenFor(TENANT_A, "QC")}` }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("broker-liability/performance — unauthenticated request is rejected with 401", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/broker-liability/performance?brokerGtid=${TENANT_A}`, {}));
    expect(res.status).toBe(401);
  });

  it("broker-liability/performance — cross-tenant ?brokerGtid is denied 403 TENANT_SCOPE_VIOLATION", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/broker-liability/performance?brokerGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(TENANT_A, "CUSTOMS_BROKER")}` }));
    expect(res.status).toBe(403);
    expect((await res.json()).code).toBe("TENANT_SCOPE_VIOLATION");
  });

  it("broker-liability/performance — same-tenant ?brokerGtid passes the guard", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/broker-liability/performance?brokerGtid=${TENANT_A}`, { authorization: `Bearer ${tokenFor(TENANT_A, "CUSTOMS_BROKER")}` }));
    expect(res.status).toBe(200);
  });

  it("qc-inspections — cross-tenant ?qcGtid is denied 403 TENANT_SCOPE_VIOLATION", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/qc-inspections?qcGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(TENANT_A, "QC")}` }));
    expect(res.status).toBe(403);
    expect((await res.json()).param).toBe("qcGtid");
  });

  it("qc-inspections — same-tenant ?qcGtid passes the guard", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/qc-inspections?qcGtid=${TENANT_A}`, { authorization: `Bearer ${tokenFor(TENANT_A, "QC")}` }));
    expect(res.status).toBe(200);
  });

  it("providers/performance — cross-tenant ?providerGtid is ALLOWED by design (counterparty due-diligence)", async () => {
    // Distinct from the self-context performance routes: provider performance
    // is marketplace due-diligence data traders read about a counterparty
    // provider \u2014 cross-party read is the documented design (exempted).
    const res = await proxyFn(makeReq(`/api/sgtx/providers/performance?providerGtid=${TENANT_B}`, { authorization: `Bearer ${tokenFor(TENANT_A, "TRADER_BUYER")}` }));
    expect(res.status).toBe(200);
  });

  it("providers/performance — unauthenticated request is rejected with 401 (protected route)", async () => {
    const res = await proxyFn(makeReq(`/api/sgtx/providers/performance?providerGtid=${TENANT_B}`, {}));
    expect(res.status).toBe(401);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Part 3 — Route-level boundary: caller-supplied tenant substitution (body)
// ─────────────────────────────────────────────────────────────────────────────

describe("CERT-8: requireSameTenant — body actor substitution (wired routes)", () => {
  it("scenario 1 — same-tenant body actor is allowed", () => {
    const req = { headers: new Headers({ "x-tenant-gtid": TENANT_A, "x-role": "LAB" }) } as any;
    expect(requireSameTenant(req, TENANT_A)).toBeNull();
  });

  it("scenario 2/6 — body actor substitution (acting as another tenant) is denied 403 IDOR_DENIED", async () => {
    const req = { headers: new Headers({ "x-tenant-gtid": TENANT_A, "x-role": "LAB" }) } as any;
    const res = requireSameTenant(req, TENANT_B);
    expect(res).not.toBeNull();
    expect(res!.status).toBe(403);
    const body = await res!.json();
    expect(body.code).toBe("IDOR_DENIED");
  });

  it("scenario 5 — admin body-actor flows survive (admin manages another tenant's resource)", () => {
    const req = { headers: new Headers({ "x-tenant-gtid": ADMIN_TENANT, "x-role": "PLATFORM_ADMIN" }) } as any;
    expect(requireSameTenant(req, TENANT_B)).toBeNull();
  });

  it("scenario 10 — missing body actor (absent param) is a no-op — routes without the param unchanged", () => {
    const req = { headers: new Headers({ "x-tenant-gtid": TENANT_A, "x-role": "LAB" }) } as any;
    expect(requireSameTenant(req, undefined)).toBeNull();
    expect(requireSameTenant(req, null)).toBeNull();
    expect(requireSameTenant(req, "")).toBeNull();
  });

  it("wired mutation routes actually call the boundary (spot-check the guard survives)", () => {
    const spotChecks = [
      "src/app/api/sgtx/settlement/approve/route.ts",
      "src/app/api/sgtx/payment/pay/route.ts",
      "src/app/api/sgtx/financing/request/route.ts",
      "src/app/api/sgtx/customs-gateway/credentials/route.ts",
      "src/app/api/sgtx/performance/route.ts", // guarded via middleware registry instead
    ];
    for (const rel of spotChecks.slice(0, 4)) {
      const src = readFileSync(join(ROOT, rel), "utf-8");
      expect(src.includes("requireSameTenant"), `${rel} must call requireSameTenant`).toBe(true);
    }
    // The performance route is guarded at the middleware layer — its file keeps
    // no in-route guard by design; verified by the query-guard unit tests above.
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Part 4 — CI no-escape gate: live inventory recomputation
// ─────────────────────────────────────────────────────────────────────────────

describe("CERT-8 CI gate: every audited tenant-route is guarded, wired, or documented", () => {
  const REVIEW_LIST = [
    "src/app/api/sgtx/government/customs-operations/route.ts",
    "src/app/api/sgtx/platform/special-rates/route.ts",
    "src/app/api/sgtx/customs-gateway/fee-observability/route.ts",
    // R1-A CLOSE-OUT (2026-11-25): the five actor-declaration routes below
    // name an acting party in the request body/query. They are NOT silently
    // exempted — they are pinned here as reviewed changes requiring R1-B
    // hardening (requireSameTenant / requireGovernor wiring).
    "src/app/api/sgtx/disputes/respond/route.ts",
    "src/app/api/sgtx/force-majeure/claim/route.ts",
    "src/app/api/sgtx/party-identity/assign/route.ts",
    "src/app/api/sgtx/party-identity/holders/route.ts",
    "src/app/api/sgtx/party-identity/revoke/route.ts",
  ];

  it("zero PROTECTED routes read a caller-supplied tenant without a boundary (P1 = 0)", () => {
    const rows = buildInventoryRows();
    const p1 = rows.filter((r) => r.risk === "P1-UNENFORCED-CROSS-TENANT");
    expect(
      p1.map((r) => `${r.routePath} (${[...r.callerTenantQuery.map((q) => `?${q}`), ...r.callerTenantBody.map((b) => `body.${b}`)].join(", ")})`),
      [
        "Protected routes that read a caller-supplied tenant identifier WITHOUT a boundary:",
        "Guard them (middleware registry src/lib/sgtx/governor/query-tenant-scope.ts,",
        "in-route requireSameTenant), or add a documented exemption to",
        "scripts/cert/cert8-exemptions.json — or extend the pinned REVIEW_LIST in",
        "tests/tenant-isolation/cert8-cross-tenant.test.ts as a reviewed change.",
      ].join("\n"),
    ).toEqual([]);
  });

  it("every exemption entry points at a real file that still reads the tenant param (no stale exemptions)", () => {
    const exemptions = JSON.parse(readFileSync(join(ROOT, "scripts", "cert", "cert8-exemptions.json"), "utf-8"));
    const rows = buildInventoryRows();
    const byFile = new Map(rows.map((r) => [r.file, r]));
    const stale: string[] = [];
    for (const bucket of ["inline-enforced", "counterparty", "admin-gated", "review-required"]) {
      for (const [file, reason] of Object.entries(exemptions[bucket] || {})) {
        if (typeof reason !== "string" || reason.length < 20) stale.push(`${file} (missing/short justification)`);
        const row = byFile.get(file);
        if (!row) {
          stale.push(`${file} (file no longer exists)`);
          continue;
        }
        const readsTenant = row.callerTenantQuery.length > 0 || row.callerTenantBody.length > 0 || row.identityHeaders;
        if (!readsTenant) stale.push(`${file} (no longer reads a tenant signal — exemption is stale)`);
      }
    }
    expect(stale, `stale exemptions:\n  ${stale.join("\n  ")}`).toEqual([]);
  });

  it("the review-required list is exactly the pinned set of eight (additions are reviewed changes)", () => {
    const exemptions = JSON.parse(readFileSync(join(ROOT, "scripts", "cert", "cert8-exemptions.json"), "utf-8"));
    const reviewFiles = Object.keys(exemptions["review-required"] || {}).sort();
    expect(reviewFiles).toEqual([...REVIEW_LIST].sort());
  });

  it("spoof hardening present: the base passthrough strips all five trusted identity headers", () => {
    const proxySrc = readFileSync(join(ROOT, "src", "proxy.ts"), "utf-8");
    expect(proxySrc.includes("TRUSTED_IDENTITY_HEADERS")).toBe(true);
    expect(proxySrc.includes("sanitizedHeaders.delete(h)")).toBe(true);
    expect(proxySrc.includes("NextResponse.next({ request: { headers: sanitizedHeaders } })")).toBe(true);
    // All three authenticated injection paths overwrite every identity header.
    const injectionSets = proxySrc.match(/requestHeaders\.set\("x-tenant-gtid"|pubHeaders\.set\("x-tenant-gtid"/g) || [];
    expect(injectionSets.length).toBeGreaterThanOrEqual(3);
    const payloadSets = proxySrc.match(/\.set\("x-sgtx-payload"/g) || [];
    expect(payloadSets.length).toBeGreaterThanOrEqual(3);
  });

  it("body-tenant coverage gate (R1-A) still holds: every /api/sgtx route reading body.tenantGtid is wired or exempted", async () => {
    // Re-use the R1-A static gate by including its logic here (kept in sync).
    const { readdirSync, statSync } = await import("node:fs");
    const API_DIR = join(ROOT, "src", "app", "api", "sgtx");
    const walk = (dir: string, out: string[] = []): string[] => {
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry);
        if (statSync(full).isDirectory()) walk(full, out);
        else out.push(full);
      }
      return out;
    };
    const BODY_TENANT_PATTERN = /body\.tenantGtid|body\?\.tenantGtid|data\.tenantGtid|payload\.tenantGtid|json\.tenantGtid|parsed\.tenantGtid/;
    const ENFORCEMENT = /assertTenantAccess|requireSameTenant/;
    const exemptions = JSON.parse(readFileSync(join(ROOT, "scripts", "cert", "cert8-exemptions.json"), "utf-8"));
    const exemptFiles = new Set([
      ...Object.keys(exemptions["inline-enforced"] || {}),
      ...Object.keys(exemptions.counterparty || {}),
      ...Object.keys(exemptions["admin-gated"] || {}),
    ]);
    const violations: string[] = [];
    for (const file of walk(API_DIR).filter((f) => f.endsWith("route.ts"))) {
      const rel = resolve(file).slice(ROOT.length + 1);
      const src = readFileSync(file, "utf-8");
      if (!BODY_TENANT_PATTERN.test(src)) continue;
      if (ENFORCEMENT.test(src)) continue;
      if (exemptFiles.has(rel)) continue;
      violations.push(rel);
    }
    expect(violations, `unwired body-tenant routes: ${violations.join(", ")}`).toEqual([]);
  });
});

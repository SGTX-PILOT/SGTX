// ═══════════════════════════════════════════════════════════════════════════════
// P0.6.2 — A-1 (WI-1b) — Public-route identity-header REMOVAL — T-1B-01..T-1B-07
// ═══════════════════════════════════════════════════════════════════════════════
//
// Status: Preparation and controlled proof of concept; not production-authorized.
// Authorization: COO P0.6.2 — A-1 ONLY (remediation/p0-6-implementation-v1).
// Target: src/proxy.ts — on every middleware path that forwards a request to a
// handler WITHOUT a successfully verified JWT, the five untrusted identity
// headers are DELETED (never blanked):
//   x-tenant-gtid, x-employee-id, x-role, x-mfa-verified, x-sgtx-payload
//
// HOW THESE TESTS INSPECT THE *FORWARDED REQUEST* HEADERS (not response headers)
// ─────────────────────────────────────────────────────────────────────────────
// When middleware returns NextResponse.next({ request: { headers } }), Next.js
// serializes the forwarded request header set onto the response as:
//   • `x-middleware-override-headers` — comma-separated list of header names
//   • `x-middleware-request-<name>`   — the value of each forwarded header
// (node_modules/next/dist/server/web/spec-extension/response.js,
// handleMiddlewareField). The Next.js platform rebuilds the forwarded request
// from EXACTLY these entries. Reading them is therefore reading the request
// the handler receives. A plain NextResponse.next() (no request argument)
// sets NO override header — in that case the ORIGINAL request headers are
// forwarded verbatim (the pre-A-1 / V-23 behavior: client-supplied identity
// headers pass through untouched).
//
// The JWT verdict is controlled by mocking the shared edge verifier
// (`@/lib/v1/auth-edge`), which is the ONLY token-verification dependency of
// src/proxy.ts. mockResolvedValue(null) covers invalid, expired and otherwise
// rejected tokens (the middleware contract: falsy ⇒ unverified).

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextRequest, NextResponse } from "next/server";

vi.mock("@/lib/v1/auth-edge", () => ({
  verifyTokenEdge: vi.fn(),
}));

import { verifyTokenEdge } from "@/lib/v1/auth-edge";
import { proxy } from "@/proxy";

const verifyTokenEdgeMock = vi.mocked(verifyTokenEdge);

// ── Constants under test (mirrors src/proxy.ts A-1 constant) ──────────────────
const UNTRUSTED_IDENTITY_HEADERS = [
  "x-tenant-gtid",
  "x-employee-id",
  "x-role",
  "x-mfa-verified",
  "x-sgtx-payload",
] as const;

// Attacker-supplied values for the five headers (worst case: platform admin,
// MFA-verified, cross-tenant identity + forged payload envelope).
const SPOOF_HEADERS: Record<string, string> = {
  "x-tenant-gtid": "GTID-EVIL-SPOOF-TENANT",
  "x-employee-id": "EMP-EVIL-SPOOF",
  "x-role": "PLATFORM_ADMIN",
  "x-mfa-verified": "true",
  "x-sgtx-payload": JSON.stringify({
    sub: "EMP-EVIL-SPOOF",
    tenantGtid: "GTID-EVIL-SPOOF-TENANT",
    role: "PLATFORM_ADMIN",
    mfaVerified: true,
    forged: true,
  }),
};

// A verified JWT payload (what the mocked verifier returns for valid tokens).
const VERIFIED_PAYLOAD = {
  sub: "EMP-VERIFIED-001",
  tenantGtid: "GTID-VERIFIED-TENANT-A",
  role: "OWNER",
  mfaVerified: true,
  type: "access",
  csrf: "csrf-secret-value-123",
};

// ── Helpers ────────────────────────────────────────────────────────────────────

function makeReq(
  path: string,
  init: { method?: string; headers?: Record<string, string> } = {},
): NextRequest {
  return new NextRequest(`http://localhost:3000${path}`, {
    method: init.method ?? "GET",
    headers: { ...init.headers },
  });
}

/** Returns the response's forwarded-request override header, or null when the
 *  middleware forwarded the ORIGINAL request verbatim (uncontrolled path). */
function forwardedOverride(res: NextResponse): string | null {
  return res.headers.get("x-middleware-override-headers");
}

/** Returns the value of `name` in the FORWARDED request (null ⇒ absent). */
function forwardedHeader(res: NextResponse, name: string): string | null {
  return res.headers.get("x-middleware-request-" + name.toLowerCase());
}

/**
 * Asserts the COO's exact removal contract for one header:
 * downstream `req.headers.get(header) === null`.
 *
 * Three failure modes are caught:
 *  1. no override header at all — the original request (including the
 *     spoofed header) is forwarded verbatim (pre-A-1 behavior);
 *  2. the header is listed with a value — forwarded verbatim/overridden;
 *  3. the header is listed with value "" — the empty-string defect
 *     (empty is NOT removal: still present, still observable, passes
 *     lenient truthiness checks — T-1B-02 canary).
 */
function expectForwardedHeaderAbsent(res: NextResponse, header: string): void {
  const override = forwardedOverride(res);
  expect(
    override,
    `middleware must control the forwarded headers for ${header} ` +
      `(null override = original request forwarded verbatim, spoof survives)`,
  ).not.toBeNull();
  const names = (override ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  expect(
    names.includes(header.toLowerCase()),
    `header "${header}" must be DELETED from the forwarded request`,
  ).toBe(false);
  const value = forwardedHeader(res, header);
  expect(value, `forwarded "${header}" must be null (absent)`).toBeNull();
  // T-1B-02 explicit canary: an empty string is a failed test.
  expect(value === "", `forwarded "${header}" must NOT be an empty string`).toBe(false);
}

/** Asserts all five untrusted identity headers are absent downstream. */
function expectAllFiveAbsent(res: NextResponse): void {
  for (const header of UNTRUSTED_IDENTITY_HEADERS) {
    expectForwardedHeaderAbsent(res, header);
  }
}

// ── Test lifecycle ─────────────────────────────────────────────────────────────

const ORIGINAL_CRON_SECRET = process.env.CRON_SECRET;

beforeEach(() => {
  verifyTokenEdgeMock.mockReset();
  // Default verdict: no token verifies (invalid / expired / rejected).
  verifyTokenEdgeMock.mockResolvedValue(null);
});

afterEach(() => {
  if (ORIGINAL_CRON_SECRET === undefined) {
    delete process.env.CRON_SECRET;
  } else {
    process.env.CRON_SECRET = ORIGINAL_CRON_SECRET;
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// T-1B-01 — Removal-semantics matrix
// For each of the five headers: a public-route request WITHOUT a valid JWT
// supplying attacker values ⇒ the downstream handler observes the header
// ABSENT (req.headers.get(h) === null).
// ═══════════════════════════════════════════════════════════════════════════════

describe("T-1B-01 — removal-semantics matrix (public route, no valid JWT)", () => {
  // Per-header matrix on the primary public surface (PUBLIC_ROUTES member).
  for (const header of UNTRUSTED_IDENTITY_HEADERS) {
    it(`public route + spoofed ${header} ⇒ header ABSENT downstream`, async () => {
      const req = makeReq("/api/sgtx/health", {
        headers: { [header]: SPOOF_HEADERS[header] },
      });
      const res = await proxy(req);
      expectForwardedHeaderAbsent(res, header);
    });
  }

  it("public route + ALL five spoofed ⇒ ALL five ABSENT downstream", async () => {
    const req = makeReq("/api/sgtx/health", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public route with NO identity headers supplied ⇒ all five still ABSENT", async () => {
    const req = makeReq("/api/sgtx/health");
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public route with NO Authorization header (fully anonymous) ⇒ all five ABSENT", async () => {
    const req = makeReq("/api/sgtx/tenants", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("isPublicPattern dynamic route (/api/sgtx/demurrage/[ustn]) + spoofed ⇒ all five ABSENT", async () => {
    const req = makeReq("/api/sgtx/demurrage/USTN-TEST-0001", {
      headers: { ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("F-1 public route /api/v1/trade/drafts + spoofed (anonymous) ⇒ all five ABSENT", async () => {
    const req = makeReq("/api/v1/trade/drafts", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public route + INVALID bearer token + spoofed ⇒ all five ABSENT", async () => {
    const req = makeReq("/api/sgtx/health", {
      headers: { authorization: "Bearer not-a-real-jwt", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public route + EXPIRED / otherwise rejected JWT (verifier returns null) + spoofed ⇒ all five ABSENT", async () => {
    verifyTokenEdgeMock.mockResolvedValue(null);
    const req = makeReq("/api/sgtx/health", {
      headers: { authorization: "Bearer expired-token-value", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public route + INVALID session cookie + spoofed ⇒ all five ABSENT", async () => {
    const req = makeReq("/api/sgtx/health", {
      headers: { cookie: "sgtx-session=garbage-session-token", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// T-1B-02 — Empty-string defect canary
// The implementation DELETES, never sets "" — a downstream read of each header
// must return null; an empty-string result FAILS the test.
// ═══════════════════════════════════════════════════════════════════════════════

describe("T-1B-02 — empty-string canary (empty ≠ removal)", () => {
  it("client sends EMPTY-STRING identity headers ⇒ forwarded value is null, not \"\"", async () => {
    const emptySpoof: Record<string, string> = {};
    for (const h of UNTRUSTED_IDENTITY_HEADERS) emptySpoof[h] = "";
    const req = makeReq("/api/sgtx/health", { headers: emptySpoof });
    const res = await proxy(req);
    for (const header of UNTRUSTED_IDENTITY_HEADERS) {
      const names = (forwardedOverride(res) ?? "")
        .split(",")
        .map((s) => s.trim().toLowerCase());
      expect(names.includes(header)).toBe(false);
      expect(forwardedHeader(res, header)).toBeNull();
      expect(forwardedHeader(res, header) === "").toBe(false);
    }
  });

  it("mixed spoof/empty values across the five headers ⇒ all removed (null, never \"\")", async () => {
    const mixed: Record<string, string> = {
      "x-tenant-gtid": SPOOF_HEADERS["x-tenant-gtid"],
      "x-employee-id": "",
      "x-role": SPOOF_HEADERS["x-role"],
      "x-mfa-verified": "",
      "x-sgtx-payload": "",
    };
    const req = makeReq("/api/sgtx/health", { headers: mixed });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// T-1B-03 — Verified-token path preserved
// Public route WITH a valid token ⇒ the five headers are injected with the
// VERIFIED claims (current behavior unchanged; injection exists only on the
// verified path). Client-supplied values are REPLACED, never merged/trusted.
// ═══════════════════════════════════════════════════════════════════════════════

describe("T-1B-03 — verified-token identity injection preserved", () => {
  it("public route + valid JWT + spoofed headers ⇒ VERIFIED claims injected, spoofed values REPLACED", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const req = makeReq("/api/sgtx/health", {
      headers: { authorization: "Bearer valid-access-token", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);

    // The five headers are present downstream with VERIFIED values.
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(forwardedHeader(res, "x-employee-id")).toBe(VERIFIED_PAYLOAD.sub);
    expect(forwardedHeader(res, "x-role")).toBe(VERIFIED_PAYLOAD.role);
    expect(forwardedHeader(res, "x-mfa-verified")).toBe("true");

    // x-sgtx-payload carries the verified payload (with the F-1 gtid alias).
    const payloadHeader = forwardedHeader(res, "x-sgtx-payload");
    expect(payloadHeader).not.toBeNull();
    const parsed = JSON.parse(payloadHeader as string);
    expect(parsed.tenantGtid).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(parsed.sub).toBe(VERIFIED_PAYLOAD.sub);
    expect(parsed.role).toBe(VERIFIED_PAYLOAD.role);
    expect(parsed.gtid).toBe(VERIFIED_PAYLOAD.tenantGtid);

    // No spoofed value survives anywhere in the injected payload.
    expect(payloadHeader).not.toContain("SPOOF");
    expect(payloadHeader).not.toContain("EVIL");
  });

  it("F-1 public route (/api/v1/trade/drafts) + valid JWT ⇒ verified identity injected (F-1 fix intact)", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const req = makeReq("/api/v1/trade/drafts", {
      headers: {
        authorization: "Bearer valid-access-token",
        "x-tenant-gtid": "GTID-EVIL-SPOOF-TENANT",
        "x-role": "PLATFORM_ADMIN",
      },
    });
    const res = await proxy(req);
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(forwardedHeader(res, "x-role")).toBe(VERIFIED_PAYLOAD.role);
  });

  it("protected route + valid JWT + spoofed headers ⇒ verified injection (authenticated path)", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const req = makeReq("/api/v1/trade/request", {
      method: "GET",
      headers: { authorization: "Bearer valid-access-token", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(forwardedHeader(res, "x-employee-id")).toBe(VERIFIED_PAYLOAD.sub);
    expect(forwardedHeader(res, "x-role")).toBe(VERIFIED_PAYLOAD.role);
    expect(forwardedHeader(res, "x-mfa-verified")).toBe("true");
    const parsed = JSON.parse(forwardedHeader(res, "x-sgtx-payload") as string);
    expect(parsed.tenantGtid).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(parsed.gtid).toBe(VERIFIED_PAYLOAD.tenantGtid);
  });

  it("protected route + valid JWT via SESSION COOKIE ⇒ verified injection (cookie path intact)", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const req = makeReq("/api/v1/trade/request", {
      method: "GET",
      headers: { cookie: "sgtx-session=valid-session-jwt", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(forwardedHeader(res, "x-role")).toBe(VERIFIED_PAYLOAD.role);
  });

  it("verified token with mfaVerified:false injects \"false\" (value fidelity, not truthiness)", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD, mfaVerified: false });
    const req = makeReq("/api/sgtx/health", {
      headers: { authorization: "Bearer valid-access-token" },
    });
    const res = await proxy(req);
    expect(forwardedHeader(res, "x-mfa-verified")).toBe("false");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// T-1B-04 — Spoofed-tenant attack rows (incl. F-1 population)
// Requests carrying another tenant's x-tenant-gtid / x-role on public mutating
// routes achieve NOTHING: no identity downstream (the routes' self-checks see
// null and 401), no cross-tenant effect.
// ═══════════════════════════════════════════════════════════════════════════════

describe("T-1B-04 — spoofed-tenant attack rows (no identity downstream)", () => {
  const attackRows: Array<{ name: string; path: string; headers: Record<string, string> }> = [
    {
      name: "POST /api/v1/trade/drafts, anonymous + cross-tenant spoof",
      path: "/api/v1/trade/drafts",
      headers: { "x-tenant-gtid": "GTID-VICTIM-TENANT", "x-role": "PLATFORM_ADMIN" },
    },
    {
      name: "POST /api/v1/trade/drafts, invalid bearer + cross-tenant spoof",
      path: "/api/v1/trade/drafts",
      headers: {
        authorization: "Bearer forged-token",
        "x-tenant-gtid": "GTID-VICTIM-TENANT",
        "x-role": "PLATFORM_ADMIN",
        "x-mfa-verified": "true",
      },
    },
    {
      name: "POST /api/v1/trade/drafts, expired/rejected JWT + cross-tenant spoof",
      path: "/api/v1/trade/drafts",
      headers: {
        authorization: "Bearer expired-token",
        "x-tenant-gtid": "GTID-VICTIM-TENANT",
        "x-role": "PLATFORM_ADMIN",
        "x-mfa-verified": "true",
        "x-sgtx-payload": SPOOF_HEADERS["x-sgtx-payload"],
      },
    },
    {
      name: "POST /api/v1/finance/request, anonymous + full spoof",
      path: "/api/v1/finance/request",
      headers: { ...SPOOF_HEADERS },
    },
    {
      name: "POST /api/sgtx/demurrage/USTN-VICTIM-9, anonymous + cross-tenant spoof",
      path: "/api/sgtx/demurrage/USTN-VICTIM-9",
      headers: { "x-tenant-gtid": "GTID-VICTIM-TENANT", "x-employee-id": "EMP-EVIL" },
    },
  ];

  for (const row of attackRows) {
    it(`${row.name} ⇒ forwarded with NO identity (route self-check sees null)`, async () => {
      const req = makeReq(row.path, { method: "POST", headers: row.headers });
      const res = await proxy(req);
      // The request IS forwarded (public class) but with zero identity —
      // the F-1 routes' header-based self-checks observe null identity and
      // 401; no cross-tenant effect is possible.
      expectAllFiveAbsent(res);
    });
  }
});

// ═══════════════════════════════════════════════════════════════════════════════
// T-1B-05 — Fall-through coverage (middleware-level)
// ANY path that reaches a handler without verified identity — not only the
// enumerated PUBLIC routes — has the headers removed. Proven at the
// middleware level across every distinct return path.
// ═══════════════════════════════════════════════════════════════════════════════

describe("T-1B-05 — fall-through coverage (every unverified forward path)", () => {
  it("cron route + VALID CRON_SECRET + spoofed ⇒ forwarded sanitized (no verified JWT on this path)", async () => {
    process.env.CRON_SECRET = "test-cron-secret-a1";
    const req = makeReq("/api/sgtx/readiness/cron", {
      headers: { authorization: "Bearer test-cron-secret-a1", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("cron suffix-rule route (/api/sgtx/<x>/cron) + VALID CRON_SECRET + spoofed ⇒ sanitized", async () => {
    process.env.CRON_SECRET = "test-cron-secret-a1";
    const req = makeReq("/api/sgtx/some-job/cron", {
      headers: { authorization: "Bearer test-cron-secret-a1", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public GET exception /api/sgtx/tradetrust/verify (GET) + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/api/sgtx/tradetrust/verify", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public GET exception /api/sgtx/global-trade/tariffs (GET) + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/api/sgtx/global-trade/tariffs", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("METHOD_AWARE public route GET (/api/sgtx/quotations) + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/api/sgtx/quotations", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("public page route /login + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/login", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("landing page / + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("other non-API route /verify/some-document + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/verify/some-document", { headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("malformed Authorization \"Basic abc\" on public route + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/api/sgtx/health", {
      headers: { authorization: "Basic abc123", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("malformed Authorization \"Bearer\" (no token) on public route + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/api/sgtx/health", {
      headers: { authorization: "Bearer", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("garbage Authorization token on public route + spoofed ⇒ sanitized", async () => {
    const req = makeReq("/api/sgtx/health", {
      headers: { authorization: "garbage-not-a-scheme", ...SPOOF_HEADERS },
    });
    const res = await proxy(req);
    expectAllFiveAbsent(res);
  });

  it("OPTIONS preflight still answered 204 directly (no forward, behavior preserved)", async () => {
    const req = makeReq("/api/sgtx/health", { method: "OPTIONS", headers: { ...SPOOF_HEADERS } });
    const res = await proxy(req);
    expect(res.status).toBe(204);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BR-1 — Verified callers unaffected (class-stratified)
// ═══════════════════════════════════════════════════════════════════════════════

describe("BR-1 — verified callers unaffected (class-stratified)", () => {
  it("JWT class: protected route + valid token ⇒ forwarded with verified identity", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const res = await proxy(
      makeReq("/api/v1/trade/request", {
        headers: { authorization: "Bearer valid-access-token" },
      }),
    );
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(forwardedHeader(res, "x-role")).toBe(VERIFIED_PAYLOAD.role);
  });

  it("public class: public route + valid token ⇒ verified identity injected (F-1 path)", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const res = await proxy(
      makeReq("/api/sgtx/readiness", {
        headers: { authorization: "Bearer valid-access-token" },
      }),
    );
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
  });

  it("cron class: valid CRON_SECRET still forwards (scheduled operations unchanged)", async () => {
    process.env.CRON_SECRET = "test-cron-secret-a1";
    const res = await proxy(
      makeReq("/api/sgtx/readiness/cron", {
        headers: { authorization: "Bearer test-cron-secret-a1" },
      }),
    );
    // Forwarded (not 503/401) — the scheduled-operation path is intact.
    expect(res.status).toBe(200);
    expect(forwardedOverride(res)).not.toBeNull();
  });

  it("page class: cockpit page /home + valid session cookie ⇒ verified identity injected", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const res = await proxy(
      makeReq("/home", { headers: { cookie: "sgtx-session=valid-session-jwt" } }),
    );
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
    expect(forwardedHeader(res, "x-role")).toBe(VERIFIED_PAYLOAD.role);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BR-2 — Legitimate public reads preserved (anonymous, within rate-limit budget)
// ═══════════════════════════════════════════════════════════════════════════════

describe("BR-2 — legitimate anonymous public reads preserved", () => {
  const publicReads = [
    "/api/sgtx/health",
    "/api/sgtx/tenants",
    "/api/v1/openapi.json",
    "/api/sgtx/reference/hub",
    "/api/sgtx/port/EGPSD",
    "/api/sgtx/jurisdictions/EG",
  ];

  for (const path of publicReads) {
    it(`anonymous GET ${path} ⇒ forwarded (not 401/403), sanitized`, async () => {
      const res = await proxy(makeReq(path));
      expect(res.status).toBe(200);
      expect(forwardedOverride(res)).not.toBeNull();
      expectAllFiveAbsent(res);
    });
  }

  it("anonymous rate-limit budget preserved (50 req/min ⇒ 51st is 429)", async () => {
    // Unique IP so this test's bucket is isolated from every other test
    // (all other tests send no x-forwarded-for and never consume a bucket).
    const ip = "203.0.113.77";
    let last = null as NextResponse | null;
    for (let i = 0; i < 51; i++) {
      last = await proxy(
        makeReq("/api/sgtx/health", { headers: { "x-forwarded-for": ip } }),
      );
    }
    expect(last).not.toBeNull();
    expect(last!.status).toBe(429);
    expect(last!.headers.get("Retry-After")).not.toBeNull();
    const body = await last!.json();
    expect(body.error).toBe("Too many requests");
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BR-3 — Webhook/provider routes preserved (not JWT-converted)
// /api/inngest stays PUBLIC — signature verification is the route handler's
// responsibility (WI-3a scope), NOT middleware JWT conversion. PSP / Didit /
// CargoX class preservation is proven by the analyzer delta (zero
// classification changes — see the A-1 execution report).
// ═══════════════════════════════════════════════════════════════════════════════

describe("BR-3 — webhook/provider routes not JWT-converted", () => {
  it("anonymous POST /api/inngest ⇒ forwarded to the handler (signature check stays in-route)", async () => {
    const res = await proxy(
      makeReq("/api/inngest", {
        method: "POST",
        headers: { "x-inngest-signature": "provider-signature-header" },
      }),
    );
    // Not 401 — the middleware does not JWT-gate the Inngest webhook.
    expect(res.status).toBe(200);
    expectAllFiveAbsent(res);
  });

  it("anonymous GET /api/inngest ⇒ forwarded", async () => {
    const res = await proxy(makeReq("/api/inngest"));
    expect(res.status).toBe(200);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BR-4 — Non-public routes without a valid JWT ⇒ 401 (unchanged)
// ═══════════════════════════════════════════════════════════════════════════════

describe("BR-4 — non-public routes without valid JWT ⇒ 401 (unchanged)", () => {
  it("protected route, no token ⇒ 401 Authentication required", async () => {
    const res = await proxy(makeReq("/api/v1/trade/request"));
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Authentication required");
  });

  it("protected route, invalid token ⇒ 401 Invalid or expired token", async () => {
    const res = await proxy(
      makeReq("/api/v1/trade/request", {
        headers: { authorization: "Bearer forged-token" },
      }),
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Invalid or expired token");
  });

  it("protected route, expired/rejected token ⇒ 401", async () => {
    verifyTokenEdgeMock.mockResolvedValue(null);
    const res = await proxy(
      makeReq("/api/v1/trade/request", {
        headers: { authorization: "Bearer expired-token" },
      }),
    );
    expect(res.status).toBe(401);
  });

  it("protected route, invalid session cookie ⇒ 401", async () => {
    const res = await proxy(
      makeReq("/api/v1/trade/request", {
        headers: { cookie: "sgtx-session=garbage-session-token" },
      }),
    );
    expect(res.status).toBe(401);
  });

  it("CSRF behavior preserved: mutation with valid token but missing CSRF header ⇒ 403", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const res = await proxy(
      makeReq("/api/v1/trade/request", {
        method: "POST",
        headers: { authorization: "Bearer valid-access-token" },
      }),
    );
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("CSRF token missing or invalid");
  });

  it("CSRF behavior preserved: mutation with valid token + matching CSRF header ⇒ forwarded", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD });
    const res = await proxy(
      makeReq("/api/v1/trade/request", {
        method: "POST",
        headers: {
          authorization: "Bearer valid-access-token",
          "x-csrf-token": VERIFIED_PAYLOAD.csrf,
        },
      }),
    );
    expect(res.status).toBe(200);
    expect(forwardedHeader(res, "x-tenant-gtid")).toBe(VERIFIED_PAYLOAD.tenantGtid);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BR-5 — CRON_SECRET surfaces unchanged (fail-closed semantics)
// ═══════════════════════════════════════════════════════════════════════════════

describe("BR-5 — CRON_SECRET fail-closed semantics unchanged", () => {
  it("missing CRON_SECRET ⇒ 503 in ALL environments (fail-closed)", async () => {
    delete process.env.CRON_SECRET;
    const res = await proxy(makeReq("/api/sgtx/readiness/cron"));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe("Cron secret not configured");
  });

  it("incorrect bearer secret ⇒ 401", async () => {
    process.env.CRON_SECRET = "test-cron-secret-a1";
    const res = await proxy(
      makeReq("/api/sgtx/readiness/cron", {
        headers: { authorization: "Bearer wrong-secret" },
      }),
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe("Unauthorized: invalid cron secret");
  });

  it("correct bearer secret ⇒ forwarded (sanitized; scheduled ops unchanged)", async () => {
    process.env.CRON_SECRET = "test-cron-secret-a1";
    const res = await proxy(
      makeReq("/api/sgtx/readiness/cron", {
        headers: { authorization: "Bearer test-cron-secret-a1" },
      }),
    );
    expect(res.status).toBe(200);
    expectAllFiveAbsent(res);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// BR-6 — No unrelated middleware regression
// (route-file delta + two-parser syntax gate are recorded in the A-1 execution
// report; here: response contract, security headers, redirect behavior.)
// ═══════════════════════════════════════════════════════════════════════════════

describe("BR-6 — no unrelated middleware regression", () => {
  it("security response headers still applied on the pass-through (X-Content-Type-Options, CSP)", async () => {
    const res = await proxy(makeReq("/api/sgtx/health"));
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Content-Security-Policy")).toContain("default-src 'self'");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
  });

  it("cockpit page redirect preserved: /home without token ⇒ 302 to /login?next=", async () => {
    const res = await proxy(makeReq("/home"));
    expect([301, 302, 307, 308]).toContain(res.status);
    const loc = res.headers.get("Location") ?? "";
    expect(loc).toContain("/login?next=");
    expect(loc).toContain(encodeURIComponent("/home"));
  });

  it("cockpit page redirect preserved: /home with INVALID token ⇒ redirect to /login", async () => {
    const res = await proxy(
      makeReq("/home", { headers: { cookie: "sgtx-session=garbage" } }),
    );
    expect([301, 302, 307, 308]).toContain(res.status);
  });

  it("admin-only page enforcement preserved: /admin with verified non-admin role ⇒ 403", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD, role: "USER" });
    const res = await proxy(
      makeReq("/admin", { headers: { cookie: "sgtx-session=valid-session-jwt" } }),
    );
    expect(res.status).toBe(403);
  });

  it("admin-only page enforcement preserved: /admin with verified ADMIN role ⇒ forwarded with identity", async () => {
    verifyTokenEdgeMock.mockResolvedValue({ ...VERIFIED_PAYLOAD, role: "ADMIN" });
    const res = await proxy(
      makeReq("/admin", { headers: { cookie: "sgtx-session=valid-session-jwt" } }),
    );
    expect(res.status).toBe(200);
    expect(forwardedHeader(res, "x-role")).toBe("ADMIN");
  });

  it("other request headers are preserved on the sanitized pass-through (no collateral stripping)", async () => {
    const res = await proxy(
      makeReq("/api/sgtx/health", {
        headers: {
          ...SPOOF_HEADERS,
          "content-type": "application/json",
          accept: "application/json",
          "x-custom-header": "custom-value-keep-me",
          "x-forwarded-for": "198.51.100.42",
        },
      }),
    );
    expectAllFiveAbsent(res);
    expect(forwardedHeader(res, "content-type")).toBe("application/json");
    expect(forwardedHeader(res, "accept")).toBe("application/json");
    expect(forwardedHeader(res, "x-custom-header")).toBe("custom-value-keep-me");
    expect(forwardedHeader(res, "x-forwarded-for")).toBe("198.51.100.42");
  });
});

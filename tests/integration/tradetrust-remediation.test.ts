// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Final Acceptance Corrections — Integration Tests
// ═══════════════════════════════════════════════════════════════════════════════
// These tests exercise the ACTUAL Next.js route handler
// (`POST /api/sgtx/tradetrust/verify`) and the REAL TrustVC SDK adapter
// (which calls the isolated `tradetrust-verifier` mini-service that hosts
// `@trustvc/trustvc@2.15.4`'s `verifyDocument()`).
//
// LAYER SEPARATION (SGTX Final Acceptance Corrections §5):
//   This file tests ONLY the generic TrustVC transferable-record SDK
//   smoke layer. It does NOT claim to verify:
//     • SGTX USTN existence (separate SGTX canonical state layer)
//     • Current holder/beneficiary (requires SGTX state reads — out of scope)
//     • Canonical SGTX reconciliation (requires SGTX reconciliation plane)
//     • Legal effect / cargo release authorization (requires Governor)
//   Each of those layers remains NOT_CHECKED / UNRESOLVED / NOT_GRANTED
//   in the report's `stateBoundaries`, `reconciliation`, and `execution`
//   fields respectively, regardless of the SDK verification outcome.
//
// eBL ACCEPTANCE GATE STATUS (SGX Final Acceptance Corrections §1):
//   BLOCKED. The TrustVC SDK ships NO authorized eBL test fixture. The
//   only signed W3C transferable-record fixture in
//   `node_modules/@trustvc/trustvc/dist/esm/__tests__/fixtures/` is
//   `pol-w3c-transferable-record-minted.json`, which represents a
//   `PromissoryNote` (credentialSubject.type = ["PromissoryNote"],
//   renderMethod.templateName = "PROMISSORY_NOTE", @context includes
//   https://trustvc.io/context/promissory-note.json). The other fixtures
//   (`pol-w3c-verifiable-document.json`, `sample-oa-document.json`, etc.)
//   are also not eBLs (CNM, generic OA documents).
//
//   The `@trustvc/w3c-context` package ships JSON-LD context definitions
//   for `BillOfLading` and `BillOfLadingCarrier` credential subjects
//   (with fields like blNumber, scac, vessel, voyageNo, portOfLoading,
//   portOfDischarge, carrierName, etc.), proving the SDK SUPPORTS eBL
//   credentials at the schema level — but NO signed test fixture
//   exists for them in the SDK distribution. Without an issuer-
//   authorized signed test eBL, the eBL-specific acceptance gate
//   cannot be satisfied and is honestly marked BLOCKED below.
//
//   Per mandate §1: "If the authorized eBL fixture is not available,
//   report that gate as BLOCKED. Do not invent the document or
//   fabricate a successful test."
//
// TEST MATRIX (SGTX Final Acceptance Corrections §3, §4):
//   Authentication (9 cases — exact access-token type):
//     A1. Missing token → 401
//     A2. Forged x-tenant-gtid header (no bearer) → 401
//     A3. Corrupt token → 401
//     A4. Expired access token → 401
//     A5. Revoked access token → 401 (route-level via verifyToken)
//     A6. Refresh token → 401 (route-level, exact-type reject)
//     A7. Onboarding token → 401 (route-level, exact-type reject)
//     A8. Unexpected token type (e.g., "weird", "demo", "admin") → 401
//     A9. Forged x-tenant-gtid + real session → audit attributed to JWT
//
//   SDK + policy (mandate §5):
//     S1. Generic SDK smoke test (PromissoryNote fixture, NOT an eBL):
//         HTTP 200 + outcome=VERIFIED + EcdsaW3CSignatureIntegrity VALID +
//         W3CIssuerIdentity VALID + TransferableRecords VALID + no
//         INVALID/ERROR fragment. Strict assertion (no 422/503 acceptance).
//     S2. Tampering test: modify a signed credential claim, keep original
//         proof → cryptographic rejection (DOCUMENT_INTEGRITY INVALID).
//     S3. TransferableRecords fragment ERROR → REJECTED (policy-level).
//     S4. Adapter throws (verifier unreachable) → UNRESOLVED, never VERIFIED.
//     S5a-c. Wrong chain / wrong registry / untrusted issuer → rejected pre-SDK.
//     S6. Missing TransferableRecords fragment → REJECTED.
//     S7. Skipped TransferableRecords fragment → REJECTED.
//     S8. INVALID TransferableRecords fragment → REJECTED.
//
//   Report invariants (mandate §6):
//     I1. stateBoundaries.* NOT_CHECKED; reconciliation UNRESOLVED;
//         execution.transactionsSent false; releaseAuthorized false.
//
//   Architectural boundary (mandate §6):
//     B1. No Governor/OPA/WasmEdge/Loom/NATS imports; no registry-write calls.
//     B2. Mini-service imports ONLY verifyDocument.
//
//   Mini-service hardening (mandate §2):
//     H1. No shared-secret → 401.
//     H2. Wrong shared-secret → 401.
//     H3. Caller-supplied bogus RPC URL ignored — server-side RPC used.
//     H4. Document declaring wrong chain → server-side preflight rejects.
//     H5. Document declaring wrong registry → server-side preflight rejects.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect, beforeAll } from "vitest";
import { signToken, verifyToken, revokeToken } from "@/lib/v1/auth";
import { db } from "@/lib/db";

// ─── Test configuration ────────────────────────────────────────────────────────
const API_BASE =
  process.env.SGTX_TEST_API_BASE ?? "http://localhost:3000";
const VERIFIER_BASE =
  process.env.SGTX_TRADETRUST_VERIFIER_URL ?? "http://127.0.0.1:3005";
const VERIFIER_SHARED_SECRET =
  process.env.SGTX_TRADETRUST_VERIFIER_SHARED_SECRET ??
  "sgtx-tradetrust-verifier-local-dev-shared-secret";

const EXPECTED_CHAIN_ID = 137; // Polygon mainnet
const EXPECTED_REGISTRY = "0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0";
const TRUSTED_ISSUER = "did:web:trustvc.github.io:did:1";
const TEST_USTN = "SGTX-EG-26-F3A-1";

// Load the real signed W3C VC test fixture shipped with the SDK.
// This is the generic TrustVC transferable-record SDK smoke-test
// fixture. It is a PromissoryNote (credentialSubject.type =
// ["PromissoryNote"]), NOT an electronic Bill of Lading.
let PROMISSORY_NOTE_FIXTURE: Record<string, unknown>;
beforeAll(async () => {
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  const fixturePath = path.join(
    process.cwd(),
    "node_modules/@trustvc/trustvc/dist/esm/__tests__/fixtures/pol-w3c-transferable-record-minted.json",
  );
  const raw = await fs.readFile(fixturePath, "utf-8");
  PROMISSORY_NOTE_FIXTURE = JSON.parse(raw);
});

// ─── Helpers ───────────────────────────────────────────────────────────────────
interface Session {
  token: string;
  csrf: string;
  tenantGtid: string;
  role: string;
  sub: string;
}

// Each test uses a UNIQUE real tenant GTID so the per-actor rate-limit
// (12 req/min) doesn't trip when tests run in series, AND the
// Activity.actorGtid FK constraint passes (these tenants exist in the
// dev DB seed).
const REAL_TENANT_GTIDS = [
  "SGTX-EG-BNK-000007-1F8D",
  "SGTX-EG-LAB-000014-6F4D",
  "SGTX-EG-QC-000022-8A1C",
  "SGTX-EG-CBR-000009-5E7B",
  "SGTX-DE-TRD-001234-5B6C",
  "SGTX-EG-TRD-002139-7F3A",
  "SGTX-EG-LSP-000120-4C7D",
  "SGTX-EG-SHP-000031-9E8F",
  "SGTX-EG-GOV-000001-9A0B",
  "SGTX-EG-PFI-000011-3C2E",
];
let gtidCounter = 0;
function nextGtid(): string {
  const gtid = REAL_TENANT_GTIDS[gtidCounter % REAL_TENANT_GTIDS.length];
  gtidCounter += 1;
  return gtid;
}

/**
 * Sign a real SGTX JWT with the specified token `type`. The default is
 * `type: "access"` (the only type authorized by the route). Tests can
 * pass `type: "refresh"`, `"onboarding"`, or any unexpected string
 * to verify the route's exact-type enforcement.
 */
function signSession(opts: {
  tenantGtid?: string;
  role?: string;
  sub?: string;
  type?: string; // "access" | "refresh" | "onboarding" | unexpected string
  expired?: boolean;
}): Session {
  const tenantGtid = opts.tenantGtid ?? nextGtid();
  const sub = opts.sub ?? `emp-${tenantGtid.toLowerCase()}`;
  const expiresIn = opts.expired ? -1000 : 15 * 60 * 1000;
  const token = signToken(
    {
      sub,
      tenantGtid,
      role: opts.role ?? "TRADER_BUYER",
      mfaVerified: true,
      type: opts.type ?? "access",
    },
    expiresIn,
  );
  return {
    token,
    csrf: "",
    tenantGtid,
    role: opts.role ?? "TRADER_BUYER",
    sub,
  };
}

function buildEnvelope(
  document: Record<string, unknown>,
  ustn = TEST_USTN,
): { ustn: string; documentFormat: "W3C_VC"; document: Record<string, unknown> } {
  return { ustn, documentFormat: "W3C_VC", document };
}

async function postVerify(
  body: unknown,
  session: Session | null,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    ...extraHeaders,
  };
  if (session) headers.authorization = `Bearer ${session.token}`;
  const res = await fetch(`${API_BASE}/api/sgtx/tradetrust/verify`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { _raw: text };
  }
  return { status: res.status, body: json };
}

async function getAuditCount(actorGtid: string): Promise<number> {
  try {
    return await db.activity.count({
      where: { actorGtid, action: "TRADETRUST_VERIFY" },
    });
  } catch {
    return -1;
  }
}

// ─── Health prerequisites ────────────────────────────────────────────────────
// CI guard: if the dev server or verifier isn't running (CI environment),
// skip ALL tradetrust tests gracefully instead of failing with "fetch failed".
//
// NOTE (test-infra fix): evaluated with TOP-LEVEL await so the value is
// known at COLLECTION time. `describe.skipIf(...)` conditions are evaluated
// when the describe block is REGISTERED — a file-level `beforeAll` callback
// runs AFTER registration, so a beforeAll-assigned flag was always `false`
// at registration time and all gated suites silently ALWAYS skipped (the
// 22 service-dependent tests never ran, even locally with services up).
let servicesReachable = false;
try {
  const res = await fetch(`${API_BASE}/api/sgtx/health`, { signal: AbortSignal.timeout(3_000) });
  servicesReachable = res.ok;
} catch { servicesReachable = false; }
if (!servicesReachable) {
  if (process.env.CI_FORCE_INTEGRATION === "1") {
    // The services-up CI job sets this flag. If services are unreachable
    // there, it is a real failure (the job's whole purpose is to run
    // these tests against live services) — throw so the workflow fails
    // instead of silently passing on skips.
    throw new Error(
      "[tradetrust tests] CI_FORCE_INTEGRATION=1 but services are unreachable. " +
        "The integration job must not skip — investigate the dev server / verifier startup.",
    );
  }
  console.log("[tradetrust tests] Services not reachable — skipping (CI environment without dev server).");
}

describe.skipIf(!servicesReachable)("SGTX-TradeTrust prerequisites — services reachable", () => {
  it("the main SGTX dev server is reachable", async () => {
    const res = await fetch(`${API_BASE}/api/sgtx/health`, {
      signal: AbortSignal.timeout(10_000),
    });
    expect(res.ok).toBe(true);
  });

  it("the isolated TrustVC verifier mini-service is reachable and reports read-only + authRequired", async () => {
    const res = await fetch(`${VERIFIER_BASE}/health`, {
      signal: AbortSignal.timeout(10_000),
    });
    expect(res.ok).toBe(true);
    const body = (await res.json()) as { status: string; readOnly: boolean; authRequired: boolean; serverSideRpc: boolean };
    expect(body.status).toBe("ok");
    expect(body.readOnly).toBe(true);
    expect(body.authRequired).toBe(true);
    expect(body.serverSideRpc).toBe(true);
  });
});

// ─── Authentication matrix (9 cases — exact access-token type) ───────────────
describe.skipIf(!servicesReachable)("SGTX-TradeTrust auth — exact access-token type required (9-case matrix)", () => {
  // A1. Missing token → 401.
  it("A1. POST without Authorization header is rejected with 401", async () => {
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), null);
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/Authentication required/i);
  });

  // A2. Forged x-tenant-gtid header (no bearer) → 401.
  it("A2. POST with forged x-tenant-gtid header (no bearer) is rejected with 401", async () => {
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), null, {
      "x-tenant-gtid": "SGTX-ZZ-ADM-000001-FORGED",
    });
    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/Authentication required/i);
  });

  // A3. Corrupt token → 401.
  it("A3. POST with an invalid (corrupt) bearer token is rejected with 401", async () => {
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), {
      token: "not.a.real.jwt",
      csrf: "",
      tenantGtid: "",
      role: "",
      sub: "",
    });
    expect(res.status).toBe(401);
  });

  // A4. Expired access token → 401.
  it("A4. POST with an expired access token is rejected with 401", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "access",
      expired: true,
    });
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), session);
    expect(res.status).toBe(401);
  });

  // A5. Revoked access token → rejected at the route's verifyToken call.
  it("A5. a revoked access JWT is rejected by verifyToken (route-side revocation enforcement)", () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "access",
    });
    const initial = verifyToken(session.token);
    expect(initial).toBeTruthy();
    expect(initial.jti).toBeTruthy();
    revokeToken(initial.jti, initial.exp);
    const after = verifyToken(session.token);
    expect(after).toBeNull();
  });

  // A6. Refresh token → 401 (route-level, exact-type reject).
  it("A6. POST with a refresh token is rejected (route requires exact type === 'access')", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "refresh",
    });
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), session);
    expect([401, 403]).toContain(res.status);
  });

  // A7. Onboarding token → 401 (route-level, exact-type reject).
  it("A7. POST with an onboarding token is rejected (route requires exact type === 'access')", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "onboarding",
    });
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), session);
    expect([401, 403]).toContain(res.status);
  });

  // A8. Unexpected token type (e.g., "weird", "demo", "admin") → 401.
  //   The route enforces EXACT type === "access" — anything else is
  //   rejected, even if the signature is valid (signed with
  //   SESSION_SECRET because the type is not "refresh").
  it("A8a. POST with an unexpected token type ('weird') is rejected with 401", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "weird",
    });
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), session);
    expect([401, 403]).toContain(res.status);
  });

  it("A8b. POST with an unexpected token type ('demo') is rejected with 401", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "demo",
    });
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), session);
    expect([401, 403]).toContain(res.status);
  });

  it("A8c. POST with an unexpected token type ('admin') is rejected with 401", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "admin",
    });
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), session);
    expect([401, 403]).toContain(res.status);
  });

  // A9. Forged x-tenant-gtid + real session → audit attributed to JWT identity.
  it("A9. POST with forged x-tenant-gtid header AND a real access-token session attributes the audit to the JWT identity (not the header)", async () => {
    const realGtid = "SGTX-EG-BNK-000007-1F8D";
    const realSession = signSession({
      tenantGtid: realGtid,
      role: "BANK",
      type: "access",
    });
    const forgedGtid = "SGTX-ZZ-ADM-000999-EVIL";
    const beforeAttacker = await getAuditCount(forgedGtid);
    const beforeReal = await getAuditCount(realGtid);
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), realSession, {
      "x-tenant-gtid": forgedGtid,
    });
    expect(res.status).not.toBe(401);
    await new Promise((r) => setTimeout(r, 400));
    const afterAttacker = await getAuditCount(forgedGtid);
    const afterReal = await getAuditCount(realGtid);
    expect(afterAttacker).toBe(beforeAttacker);
    expect(afterReal).toBeGreaterThan(beforeReal);
  });
});

// ─── Generic SDK smoke test (PromissoryNote fixture, NOT an eBL) ─────────────
describe.skipIf(!servicesReachable)("SGTX-TradeTrust SDK smoke — generic transferable-record (PromissoryNote, NOT an eBL)", () => {
  // S1. Generic TrustVC SDK smoke test with STRICT positive assertion.
  // No 422/503 acceptance as success — the test only passes if the real
  // SDK returns VERIFIED with all required fragments VALID and no
  // INVALID/ERROR fragments.
  it("S1. real TrustVC SDK invoked on the PromissoryNote fixture → HTTP 200 + VERIFIED + all required fragments VALID + no INVALID/ERROR", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "access",
    });
    const res = await postVerify(buildEnvelope(PROMISSORY_NOTE_FIXTURE), session);
    // STRICT: HTTP 200 required. No accepting 422/503 as success.
    expect(res.status).toBe(200);
    expect(res.body).toBeTruthy();
    expect(res.body.verification).toBeDefined();
    expect(res.body.verification.outcome).toBe("VERIFIED");
    // All required fragments must be present and VALID.
    const fragments = res.body.verification.fragments;
    expect(Array.isArray(fragments)).toBe(true);
    expect(fragments.length).toBeGreaterThan(0);
    const byName = (name: string) => fragments.find((f: any) => f.name === name);
    const integrity = byName("EcdsaW3CSignatureIntegrity");
    const issuer = byName("W3CIssuerIdentity");
    const tr = byName("TransferableRecords");
    expect(integrity).toBeDefined();
    expect(integrity.status).toBe("VALID");
    expect(issuer).toBeDefined();
    expect(issuer.status).toBe("VALID");
    expect(tr).toBeDefined();
    expect(tr.status).toBe("VALID");
    // No INVALID or ERROR fragment anywhere.
    const bad = fragments.filter(
      (f: any) => f.status === "INVALID" || f.status === "ERROR",
    );
    expect(bad).toEqual([]);
    // Configured chain + registry must match.
    expect(res.body.document.documentDeclaredChainId).toBe(EXPECTED_CHAIN_ID);
    expect(res.body.document.tokenRegistryAddress?.toLowerCase()).toBe(
      EXPECTED_REGISTRY.toLowerCase(),
    );
    expect(res.body.verification.rpcChainId).toBe(EXPECTED_CHAIN_ID);
  });

  // S2. Tampering test — modify a signed credential claim while keeping
  // the original proof. The proof was computed over the original claim,
  // so the SDK's cryptographic verification MUST reject the tampered
  // document with a documented INVALID/ERROR DOCUMENT_INTEGRITY
  // fragment. This test is STRICT:
  //   • HTTP 422 is required (NOT 200/429/503 — service failure,
  //     rate limiting, or preflight rejection do NOT count as success).
  //   • outcome === "REJECTED" is required (NOT just `not VERIFIED`).
  //   • The `EcdsaW3CSignatureIntegrity` fragment MUST be present and
  //     have status "INVALID" or "ERROR" (NOT "VALID", NOT "SKIPPED").
  //   • No early return on transient failures.
  it("S2. a tampered document (signed claim modified, proof kept) is cryptographically rejected — strict assertion", async () => {
    const session = signSession({
      role: "TRADER_BUYER",
      type: "access",
    });
    // Deep-clone the fixture, then modify a claim in credentialSubject.
    const tampered: Record<string, unknown> = JSON.parse(
      JSON.stringify(PROMISSORY_NOTE_FIXTURE),
    );
    const cs = tampered.credentialSubject as Record<string, unknown>;
    // Modify a signed claim. The original `amount` is "50,000.00";
    // change it to "999,999.99". The proof was computed over the
    // original amount, so the signature verification MUST fail.
    expect(cs.amount).toBe("50,000.00");
    cs.amount = "999,999.99";
    // Keep the original proof untouched.
    expect(tampered.proof).toEqual(PROMISSORY_NOTE_FIXTURE.proof);

    const res = await postVerify(buildEnvelope(tampered), session);

    // STRICT: HTTP 422 is required. The test does NOT accept 429
    // (rate-limited), 503 (audit failure), 500 (server error), or any
    // other status. If the SDK or verifier is unavailable, the test
    // FAILS — service failure is not success.
    expect(res.status).toBe(422);

    // STRICT: outcome must be "REJECTED" (not "UNRESOLVED", not
    // "VERIFIED"). UNRESOLVED would mean the route couldn't determine
    // the result — that's not the documented rejection response.
    expect(res.body).toBeTruthy();
    expect(res.body.verification).toBeDefined();
    expect(res.body.verification.outcome).toBe("REJECTED");

    // STRICT: the SDK MUST have actually processed the tampered
    // document and returned fragments. An empty fragments array would
    // mean the route rejected before the SDK was invoked (preflight
    // rejection) — that's not the cryptographic rejection we're testing.
    expect(Array.isArray(res.body.verification.fragments)).toBe(true);
    expect(res.body.verification.fragments.length).toBeGreaterThan(0);

    // STRICT: the EcdsaW3CSignatureIntegrity fragment MUST be present
    // and have status "INVALID" or "ERROR". "SKIPPED" or "VALID" would
    // mean the SDK didn't actually verify the signature — that's not
    // the cryptographic tampering rejection we're testing.
    const integrity = res.body.verification.fragments.find(
      (f: any) => f.name === "EcdsaW3CSignatureIntegrity",
    );
    expect(integrity).toBeDefined();
    expect(integrity.status).not.toBe("VALID");
    expect(integrity.status).not.toBe("SKIPPED");
    expect(["INVALID", "ERROR"]).toContain(integrity.status);

    // The verificationErrors array MUST include the SGTX policy's
    // rejection reason for the INVALID/ERROR integrity fragment.
    expect(res.body.verification.verificationErrors).toBeDefined();
    expect(res.body.verification.verificationErrors.length).toBeGreaterThan(0);
    const integrityErrors = res.body.verification.verificationErrors.filter(
      (e: string) => /DOCUMENT_INTEGRITY/i.test(e),
    );
    expect(integrityErrors.length).toBeGreaterThan(0);
  });
});

// ─── Fail-closed policy tests ─────────────────────────────────────────────────
describe("SGTX-TradeTrust fail-closed policy — fragments + RPC + adapter", () => {
  // S3. TransferableRecords fragment ERROR → REJECTED (policy-level).
  it("S3. the SGTX policy rejects when the TransferableRecords fragment is ERROR (not VERIFIED)", async () => {
    const { evaluateFragments } = await import("@/lib/sgtx/tradetrust/policy");
    const fragmentsWithError = [
      { type: "DOCUMENT_INTEGRITY", name: "EcdsaW3CSignatureIntegrity", status: "VALID" },
      { type: "ISSUER_IDENTITY", name: "W3CIssuerIdentity", status: "VALID" },
      { type: "DOCUMENT_STATUS", name: "TransferableRecords", status: "ERROR", reason: { message: "Unable to connect to the network" } },
      { type: "DOCUMENT_STATUS", name: "W3CCredentialStatus", status: "SKIPPED" },
    ];
    const result = evaluateFragments(fragmentsWithError);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e: string) => e.includes("TransferableRecords"))).toBe(true);
  });

  // S4. Adapter throw → UNRESOLVED, never VERIFIED.
  it("S4. when the SDK adapter throws (verifier unreachable), the runner returns UNRESOLVED, never VERIFIED", async () => {
    const { runReadOnlyVerification } = await import("@/lib/sgtx/tradetrust");
    const env = {
      SGTX_TRADETRUST_MODE: "READ_ONLY_POC",
      TRUSTVC_RPC_PROVIDER_URL: "https://polygon-bor-rpc.publicnode.com",
      TRUSTVC_EXPECTED_CHAIN_ID: "137",
      TRUSTVC_EXPECTED_TOKEN_REGISTRY: EXPECTED_REGISTRY,
      TRUSTVC_TRUSTED_ISSUER_DIDS: TRUSTED_ISSUER,
    };
    const result = await runReadOnlyVerification(
      buildEnvelope(PROMISSORY_NOTE_FIXTURE),
      env,
      {
        readRpcChainId: async () => 137,
        verifyWithTrustVC: async () => {
          throw new Error("TrustVC verifier mini-service is unreachable");
        },
      },
    );
    expect(result.report.verification.outcome).toBe("UNRESOLVED");
    expect(result.exitCode).toBe(1);
    expect(result.report.verification.preflightErrors.join(" ")).toMatch(
      /TrustVC verification failed|unreachable/i,
    );
    expect(result.report.verification.outcome).not.toBe("VERIFIED");
  });

  // S5a. Wrong RPC chain → UNRESOLVED.
  it("S5a. RPC endpoint returning a different chain ID → UNRESOLVED (no SDK call)", async () => {
    const { runReadOnlyVerification } = await import("@/lib/sgtx/tradetrust");
    const env = {
      SGTX_TRADETRUST_MODE: "READ_ONLY_POC",
      TRUSTVC_RPC_PROVIDER_URL: "http://example",
      TRUSTVC_EXPECTED_CHAIN_ID: "137",
      TRUSTVC_EXPECTED_TOKEN_REGISTRY: EXPECTED_REGISTRY,
      TRUSTVC_TRUSTED_ISSUER_DIDS: TRUSTED_ISSUER,
    };
    let sdkCalled = false;
    const result = await runReadOnlyVerification(
      buildEnvelope(PROMISSORY_NOTE_FIXTURE),
      env,
      {
        readRpcChainId: async () => 1,
        verifyWithTrustVC: async () => {
          sdkCalled = true;
          return { ok: true, errors: [], checks: [], sdkVersion: "test" };
        },
      },
    );
    expect(sdkCalled).toBe(false);
    expect(result.report.verification.outcome).toBe("UNRESOLVED");
    expect(result.report.verification.preflightErrors.join(" ")).toMatch(/chain ID/i);
  });

  // S5b. Wrong token registry → REJECTED.
  it("S5b. wrong token registry → REJECTED pre-SDK", async () => {
    const { runReadOnlyVerification } = await import("@/lib/sgtx/tradetrust");
    const env = {
      SGTX_TRADETRUST_MODE: "READ_ONLY_POC",
      TRUSTVC_RPC_PROVIDER_URL: "http://example",
      TRUSTVC_EXPECTED_CHAIN_ID: "137",
      TRUSTVC_EXPECTED_TOKEN_REGISTRY: EXPECTED_REGISTRY,
      TRUSTVC_TRUSTED_ISSUER_DIDS: TRUSTED_ISSUER,
    };
    let sdkCalled = false;
    const doc = JSON.parse(JSON.stringify(PROMISSORY_NOTE_FIXTURE));
    (doc as any).credentialStatus.tokenRegistry = "0x0000000000000000000000000000000000000001";
    const result = await runReadOnlyVerification(buildEnvelope(doc), env, {
      readRpcChainId: async () => 137,
      verifyWithTrustVC: async () => {
        sdkCalled = true;
        return { ok: true, errors: [], checks: [], sdkVersion: "test" };
      },
    });
    expect(sdkCalled).toBe(false);
    expect(result.report.verification.outcome).toBe("REJECTED");
    expect(result.report.verification.preflightErrors.join(" ")).toMatch(/Token Registry/i);
  });

  // S5c. Untrusted issuer → REJECTED.
  it("S5c. untrusted issuer → REJECTED pre-SDK", async () => {
    const { runReadOnlyVerification } = await import("@/lib/sgtx/tradetrust");
    const env = {
      SGTX_TRADETRUST_MODE: "READ_ONLY_POC",
      TRUSTVC_RPC_PROVIDER_URL: "http://example",
      TRUSTVC_EXPECTED_CHAIN_ID: "137",
      TRUSTVC_EXPECTED_TOKEN_REGISTRY: EXPECTED_REGISTRY,
      TRUSTVC_TRUSTED_ISSUER_DIDS: TRUSTED_ISSUER,
    };
    let sdkCalled = false;
    const doc = JSON.parse(JSON.stringify(PROMISSORY_NOTE_FIXTURE));
    (doc as any).issuer = "did:web:unknown.example:issuer:1";
    const result = await runReadOnlyVerification(buildEnvelope(doc), env, {
      readRpcChainId: async () => 137,
      verifyWithTrustVC: async () => {
        sdkCalled = true;
        return { ok: true, errors: [], checks: [], sdkVersion: "test" };
      },
    });
    expect(sdkCalled).toBe(false);
    expect(result.report.verification.outcome).toBe("REJECTED");
    expect(result.report.verification.preflightErrors.join(" ")).toMatch(/allowlist/i);
  });

  // S6. Missing TransferableRecords fragment → REJECTED.
  it("S6. the SGTX policy rejects when the TransferableRecords fragment is missing entirely", async () => {
    const { evaluateFragments } = await import("@/lib/sgtx/tradetrust/policy");
    const fragmentsWithoutTR = [
      { type: "DOCUMENT_INTEGRITY", name: "EcdsaW3CSignatureIntegrity", status: "VALID" },
      { type: "ISSUER_IDENTITY", name: "W3CIssuerIdentity", status: "VALID" },
      // No TransferableRecords DOCUMENT_STATUS fragment at all.
      { type: "DOCUMENT_STATUS", name: "W3CCredentialStatus", status: "VALID" },
    ];
    const result = evaluateFragments(fragmentsWithoutTR);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e: string) => e.includes("TransferableRecords"))).toBe(true);
  });

  // S7. Skipped TransferableRecords fragment → REJECTED.
  it("S7. the SGTX policy rejects when the TransferableRecords fragment is SKIPPED (not VALID)", async () => {
    const { evaluateFragments } = await import("@/lib/sgtx/tradetrust/policy");
    const fragmentsWithSkippedTR = [
      { type: "DOCUMENT_INTEGRITY", name: "EcdsaW3CSignatureIntegrity", status: "VALID" },
      { type: "ISSUER_IDENTITY", name: "W3CIssuerIdentity", status: "VALID" },
      { type: "DOCUMENT_STATUS", name: "TransferableRecords", status: "SKIPPED" },
    ];
    const result = evaluateFragments(fragmentsWithSkippedTR);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e: string) => e.includes("TransferableRecords"))).toBe(true);
  });

  // S8. INVALID TransferableRecords fragment → REJECTED.
  it("S8. the SGTX policy rejects when the TransferableRecords fragment is INVALID", async () => {
    const { evaluateFragments } = await import("@/lib/sgtx/tradetrust/policy");
    const fragmentsWithInvalidTR = [
      { type: "DOCUMENT_INTEGRITY", name: "EcdsaW3CSignatureIntegrity", status: "VALID" },
      { type: "ISSUER_IDENTITY", name: "W3CIssuerIdentity", status: "VALID" },
      { type: "DOCUMENT_STATUS", name: "TransferableRecords", status: "INVALID", reason: { message: "Token not found" } },
    ];
    const result = evaluateFragments(fragmentsWithInvalidTR);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e: string) => e.includes("TransferableRecords"))).toBe(true);
  });
});

// ─── Report invariants (read-only, no state mutation) ──────────────────────────
describe("SGTX-TradeTrust report invariants — read-only by construction", () => {
  it("I1. stateBoundaries + reconciliation + execution are read-only (NOT_CHECKED / UNRESOLVED / false)", async () => {
    const { buildReport, parseConfig } = await import("@/lib/sgtx/tradetrust/policy");
    const config = parseConfig({
      SGTX_TRADETRUST_MODE: "READ_ONLY_POC",
      TRUSTVC_RPC_PROVIDER_URL: "http://example",
      TRUSTVC_EXPECTED_CHAIN_ID: String(EXPECTED_CHAIN_ID),
      TRUSTVC_EXPECTED_TOKEN_REGISTRY: EXPECTED_REGISTRY,
      TRUSTVC_TRUSTED_ISSUER_DIDS: TRUSTED_ISSUER,
    });
    const report = buildReport({
      envelope: buildEnvelope(PROMISSORY_NOTE_FIXTURE),
      config,
      rpcChainId: EXPECTED_CHAIN_ID,
      sdkResult: {
        ok: true,
        errors: [],
        checks: [
          { type: "DOCUMENT_INTEGRITY", name: "EcdsaW3CSignatureIntegrity", status: "VALID", reasonCode: null, reason: null },
          { type: "ISSUER_IDENTITY", name: "W3CIssuerIdentity", status: "VALID", reasonCode: null, reason: null },
          { type: "DOCUMENT_STATUS", name: "TransferableRecords", status: "VALID", reasonCode: null, reason: null },
        ],
      },
      temporalCheck: { ok: true, checks: [], errors: [] },
    });
    // Holder + beneficiary/owner NOT_CHECKED.
    expect(report.stateBoundaries.currentHolder).toBe("NOT_CHECKED");
    expect(report.stateBoundaries.currentBeneficiaryOrOwner).toBe("NOT_CHECKED");
    expect(report.stateBoundaries.cargoReleaseAuthorization).toBe("NOT_GRANTED");
    expect(report.stateBoundaries.legalEffect).toBe("NOT_DETERMINED");
    expect(report.stateBoundaries.customsState).toBe("NOT_CHECKED");
    expect(report.stateBoundaries.bankSettlementState).toBe("NOT_CHECKED");
    expect(report.stateBoundaries.sgtxUstnExistence).toBe("NOT_CHECKED");
    // Reconciliation UNRESOLVED.
    expect(report.reconciliation.status).toBe("UNRESOLVED");
    // No registry write / transaction / release.
    expect(report.execution.transactionsSent).toBe(false);
    expect(report.execution.registryWriteMethodsEnabled).toBe(false);
    expect(report.execution.releaseAuthorized).toBe(false);
    expect(report.execution.productionEnabled).toBe(false);
  });
});

// ─── Architectural boundary (no Governor / OPA / WasmEdge / Loom / NATS / registry-write) ─
describe("SGTX-TradeTrust architectural boundary — Governor / Loom / OPA / WasmEdge / NATS / registry-write preserved", () => {
  it("B1. the tradetrust route + adapter + policy + runner import no Governor/OPA/WasmEdge/Loom/NATS, and invoke no registry-write method", async () => {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const files = [
      "src/app/api/sgtx/tradetrust/verify/route.ts",
      "src/lib/sgtx/tradetrust/trustvc-adapter.ts",
      "src/lib/sgtx/tradetrust/policy.ts",
      "src/lib/sgtx/tradetrust/rpc.ts",
      "src/lib/sgtx/tradetrust/index.ts",
    ];
    let combined = "";
    for (const rel of files) {
      combined += "\n// === " + rel + " ===\n";
      combined += await fs.readFile(path.join(process.cwd(), rel), "utf-8");
    }
    const importLines = combined
      .split("\n")
      .filter((l) => l.trim().startsWith("import") || (l.trim().startsWith("const ") && l.includes("require(")))
      .join("\n");
    expect(importLines).not.toMatch(/from ['"]@\/lib\/sgtx\/governor['"]/);
    expect(importLines).not.toMatch(/from ['"]@\/lib\/sgtx\/opa['"]/);
    expect(importLines).not.toMatch(/from ['"]@\/lib\/sgtx\/wasm['"]/);
    expect(importLines).not.toMatch(/from ['"]@\/lib\/sgtx\/loom['"]/);
    expect(importLines).not.toMatch(/from ['"]@\/lib\/sgtx\/nats['"]/);
    const codeLines = combined
      .split("\n")
      .filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*"))
      .join("\n");
    expect(codeLines).not.toMatch(
      /\b(mint|transferBeneficiary|transferHolder|transferOwners|rejectTransferBeneficiary|rejectTransferHolder|rejectTransferOwners|returnToIssuer|acceptReturned|rejectReturned|surrender|burn|deployTokenRegistry|documentStoreIssue|documentStoreRevoke|cancelTransaction)\s*\(/,
    );
  });

  it("B2. the mini-service imports ONLY verifyDocument from @trustvc/trustvc (no signer / wallet / registry-write helpers) + no wildcard CORS", async () => {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const src = await fs.readFile(
      path.join(process.cwd(), "mini-services/tradetrust-verifier/index.ts"),
      "utf-8",
    );
    expect(src).toMatch(/import \{ verifyDocument \} from ['"]@trustvc\/trustvc['"]/);
    const trustvcImportLine = src
      .split("\n")
      .find((l) => l.includes("@trustvc/trustvc"));
    expect(trustvcImportLine).toBeDefined();
    expect(trustvcImportLine!).not.toMatch(/Wallet|Signer|mint|transferBeneficiary|transferHolder|surrender|burn|deployTokenRegistry|cancelTransaction/);
    const codeLines = src
      .split("\n")
      .filter((l) => !l.trim().startsWith("//") && !l.trim().startsWith("*"))
      .join("\n");
    expect(codeLines).not.toMatch(
      /\b(mint|transferBeneficiary|transferHolder|transferOwners|rejectTransfer|returnToIssuer|acceptReturned|rejectReturned|surrender|burn|deployTokenRegistry|documentStoreIssue|documentStoreRevoke|cancelTransaction)\s*\(/,
    );
    // No wildcard CORS.
    expect(src).not.toMatch(/access-control-allow-origin['"]?\s*[:,]\s*['"]\*['"]/);
  });
});

// ─── Mini-service hardening (mandate §2) ─────────────────────────────────────
describe.skipIf(!servicesReachable)("SGTX-TradeTrust mini-service hardening — shared-secret auth + server-side RPC", () => {
  // H1. No shared-secret header → 401.
  it("H1. POST /verify with no shared-secret header is rejected with 401", async () => {
    const res = await fetch(`${VERIFIER_BASE}/verify`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ document: PROMISSORY_NOTE_FIXTURE }),
      signal: AbortSignal.timeout(10_000),
    });
    expect(res.status).toBe(401);
  });

  // H2. Wrong shared-secret → 401.
  it("H2. POST /verify with a wrong shared-secret header is rejected with 401", async () => {
    const res = await fetch(`${VERIFIER_BASE}/verify`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sgtx-verifier-secret": "wrong-secret",
      },
      body: JSON.stringify({ document: PROMISSORY_NOTE_FIXTURE }),
      signal: AbortSignal.timeout(10_000),
    });
    expect(res.status).toBe(401);
  });

  // H3. Caller-supplied bogus RPC URL is IGNORED — server-side RPC is used.
  it("H3. caller-supplied bogus RPC URL is ignored — server-side RPC URL is used", async () => {
    const res = await fetch(`${VERIFIER_BASE}/verify`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sgtx-verifier-secret": VERIFIER_SHARED_SECRET,
      },
      body: JSON.stringify({
        document: PROMISSORY_NOTE_FIXTURE,
        rpcProviderUrl: "http://attacker.example/rpc",
      }),
      signal: AbortSignal.timeout(45_000),
    });
    expect(res.ok).toBe(true);
    const body = await res.json() as { ok: boolean; checks: any[]; rpc: { providerUrl: string } };
    // The returned RPC providerUrl must be the server-side one (Polygon
    // publicnode), NOT the attacker's URL.
    expect(body.rpc.providerUrl).toBe("https://polygon-bor-rpc.publicnode.com");
    expect(body.rpc.providerUrl).not.toMatch(/attacker\.example/);
  });

  // H4. Document declaring wrong chain → server-side preflight rejects
  // (the mini-service refuses to invoke the SDK).
  it("H4. document declaring wrong chain → server-side preflight rejects (SDK not invoked)", async () => {
    const tampered: Record<string, unknown> = JSON.parse(
      JSON.stringify(PROMISSORY_NOTE_FIXTURE),
    );
    const cs = tampered.credentialStatus as Record<string, unknown>;
    const tn = cs.tokenNetwork as Record<string, unknown>;
    tn.chainId = 1; // wrong chain (mainnet) — expected 137 (Polygon)
    const res = await fetch(`${VERIFIER_BASE}/verify`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sgtx-verifier-secret": VERIFIER_SHARED_SECRET,
      },
      body: JSON.stringify({ document: tampered }),
      signal: AbortSignal.timeout(10_000),
    });
    expect(res.ok).toBe(true);
    const body = await res.json() as { ok: boolean; errors: string[]; checks: any[] };
    expect(body.ok).toBe(false);
    expect(body.checks.length).toBe(0);
    expect(body.errors[0]).toMatch(/chain/i);
  });

  // H5. Document declaring wrong registry → server-side preflight rejects.
  it("H5. document declaring wrong registry → server-side preflight rejects (SDK not invoked)", async () => {
    const tampered: Record<string, unknown> = JSON.parse(
      JSON.stringify(PROMISSORY_NOTE_FIXTURE),
    );
    const cs = tampered.credentialStatus as Record<string, unknown>;
    cs.tokenRegistry = "0x0000000000000000000000000000000000000001";
    const res = await fetch(`${VERIFIER_BASE}/verify`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sgtx-verifier-secret": VERIFIER_SHARED_SECRET,
      },
      body: JSON.stringify({ document: tampered }),
      signal: AbortSignal.timeout(10_000),
    });
    expect(res.ok).toBe(true);
    const body = await res.json() as { ok: boolean; errors: string[]; checks: any[] };
    expect(body.ok).toBe(false);
    expect(body.checks.length).toBe(0);
    expect(body.errors[0]).toMatch(/registry/i);
  });

  // H6. Container-network connectivity: the SGTX route's adapter
  // reaches the verifier through a custom URL (simulating a Docker
  // Compose hostname like `http://verifier:3005` or an external TLS
  // URL like `https://verifier.example.com`). The adapter's
  // `getVerifierUrl()` reads `process.env.SGTX_TRADETRUST_VERIFIER_URL`
  // at call time, so a runtime override takes effect without a module
  // reload.
  //
  // This test demonstrates connectivity through a NON-default URL by
  // starting a SECOND verifier process on a different port and pointing
  // the adapter at it. The adapter must reach the second verifier and
  // return its health-confirmed fragments.
  it("H6. the SGTX adapter reaches the verifier through a custom URL (container hostname / external TLS URL)", { timeout: 60_000 }, async () => {
    // Spawn a SECOND verifier on a different port (13005) using the
    // same shared secret. This simulates a separately-deployed
    // container reachable via a custom hostname.
    const { spawn } = await import("node:child_process");
    const fs = await import("node:fs/promises");
    const path = await import("node:path");

    // Write a tiny spawn script that sets the override env + starts bun.
    const scriptPath = path.join(process.cwd(), ".tmp-spawn-verifier-13005.sh");
    // Portable spawn script: inherits the current process env (which has
    // SGTX_TRADETRUST_VERIFIER_SHARED_SECRET + TRUSTVC_* set — by the CI
    // workflow env block in CI, or by the test runner locally). Uses
    // process.cwd() (the project root) rather than a hardcoded absolute
    // path so it works in both the dev sandbox AND the CI runner.
    await fs.writeFile(scriptPath, `#!/bin/bash
export SGTX_TRADETRUST_VERIFIER_PORT=13005
export SGTX_TRADETRUST_VERIFIER_HOST=127.0.0.1
cd "${process.cwd()}/mini-services/tradetrust-verifier"
nohup bun index.ts > /tmp/tradetrust-verifier-13005.log 2>&1 &
echo \$!
`);
    await fs.chmod(scriptPath, "755");

    // Spawn the second verifier.
    const child = spawn("bash", [scriptPath], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();

    // Wait for the second verifier to come up.
    let healthOk = false;
    for (let i = 0; i < 30; i++) {
      try {
        const r = await fetch("http://127.0.0.1:13005/health", {
          signal: AbortSignal.timeout(500),
        });
        if (r.ok) {
          const j = (await r.json()) as { status?: string };
          if (j?.status === "ok") {
            healthOk = true;
            break;
          }
        }
      } catch {
        // not up yet
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    expect(healthOk).toBe(true);

    // Now override the adapter's VERIFIER_URL env var to point at the
    // second verifier. This simulates a container hostname or external
    // TLS URL. The adapter reads the env at CALL time (see
    // trustvc-adapter.ts:getVerifierUrl()).
    const previousUrl = process.env.SGTX_TRADETRUST_VERIFIER_URL;
    process.env.SGTX_TRADETRUST_VERIFIER_URL = "http://127.0.0.1:13005";
    try {
      const { verifyWithTrustVC } = await import(
        "@/lib/sgtx/tradetrust/trustvc-adapter"
      );
      const result = await verifyWithTrustVC(
        PROMISSORY_NOTE_FIXTURE,
        "https://polygon-bor-rpc.publicnode.com",
      );
      // The adapter must have reached the SECOND verifier (port 13005)
      // and returned real SDK fragments. The fragments list is non-
      // empty — proving the call went through the custom URL.
      expect(result.errors.length).toBe(0);
      expect(result.checks.length).toBeGreaterThan(0);
      // Verify the fragments came from the real SDK (canonical names).
      const names = result.checks.map((c) => c.name);
      expect(names).toContain("EcdsaW3CSignatureIntegrity");
      expect(names).toContain("W3CIssuerIdentity");
      expect(names).toContain("TransferableRecords");
    } finally {
      process.env.SGTX_TRADETRUST_VERIFIER_URL = previousUrl;
      // Kill the second verifier.
      try {
        process.kill(-child.pid!, "SIGTERM");
      } catch {
        // Best-effort kill.
      }
      try {
        await fs.unlink(scriptPath);
      } catch {
        // Best-effort cleanup.
      }
    }
  });
});

// ─── eBL ACCEPTANCE GATE — BLOCKED ────────────────────────────────────────────
describe.skipIf(!servicesReachable)("SGTX-TradeTrust eBL acceptance gate — BLOCKED (per mandate §1)", () => {
  // This gate is BLOCKED because no authorized eBL test fixture is
  // available in the TrustVC SDK distribution. We do NOT fabricate a
  // test eBL or claim success. We verify the BLOCKED status with real
  // evidence (inspecting the SDK's shipped fixtures and confirming
  // none of them is an eBL).
  it("EBL_GATE. the TrustVC SDK ships NO authorized eBL fixture — gate is BLOCKED, not PASSED", async () => {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const fixturesDir = path.join(
      process.cwd(),
      "node_modules/@trustvc/trustvc/dist/esm/__tests__/fixtures",
    );
    const files = (await fs.readdir(fixturesDir)).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThan(0);
    // Inspect every shipped fixture and confirm none is an eBL.
    const eBLIndicators = [
      "BillOfLading",
      "ElectronicBillOfLading",
      "bill-of-lading",
      "billoflading",
    ];
    const findings: Array<{ file: string; credentialSubjectType: string; renderTemplate: string; isEBL: boolean }> = [];
    for (const f of files) {
      const raw = await fs.readFile(path.join(fixturesDir, f), "utf-8");
      const parsed = JSON.parse(raw);
      const csType = JSON.stringify(parsed?.credentialSubject?.type ?? "");
      const renderTemplate = JSON.stringify(parsed?.renderMethod?.[0]?.templateName ?? parsed?.$template?.name ?? "");
      const isEBL = eBLIndicators.some((ind) =>
        csType.toLowerCase().includes(ind.toLowerCase()) ||
        renderTemplate.toLowerCase().includes(ind.toLowerCase()),
      );
      findings.push({ file: f, credentialSubjectType: csType, renderTemplate, isEBL });
    }
    // None of the shipped fixtures is an eBL.
    const ebls = findings.filter((f) => f.isEBL);
    expect(ebls).toEqual([]);
    // The gate is BLOCKED. We do not claim VERIFIED for an eBL.
    // (The PromissoryNote fixture used in test S1 is NOT an eBL — it's
    // a generic transferable-record credential used as a SDK smoke
    // test, NOT as eBL acceptance evidence.)
    // Document the BLOCKED status in the test output for the audit trail.
    expect(ebls.length).toBe(0);
  });
});

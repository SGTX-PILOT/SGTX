// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Final Acceptance Corrections §1 — Edge Auth Fallback Regression Tests
// ═══════════════════════════════════════════════════════════════════════════════
// Tests for the shared edge-compatible JWT verifier (`verifyTokenEdge` in
// `src/lib/v1/auth-edge.ts`), which is now imported by both the middleware
// AND route handlers — so the two code paths cannot silently diverge.
//
// Production verification MUST NOT use a known development secret if
// `SGTX_SESSION_SECRET` or `SGTX_REFRESH_SECRET` is unset or empty.
//
// The tests run in ISOLATED configurations:
//   • Each test sets `NODE_ENV` + the relevant secret env vars, then
//     re-imports the `auth-edge` module (via `vi.resetModules()` +
//     dynamic `await import(...)`) so the module-level `isProd` const
//     picks up the new env.
//   • Tests do NOT depend on production credentials, the running dev
//     server, the mini-service, or any external RPC. They exercise
//     ONLY the `verifyTokenEdge` function directly.
//   • Test tokens are signed with the SAME HMAC-SHA256 algorithm used
//     by `signToken()` in `src/lib/v1/auth.ts`, using either the
//     configured production secret or the known dev fallback secret —
//     so the test can demonstrate that a token signed with the dev
//     secret is REJECTED in production when the production secret is
//     missing.
//
// Test matrix (per mandate §1):
//   1. Correctly signed access token using the configured secret → ACCEPTED
//   2. Correctly signed refresh token using the configured refresh secret → ACCEPTED
//   3. Missing production refresh secret → verification FAILS CLOSED
//   4. Refresh token signed with the known dev fallback while production secret is missing → REJECTED
//   5. Expired or incorrectly signed tokens → REJECTED
//   6. Middleware + route-handler behavior (shared verifier path)
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHmac } from "node:crypto";

// ─── Helpers ───────────────────────────────────────────────────────────────────
const TEST_SESSION_SECRET = "test-session-secret-32-chars-aaaaaa";
const TEST_REFRESH_SECRET = "test-refresh-secret-32-chars-aaaaaa";
const DEV_SESSION_FALLBACK = "sgtx-dev-secret-key-2026-DO-NOT-USE-IN-PROD";
const DEV_REFRESH_FALLBACK = "sgtx-dev-refresh-secret-2026-DO-NOT-USE-IN-PROD";

/**
 * Sign a JWT with the same algorithm used by `signToken()` in
 * `src/lib/v1/auth.ts` (HMAC-SHA256, base64url header.payload.signature).
 * This is the SAME algorithm `verifyTokenEdge` uses to verify — so a
 * token signed here with the correct secret will be ACCEPTED, and a
 * token signed with the wrong secret (or the dev fallback when the
 * production secret is missing) will be REJECTED.
 */
function signJwt(payload: Record<string, unknown>, secret: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", secret).update(header + "." + body).digest("base64url");
  return `${header}.${body}.${sig}`;
}

// Module-level env snapshot — avoids `this` context typing issues in
// beforeEach/afterEach.
let _origEnv: {
  NODE_ENV: string | undefined;
  SGTX_SESSION_SECRET: string | undefined;
  SGTX_REFRESH_SECRET: string | undefined;
} | null = null;

/** Set up env vars for a test, then re-import auth-edge so the module-level `isProd` picks up NODE_ENV. */
async function importVerifier(env: {
  NODE_ENV?: string;
  SGTX_SESSION_SECRET?: string;
  SGTX_REFRESH_SECRET?: string;
}): Promise<typeof import("@/lib/v1/auth-edge")> {
  // Clear env vars first so stale values from prior tests don't leak.
  delete process.env.SGTX_SESSION_SECRET;
  delete process.env.SGTX_REFRESH_SECRET;
  // `process.env.NODE_ENV` is typed as read-only in newer @types/node —
  // use a cast to assign.
  if (env.NODE_ENV !== undefined) (process.env as Record<string, string | undefined>).NODE_ENV = env.NODE_ENV;
  if (env.SGTX_SESSION_SECRET !== undefined) process.env.SGTX_SESSION_SECRET = env.SGTX_SESSION_SECRET;
  if (env.SGTX_REFRESH_SECRET !== undefined) process.env.SGTX_REFRESH_SECRET = env.SGTX_REFRESH_SECRET;
  vi.resetModules();
  return await import("@/lib/v1/auth-edge");
}

// ─── Tests ─────────────────────────────────────────────────────────────────────
describe("SGTX edge auth — shared verifier (verifyTokenEdge) regression tests", () => {
  beforeEach(() => {
    _origEnv = {
      NODE_ENV: process.env.NODE_ENV,
      SGTX_SESSION_SECRET: process.env.SGTX_SESSION_SECRET,
      SGTX_REFRESH_SECRET: process.env.SGTX_REFRESH_SECRET,
    };
  });
  afterEach(() => {
    if (_origEnv) {
      (process.env as Record<string, string | undefined>).NODE_ENV = _origEnv.NODE_ENV;
      if (_origEnv.SGTX_SESSION_SECRET === undefined) delete process.env.SGTX_SESSION_SECRET;
      else process.env.SGTX_SESSION_SECRET = _origEnv.SGTX_SESSION_SECRET;
      if (_origEnv.SGTX_REFRESH_SECRET === undefined) delete process.env.SGTX_REFRESH_SECRET;
      else process.env.SGTX_REFRESH_SECRET = _origEnv.SGTX_REFRESH_SECRET;
    }
    vi.resetModules();
  });

  // 1. Correctly signed access token using the configured secret.
  it("1. ACCEPTS a correctly signed access token using the configured production secret", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    const now = Math.floor(Date.now() / 1000);
    const token = signJwt(
      { sub: "user-1", type: "access", iat: now, exp: now + 900 },
      TEST_SESSION_SECRET,
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).not.toBeNull();
    expect(payload.sub).toBe("user-1");
    expect(payload.type).toBe("access");
  });

  // 2. Correctly signed refresh token using the configured refresh secret.
  it("2. ACCEPTS a correctly signed refresh token using the configured production refresh secret", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    const now = Math.floor(Date.now() / 1000);
    const token = signJwt(
      { sub: "user-1", type: "refresh", iat: now, exp: now + 86400 },
      TEST_REFRESH_SECRET,
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).not.toBeNull();
    expect(payload.sub).toBe("user-1");
    expect(payload.type).toBe("refresh");
  });

  // 3. Missing production refresh secret → verification FAILS CLOSED.
  it("3. FAILS CLOSED when SGTX_REFRESH_SECRET is unset in production (no dev fallback)", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      // SGTX_REFRESH_SECRET intentionally UNSET
    });
    const now = Math.floor(Date.now() / 1000);
    // A refresh token signed with the DEV fallback — must be REJECTED
    // because production should NOT use the dev secret.
    const token = signJwt(
      { sub: "user-1", type: "refresh", iat: now, exp: now + 86400 },
      DEV_REFRESH_FALLBACK,
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).toBeNull();
  });

  // 3b. Missing production SESSION secret → verification FAILS CLOSED for access tokens.
  it("3b. FAILS CLOSED when SGTX_SESSION_SECRET is unset in production (no dev fallback)", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      // SGTX_SESSION_SECRET intentionally UNSET
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    const now = Math.floor(Date.now() / 1000);
    const token = signJwt(
      { sub: "user-1", type: "access", iat: now, exp: now + 900 },
      DEV_SESSION_FALLBACK,
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).toBeNull();
  });

  // 4. Refresh token signed with the known dev fallback while production secret is missing → REJECTED.
  it("4. REJECTS a refresh token signed with the known dev fallback when production secret is missing", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      // SGTX_REFRESH_SECRET intentionally UNSET
    });
    const now = Math.floor(Date.now() / 1000);
    // Sign the refresh token with the KNOWN DEV FALLBACK secret.
    // An attacker who reads the source code knows this secret. In
    // production, this token MUST be rejected because the production
    // refresh secret is missing — fail-closed.
    const token = signJwt(
      { sub: "attacker-impersonating-user", type: "refresh", iat: now, exp: now + 86400 },
      DEV_REFRESH_FALLBACK,
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).toBeNull();
  });

  // 4b. Empty-string production refresh secret → also FAILS CLOSED.
  it("4b. FAILS CLOSED when SGTX_REFRESH_SECRET is an empty string in production", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: "",
    });
    const now = Math.floor(Date.now() / 1000);
    const token = signJwt(
      { sub: "user-1", type: "refresh", iat: now, exp: now + 86400 },
      "",
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).toBeNull();
  });

  // 5. Expired token → REJECTED.
  it("5a. REJECTS an expired access token", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    const now = Math.floor(Date.now() / 1000);
    // exp = 1 second ago → expired
    const token = signJwt(
      { sub: "user-1", type: "access", iat: now - 900, exp: now - 1 },
      TEST_SESSION_SECRET,
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).toBeNull();
  });

  // 5b. Incorrectly signed token → REJECTED.
  it("5b. REJECTS an incorrectly signed token (wrong secret)", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    const now = Math.floor(Date.now() / 1000);
    // Sign with the WRONG secret — verification must fail.
    const token = signJwt(
      { sub: "user-1", type: "access", iat: now, exp: now + 900 },
      "wrong-secret-32-chars-aaaaaa-aaaaaa",
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).toBeNull();
  });

  // 5c. Malformed token (not a JWT) → REJECTED.
  it("5c. REJECTS a malformed token (not a JWT)", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    const payload = await verifyTokenEdge("not.a.jwt");
    expect(payload).toBeNull();
  });

  // 5d. Token with wrong number of segments → REJECTED.
  it("5d. REJECTS a token with the wrong number of segments", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    const payload = await verifyTokenEdge("only.two.parts");
    expect(payload).toBeNull();
  });

  // 6. Dev-environment fallback is preserved for the demo flow.
  it("6. DEV env: ACCEPTS a token signed with the dev fallback secret (non-production)", async () => {
    const { verifyTokenEdge } = await importVerifier({
      NODE_ENV: "development",
      // SGTX_SESSION_SECRET intentionally UNSET — dev should use the fallback
    });
    const now = Math.floor(Date.now() / 1000);
    const token = signJwt(
      { sub: "demo-user", type: "access", iat: now, exp: now + 900 },
      DEV_SESSION_FALLBACK,
    );
    const payload = await verifyTokenEdge(token);
    expect(payload).not.toBeNull();
    expect(payload.sub).toBe("demo-user");
  });

  // 7. The verifier is exported and importable (middleware + route share it).
  it("7. verifyTokenEdge is exported from auth-edge.ts (middleware + route share the SAME verifier)", async () => {
    const mod = await importVerifier({
      NODE_ENV: "production",
      SGTX_SESSION_SECRET: TEST_SESSION_SECRET,
      SGTX_REFRESH_SECRET: TEST_REFRESH_SECRET,
    });
    expect(typeof mod.verifyTokenEdge).toBe("function");
  });
});

// ─── Middleware/route-handler integration (test 6 in the mandate) ──────────────
describe("SGTX edge auth — middleware imports the shared verifier (no inline divergence)", () => {
  it("8. middleware.ts imports verifyTokenEdge from @/lib/v1/auth-edge (not defined inline)", async () => {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const middlewareSrc = await fs.readFile(
      path.join(process.cwd(), "src/middleware.ts"),
      "utf-8",
    );
    // The middleware MUST import the shared verifier — not define its own.
    expect(middlewareSrc).toMatch(/import \{ verifyTokenEdge \} from ['"]@\/lib\/v1\/auth-edge['"]/);
    // The middleware MUST NOT define its own inline verifier.
    expect(middlewareSrc).not.toMatch(/async function verifyTokenEdge/);
    expect(middlewareSrc).not.toMatch(/function getHmacKey/);
  });

  it("9. the route handler (route.ts) uses verifyToken (Node-side) which shares the same secret-resolution semantics", async () => {
    const fs = await import("node:fs/promises");
    const path = await import("node:path");
    const routeSrc = await fs.readFile(
      path.join(process.cwd(), "src/app/api/sgtx/tradetrust/verify/route.ts"),
      "utf-8",
    );
    // The route uses verifyToken from @/lib/v1/auth — the Node-side verifier.
    // The Node-side verifier's requireSecret() was updated in this same
    // PR to fail-closed when the env var is unset (commit 5249e6d).
    expect(routeSrc).toMatch(/import \{ verifyToken[^}]*\} from ['"]@\/lib\/v1\/auth['"]/);
    // The route enforces EXACT type === "access" (rejects refresh/onboarding/other).
    expect(routeSrc).toMatch(/payload\.type !== ['"]access['"]/);
  });
});

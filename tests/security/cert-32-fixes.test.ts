// ═══════════════════════════════════════════════════════════════════════════════
// CERT-7 / CERT-19 / CERT-32: Security negative-path tests
// ═══════════════════════════════════════════════════════════════════════════════
//
// These tests assert that the security fixes from CERT-32 hold:
//
//   1. The universal "sgtx-demo" backdoor password is no longer accepted.
//   2. The dev-mode middleware auth bypass is no longer present.
//   3. No hardcoded Turso JWT literal exists in the production runtime
//      database clients (db.ts, db-fresh.ts, prisma.config.ts).
//
// These are static-analysis tests — they grep the source code for the
// patterns that should NOT be there. They fail the build if a regression
// re-introduces a P0 security issue.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function readSource(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), 'utf-8');
}

describe('CERT-32 P0 FIX: Universal "sgtx-demo" backdoor removed', () => {
  it('login route no longer accepts "sgtx-demo" as a fallback password', () => {
    const src = readSource('src/app/api/v1/auth/login/route.ts');
    // The backdoor was: `if (password === "sgtx-demo") { valid = true; ... }`
    expect(src).not.toMatch(/password\s*===\s*["']sgtx-demo["']/);
    // The replacement code must explicitly reject employees without a
    // passwordHash.
    expect(src).toMatch(/if\s*\(!employee\.passwordHash\)/);
    expect(src).toMatch(/Invalid email or password/);
  });

  it('hashPassword is no longer imported by the login route (no auto-hash backdoor)', () => {
    const src = readSource('src/app/api/v1/auth/login/route.ts');
    expect(src).not.toMatch(/hashPassword/);
  });
});

describe('CERT-32 P0 FIX: Dev-mode middleware auth bypass removed', () => {
  it('middleware no longer allows unauthenticated requests in non-prod', () => {
    const src = readSource('src/proxy.ts');
    // The bypass was: `if (isProd) { return 401 } ... return response` for
    // missing tokens. We now always return 401.
    // We check for the actual `response.headers.set("X-Auth-Warning"...)` call —
    // the comment in the file mentions the header name as documentation, which
    // is fine; only the actual code call must be gone.
    expect(src).not.toMatch(/response\.headers\.set\(["']X-Auth-Warning["']/);
    // The new code must always reject a missing token.
    expect(src).toMatch(/if\s*\(!token\)\s*{[\s\S]*?Authentication required[\s\S]*?}/);
  });
});

describe('CERT-32 P0 FIX: No hardcoded Turso JWT in production runtime', () => {
  it('src/lib/db.ts has no Turso JWT literal', () => {
    const src = readSource('src/lib/db.ts');
    // The JWT literal pattern (the actual credential value) must be gone.
    expect(src).not.toMatch(/eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9/);
    // The variable declaration `TURSO_TOKEN_FALLBACK = ...` must be gone.
    // (Comments mentioning the name are acceptable as documentation.)
    expect(src).not.toMatch(/(?:const|let|var)\s+TURSO_TOKEN_FALLBACK/);
  });

  it('src/lib/db-fresh.ts has no Turso JWT literal', () => {
    const src = readSource('src/lib/db-fresh.ts');
    expect(src).not.toMatch(/eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9/);
    expect(src).not.toMatch(/(?:const|let|var)\s+TURSO_TOKEN_FALLBACK/);
  });

  it('prisma.config.ts has no Turso JWT literal', () => {
    const src = readSource('prisma.config.ts');
    expect(src).not.toMatch(/eyJhbGciOiJFZERTQSIsInR5cCI6IkpXVCJ9/);
    expect(src).not.toMatch(/(?:const|let|var)\s+TURSO_TOKEN_FALLBACK/);
  });

  it('db.ts throws an explicit error if no DB config is present in production', () => {
    const src = readSource('src/lib/db.ts');
    expect(src).toMatch(/No database configuration in production/);
  });
});

describe('CERT-32: Demo login endpoint is dev-only', () => {
  it('demo-login route rejects production requests', () => {
    const src = readSource('src/app/api/v1/auth/demo-login/route.ts');
    expect(src).toMatch(/NODE_ENV.*===.*["']production["']/);
    expect(src).toMatch(/status:\s*404/);
  });

  it('demo-login route mints demo-scoped JWTs (not full-scope)', () => {
    const src = readSource('src/app/api/v1/auth/demo-login/route.ts');
    expect(src).toMatch(/scope:\s*\[["']demo["']\]/);
  });
});

describe('CERT-3: Silent PortalContent fallback removed', () => {
  it('PortalContent.tsx no longer has the silent CommandCenter fallback', () => {
    const src = readSource('src/components/portals/PortalContent.tsx');
    // The previous fallback was a bare `return <CommandCenter portal={portal} data={data} />;`
    // at the end of the function. The new code returns a
    // <PortalTabResolutionError> instead.
    expect(src).toMatch(/PortalTabResolutionError/);
    // The old silent fallback line should no longer be present as the
    // terminal return of the function. (It's still referenced elsewhere
    // for legitimate uses, so we check for the specific pattern.)
    expect(src).not.toMatch(/\/\/ Fallback\s*\n\s*return\s*<CommandCenter\s+portal=\{portal\}\s+data=\{data\}\s*\/>/);
  });
});

describe('CERT-13: File Dispute workflow is wired', () => {
  it('PortalContent.tsx imports FileDisputeModal', () => {
    const src = readSource('src/components/portals/PortalContent.tsx');
    expect(src).toMatch(/from\s+["']@\/components\/sgtx\/dispute-screens["']/);
    expect(src).toMatch(/FileDisputeModal/);
  });

  it('dispute-screens.tsx exports FileDisputeModal', () => {
    const src = readSource('src/components/sgtx/dispute-screens.tsx');
    expect(src).toMatch(/export\s+function\s+FileDisputeModal/);
  });

  it('FileDisputeModal POSTs to /api/sgtx/disputes/file', () => {
    const src = readSource('src/components/sgtx/dispute-screens.tsx');
    expect(src).toMatch(/\/api\/sgtx\/disputes\/file/);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// CERT-32 dev isolation (2026-12-06 (f)): a bare TURSO_AUTH_TOKEN must never
// flip a DEV client to production Turso. Root cause: src/lib/db-fresh.ts carried
// a DUPLICATED resolver whose bare-token branch ran before the file: check —
// with TURSO_AUTH_TOKEN in .env (a restore-env REQUIRED_CRED), the "fresh"
// client connected dev to PRODUCTION Turso (Prisma 401s, incident 2026-12-06
// 15:28 UTC). The resolver is now imported from src/lib/db.ts (single source
// of truth); these tests lock both the behaviour and the ordering class.
// ═══════════════════════════════════════════════════════════════════════════════

describe('CERT-32 dev isolation: bare TURSO_AUTH_TOKEN must not flip dev to production Turso', () => {
  const ENV_KEYS = ['DATABASE_URL', 'TURSO_AUTH_TOKEN', 'TURSO_LIBSQL_URL', 'NODE_ENV', 'NEXT_PHASE'] as const;
  // Next.js declares process.env.NODE_ENV read-only (TS2540); widen to a
  // writable view for the save/restore brackets — same object reference, no copy.
  const env = process.env as unknown as Record<string, string | undefined>;
  let saved: Record<string, string | undefined> = {};

  beforeEach(() => {
    saved = {};
    for (const k of ENV_KEYS) saved[k] = env[k];
  });
  afterEach(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete env[k];
      else env[k] = saved[k];
    }
  });

  it('resolveDbConfig(): dev + file: DATABASE_URL + bare TURSO_AUTH_TOKEN → local SQLite (Priority 3)', async () => {
    const { resolveDbConfig } = await import('@/lib/db');
    env.DATABASE_URL = 'file:./db/custom.db';
    env.TURSO_AUTH_TOKEN = 'regression-fixture-token-not-a-secret';
    delete env.TURSO_LIBSQL_URL;
    env.NODE_ENV = 'development';
    delete env.NEXT_PHASE;
    expect(resolveDbConfig()).toEqual({ mode: 'local-sqlite', url: 'file:./db/custom.db' });
  });

  it('resolveDbConfig(): production + bare TURSO_AUTH_TOKEN → Turso (Priority 4 intact)', async () => {
    const { resolveDbConfig } = await import('@/lib/db');
    env.DATABASE_URL = 'file:./db/custom.db';
    env.TURSO_AUTH_TOKEN = 'regression-fixture-token-not-a-secret';
    delete env.TURSO_LIBSQL_URL;
    env.NODE_ENV = 'production';
    delete env.NEXT_PHASE;
    const cfg = resolveDbConfig();
    expect(cfg.mode).toBe('turso');
    expect(cfg.authToken).toBe('regression-fixture-token-not-a-secret');
  });

  it('db-fresh.ts consumes the certified resolver from ./db (no drifted duplicate)', () => {
    const src = readSource('src/lib/db-fresh.ts');
    // 2026-12-13: the import may also carry getNodeRequire (shared bundler-portable
    // pg-adapter loader — see db-fresh.ts PROD FIX note); the certified
    // invariant is that resolveDbConfig comes from ./db, not a local copy.
    expect(src).toMatch(/import\s*\{\s*resolveDbConfig\s*(,\s*[A-Za-z_][A-Za-z0-9_]*)*\s*\}\s*from\s*["']\.\/db["']/);
    expect(src).not.toMatch(/function\s+resolveDbConfig\s*\(/);
    // The old defect: a bare-token branch of its own.
    expect(src).not.toMatch(/const\s+tursoToken\s*=/);
  });

  it('ordering lock: the file: check precedes the bare-token branch in db.ts and bpo-finality', () => {
    const dbSrc = readSource('src/lib/db.ts');
    const dbFileIdx = dbSrc.indexOf("envUrl.startsWith('file:')");
    const dbTokenIdx = dbSrc.indexOf('const tursoToken');
    expect(dbFileIdx).toBeGreaterThan(-1);
    expect(dbTokenIdx).toBeGreaterThan(dbFileIdx);

    const bpoSrc = readSource('src/lib/sgtx/bpo-finality/index.ts');
    const bpoFileIdx = bpoSrc.indexOf('envUrl.startsWith("file:")');
    const bpoTokenIdx = bpoSrc.indexOf('const tursoToken');
    expect(bpoFileIdx).toBeGreaterThan(-1);
    expect(bpoTokenIdx).toBeGreaterThan(bpoFileIdx);
  });
});

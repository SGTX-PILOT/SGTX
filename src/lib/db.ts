import { PrismaClient } from '@prisma/client'
import { PrismaLibSql } from '@prisma/adapter-libsql'
import fs from 'fs'
import path from 'path'

// BUNDLER-PORTABLE createRequire (2026-12-13):
// A static `import { createRequire } from 'module'` breaks the webpack EDGE
// compile of any graph that reaches this file ("Can't resolve 'module'"),
// because 'module' is a Node-only builtin with no edge polyfill. Node 22.3+
// and Bun expose process.getBuiltinModule() — the sanctioned loader that
// bundlers don't need to resolve statically. On the Node.js runtime the
// behavior is IDENTICAL to the previous static import; on edge the helper is
// never invoked (this module is server-only).
function nodeCreateRequire(id: string): NodeRequire {
  const builtin = process.getBuiltinModule?.('module') as
    | { createRequire: (id: string) => NodeRequire }
    | undefined
  if (builtin?.createRequire) return builtin.createRequire(id)
  throw new Error(
    '[db] process.getBuiltinModule is unavailable — Node.js 22.3+ or Bun required',
  )
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
  prismaBuiltAt: number | undefined
}

// ═══════════════════════════════════════════════════════════════════════════════
// CERT-32 P0 FIX: Removed the hardcoded Turso JWT fallback.
//
// The previous version (TURSO_TOKEN_FALLBACK) embedded the live production
// Turso JWT in this source file, committed to git and pushed to the public
// `SGTX-PILOT/SGTX` repository. The audit (SGTX_SECURITY_AUDIT.md finding #1)
// classified this as P0 — anyone with repo read access could authenticate to
// the production database.
//
// New connection resolution policy (certified):
//
//   1. LOCAL DEV — when `DATABASE_URL` is a `file:` URL, use the local
//      SQLite file via the standard Prisma client. NO Turso connection is
//      opened in dev — this is critical for tenant isolation (local dev
//      must NEVER touch production data).
//
//   2. PRODUCTION — when `DATABASE_URL` is a `libsql://` URL (or the
//      `TURSO_LIBSQL_URL` / `TURSO_AUTH_TOKEN` env vars are set), use the
//      Turso adapter. The Turso auth token MUST be supplied via env var;
//      there is NO hardcoded fallback. A missing token is an explicit,
//      observable, classified error.
//
//   3. AMBIGUOUS — if neither a local file URL nor a Turso env var is
//      configured, throw a clear error. Never silently fall back.
//
// (See SGTX_SECURITY_AUDIT.md finding #1 for the full evidence.)

const TURSO_HOST = process.env.TURSO_HOST || 'sgtx-fortleem.aws-us-east-1.turso.io'

export interface DbConfig {
  mode: 'local-sqlite' | 'turso' | 'postgres'
  // For local-sqlite: the file URL.
  // For turso: the libsql URL + authToken.
  // For postgres: the postgresql:// connection string (Neon).
  url?: string
  authToken?: string
}

// (2026-12-06 (f)) Exported so src/lib/db-fresh.ts consumes THIS certified
// resolver instead of a duplicated copy — the duplicate had drifted (its
// bare-TURSO_AUTH_TOKEN branch ran before the file: check, flipping the dev
// "fresh" client to production Turso; incident 2026-12-06 15:28 UTC).
// Single source of truth; regression-locked in tests/security/cert-32-fixes.test.ts.
export function resolveDbConfig(): DbConfig {
  const envUrl = process.env.DATABASE_URL || ''
  const libsqlUrl = process.env.TURSO_LIBSQL_URL || ''

  // Priority 0: EXPLICIT POSTGRES TARGET — SGTX_DB_TARGET=postgres together
  // with NEON_DATABASE_URL is explicit production intent (Vercel) or an
  // explicit "operate on production from the sandbox" intent (seed runs).
  // It wins in every environment, BEFORE the dev file: isolation branch,
  // because it can only be set deliberately.
  //
  // NOTE: the runtime PrismaClient must have been GENERATED from
  // prisma/schema.postgres.prisma for this target (activeProvider=
  // "postgresql" — the WASM query-compiler dialect is chosen at generate
  // time, not from the adapter). The postinstall hook (scripts/prisma-
  // generate.mjs) picks the right config based on this same env var.
  if (process.env.SGTX_DB_TARGET === 'postgres') {
    const neonUrl = process.env.NEON_DATABASE_URL || ''
    if (neonUrl.startsWith('postgres')) {
      // Neon's copy-paste URL ends with `&channel_binding=require`, which
      // node-postgres tolerates but Prisma tooling rejects — strip it so the
      // operator-provided URL works verbatim (see prisma.config-postgres.ts).
      let cleanUrl = neonUrl
      try {
        const u = new URL(neonUrl)
        u.searchParams.delete('channel_binding')
        cleanUrl = u.toString()
      } catch {
        // not parseable — pass through and let pg report the error
      }
      return { mode: 'postgres', url: cleanUrl }
    }
    throw new Error(
      '[SGTX][DB] SGTX_DB_TARGET=postgres but NEON_DATABASE_URL is not set to a postgresql:// URL. ' +
      'Set NEON_DATABASE_URL in your environment (Vercel: encrypted env var).',
    )
  }

  // Priority 1: explicit libsql:// URL via TURSO_LIBSQL_URL (explicit intent —
  // wins in every environment, including dev when deliberately testing prod).
  if (libsqlUrl.startsWith('libsql://')) {
    try {
      const parsed = new URL(libsqlUrl)
      const authToken = parsed.searchParams.get('authToken') || process.env.TURSO_AUTH_TOKEN || ''
      if (!authToken) {
        throw new Error(
          '[SGTX][CERT-32] TURSO_LIBSQL_URL is set but no authToken is available. ' +
          'Set TURSO_AUTH_TOKEN in your environment.',
        )
      }
      return { mode: 'turso', url: `libsql://${parsed.host}`, authToken }
    } catch (e: any) {
      throw new Error(`[SGTX][CERT-32] Invalid TURSO_LIBSQL_URL: ${e.message}`)
    }
  }

  // Priority 2: DATABASE_URL is libsql:// → Turso (explicit intent).
  if (envUrl.startsWith('libsql://')) {
    try {
      const parsed = new URL(envUrl)
      const authToken = parsed.searchParams.get('authToken') || process.env.TURSO_AUTH_TOKEN || ''
      if (!authToken) {
        throw new Error(
          '[SGTX][CERT-32] DATABASE_URL is libsql:// but no authToken is available. ' +
          'Set TURSO_AUTH_TOKEN in your environment.',
        )
      }
      return { mode: 'turso', url: `libsql://${parsed.host}`, authToken }
    } catch (e: any) {
      throw new Error(`[SGTX][CERT-32] Invalid DATABASE_URL: ${e.message}`)
    }
  }

  // Priority 3 (ROOT-CAUSE FIX): LOCAL DEV ISOLATION — a `file:` DATABASE_URL
  // must win over a bare TURSO_AUTH_TOKEN whenever we are NOT in production.
  //
  // The previous order checked TURSO_AUTH_TOKEN (which Vercel prod sets directly)
  // BEFORE the file: URL, so merely having the Turso token present in the dev
  // environment silently redirected the dev server to the PRODUCTION Turso
  // database — violating the certified policy documented at the top of this
  // file ("NO Turso connection is opened in dev — critical for tenant
  // isolation; local dev must NEVER touch production data").
  //
  // BUILD-PHASE CARVE-OUT (PHASE 1 CI fix): `next build` collects page data by
  // importing every route module with NODE_ENV=production but without ever
  // running a query. The CERT-32 guard at the bottom of this function must
  // fire at PRODUCTION RUNTIME, not while merely importing modules during the
  // build — otherwise no CI or Vercel build can ever complete without live
  // database credentials, which builds must never require. NEXT_PHASE is set
  // by Next.js itself and only equals 'phase-production-build' inside
  // `next build`. The Prisma client constructed here performs no I/O at
  // construction time; a misconfigured real production deployment still hits
  // the explicit error below on its first request.
  const isNextBuildPhase = process.env.NEXT_PHASE === 'phase-production-build'
  if (process.env.NODE_ENV !== 'production' || isNextBuildPhase) {
    if (envUrl.startsWith('file:')) {
      return { mode: 'local-sqlite', url: envUrl }
    }
    // No DATABASE_URL at all — fall back to the conventional local dev SQLite
    // file. This is dev/build-time only; we explicitly warn.
    console.warn(
      '[SGTX][CERT-32] No DATABASE_URL configured; falling back to local SQLite at file:./db/custom.db. ' +
      'This is dev/build-time only. Set DATABASE_URL or TURSO_AUTH_TOKEN for production.',
    )
    return { mode: 'local-sqlite', url: 'file:./db/custom.db' }
  }

  // Priority 4: production with a Turso token (Vercel sets this directly).
  const tursoToken = process.env.TURSO_AUTH_TOKEN || ''
  if (tursoToken) {
    return { mode: 'turso', url: `libsql://${TURSO_HOST}`, authToken: tursoToken }
  }

  // Production with no DB config — explicit error.
  throw new Error(
    '[SGTX][CERT-32] No database configuration in production. Set SGTX_DB_TARGET=postgres + ' +
    'NEON_DATABASE_URL (production target), TURSO_AUTH_TOKEN (and optionally TURSO_HOST), or ' +
    'DATABASE_URL=libsql://...?authToken=... in your Vercel environment. ' +
    'See SGTX_SECURITY_AUDIT.md finding #1.',
  )
}

// DEV-ONLY: load the generated PrismaClient class DIRECTLY from disk
// (session-10: content-touch to force HMR re-evaluation after prisma generate) via
// Node's own module system, bypassing the bundler's cached copy.
//
// Turbopack does NOT watch node_modules, so after `prisma generate` adds new
// models, the statically-imported PrismaClient keeps serving the OLD model
// set until the dev server fully restarts (new models appear as `undefined`
// on `db`). A runtime `require` through `createRequire` always reads the
// CURRENT generated client from node_modules/.prisma/client.
// LAZY by design: nodeRequire is only ever needed on the DEV disk-load path
// and the PROD postgres path — never at module-eval time. Computing it lazily
// keeps module import safe on runtimes without process.getBuiltinModule
// (Node < 22.3) and keeps the edge compile free of 'module' resolution.
let nodeRequireCache: NodeRequire | null = null
/** Shared lazy Node require (bundler-portable, see nodeCreateRequire above).
 *  Exported so src/lib/db-fresh.ts can load the pg adapter for the postgres
 *  target through the SAME loader — one certified path. */
export function getNodeRequire(): NodeRequire {
  if (!nodeRequireCache) {
    nodeRequireCache = nodeCreateRequire(
      path.join(/*turbopackIgnore: true*/ process.cwd(), 'package.json'),
    )
  }
  return nodeRequireCache
}

function loadDiskPrismaClient(): any | null {
  if (process.env.NODE_ENV === 'production') return null // bundled copy is correct in prod
  try {
    // AUDIT-FIX (session-5, F-ROOT-1): the eviction loop below was REMOVED.
    //
    // It deleted `.prisma/client` + `@prisma/client` from Node's GLOBAL
    // require cache on EVERY evaluation of this module. 13 other modules
    // (db-fresh.ts, jurisdiction, certificate, sanctions, control-towers,
    // ...) import @prisma/client through the bundler's external require, and
    // their PrismaClient instances are built from those module objects.
    // Whenever this module evaluated BEFORE one of those (route compile
    // order), the eviction + re-require produced a SECOND copy of the wasm
    // query-compiler wrapper while already-loaded clients still ran the first
    // — the two copies' wasm memory bindings desynchronized, crashing every
    // subsequent Prisma findMany/findFirst in the process with
    // "memory access out of bounds" / "The encoded data was not valid for
    // encoding utf-8" (reproduced deterministically: dashboard-then-demo-login
    // 500s; demo-login-then-dashboard works).
    //
    // The disk-loaded class is now cached for the process lifetime. The
    // staleness guard below (schema mtime vs prismaBuiltAt) still rebuilds the
    // client INSTANCE after `prisma db push`, and a dev-server restart after
    // `prisma generate` picks up new models — matching the documented note.
    const mod = getNodeRequire()('@prisma/client') as any
    const Ctor = mod?.PrismaClient ?? mod?.default?.PrismaClient
    return typeof Ctor === 'function' ? Ctor : null
  } catch {
    return null // fall back to the bundler-imported class
  }
}

function createPrismaClient(): PrismaClient {
  const config = resolveDbConfig()

  // POSTGRES (Neon) — load the pg driver + PrismaPg adapter LAZILY through
  // createRequire so the SQLite/local targets never bundle them (the task
  // brief: "dynamic import to avoid bundling in other targets"). Both
  // packages are regular `dependencies`, and next.config.ts marks them as
  // server-external + file-tracing includes so the Vercel serverless bundle
  // ships them even though the bundler never sees a static import.
  if (config.mode === 'postgres') {
    const { PrismaPg } = getNodeRequire()('@prisma/adapter-pg') as typeof import('@prisma/adapter-pg')
    // @prisma/adapter-pg 7.9.1 API (positional): Pool instance | connection
    // string | pool-config object. We pass a POOL CONFIG so the adapter creates
    // and owns its own Pool — under Bun, a Pool created through createRequire
    // is a separate module instance from the adapter's `pg` import, so the
    // factory's `instanceof pg.Pool` check fails and the passed Pool would be
    // misread as config (→ silent localhost:5432 → ECONNREFUSED).
    const adapter = new PrismaPg({
      connectionString: config.url!,
      ssl: { rejectUnauthorized: false },
      max: 5,
    })
    // The generated client must be the postgres-dialect one (see the note in
    // resolveDbConfig Priority 0) — loadDiskPrismaClient() serves whatever
    // `prisma generate` produced last, which postinstall keeps in sync with
    // SGTX_DB_TARGET.
    const DiskClient = loadDiskPrismaClient()
    const Ctor: any = DiskClient ?? PrismaClient
    return new Ctor({ adapter, log: ['error', 'warn'] }) as PrismaClient
  }

  // Prisma 7 with `previewFeatures = ["driverAdapters"]` REQUIRES an adapter
  // for every PrismaClient instance — we cannot use the `datasources`
  // constructor option. We therefore always use the PrismaLibSql adapter.
  // For local SQLite (dev mode), the @libsql/client supports `file:` URLs
  // directly, so we pass the local file URL to the adapter. For Turso, we
  // pass the libsql:// URL + authToken.
  const adapterUrl = config.mode === 'local-sqlite' ? config.url! : config.url!
  const adapter = new PrismaLibSql(
    config.mode === 'turso'
      ? { url: adapterUrl, authToken: config.authToken! }
      : { url: adapterUrl },
  )
  // Prefer the disk-loaded generated class (fresh models after
  // `prisma generate`); fall back to the bundler-imported class.
  const DiskClient = loadDiskPrismaClient()
  const Ctor: any = DiskClient ?? PrismaClient
  return new Ctor({ adapter, log: ['error', 'warn'] }) as PrismaClient
}

// Create the PrismaClient eagerly. The instrumentation hook ensures
// env vars are set before this module loads.
//
// DEV HMR GUARD: after `prisma db push` / `prisma generate` adds new models,
// the globalThis singleton still holds an instance built from the OLD
// generated client — so new models (e.g. TenantWebhookRegistration,
// ProviderClarificationResponse) would be undefined on the cached instance.
// Two staleness signals are checked (Prisma 7 resolves the model set at
// INSTANCE construction, so BOTH are needed):
//   1. Class identity — instances built by the disk-loaded class (see
//      loadDiskPrismaClient) never pass instanceof against the
//      bundler-imported class, so every re-evaluation rebuilds them.
//   2. Schema mtime — the class is usually IDENTICAL across regenerations
//      while a cached instance still serves the OLD model set; we compare
//      the cached instance's build time against the generated schema's
//      mtime (node_modules/.prisma/client/schema.prisma).
// NOTE for future agents: after running `prisma db push` + `prisma generate`
// against a RUNNING dev server, touch/save this file (or any module that
// imports it) so this module re-evaluates and the guard fires.
// (task 3-b note: prisma generate for the DriverQualificationCheck +
// StuffingOperation models ran at 23:01 while the dev server had started at
// 22:37 — this re-save fires the staleness guard so the new models load.)
// (task 3-c note: re-save to fire the same guard after the ShipmentChangeControl
// model generation — the cached instance served a pre-3-c model set.)
// (v21.4 note: re-saved 2026-11-30 — prisma generate ran for the
// TechProviderPocRun model (TPIF evidence store) while the dev server was up;
// this re-save fires the staleness guard so the delegate loads.)
function generatedClientSchemaMtime(): number {
  try {
    return fs.statSync(
      path.join(/*turbopackIgnore: true*/ process.cwd(), 'node_modules', '.prisma', 'client', 'schema.prisma'),
    ).mtimeMs
  } catch {
    return 0 // custom output dir / not generated yet — skip the mtime signal
  }
}

function cacheClient(): PrismaClient {
  globalForPrisma.prisma = createPrismaClient()
  globalForPrisma.prismaBuiltAt = Date.now()
  return globalForPrisma.prisma
}

if (
  process.env.NODE_ENV !== 'production' &&
  globalForPrisma.prisma !== undefined &&
  (!(globalForPrisma.prisma instanceof PrismaClient) ||
    (globalForPrisma.prismaBuiltAt ?? 0) < generatedClientSchemaMtime())
) {
  const stale = globalForPrisma.prisma
  globalForPrisma.prisma = undefined
  // Best-effort: release the old adapter's resources in the background.
  stale?.$disconnect?.().catch(() => {})
}

export const db = globalForPrisma.prisma ?? cacheClient()
if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = db
}
// (task 3-a note: re-saved 2026-11-22 — prisma generate ran 23:01 while the
// dev server had started 22:37, so the cached runtime client predated the
// ModeFeasibilityAssessment model and its delegate was undefined. The
// staleness guard rebuilds the instance, but Node's require cache can still
// hold the pre-generate @prisma/client module until a full dev-server
// restart; the §9 mode-feasibility engine therefore carries a defensive
// local-SQLite (@libsql/client raw SQL) persistence fallback for exactly
// this documented condition.)



import path from 'node:path'
import { defineConfig } from 'prisma/config'
import { PrismaPg } from '@prisma/adapter-pg'

// ═══════════════════════════════════════════════════════════════════════════════
// Prisma config for the PRODUCTION PostgreSQL target (Neon).
//
// Usage (all commands need NEON_DATABASE_URL in the environment):
//   NEON_DATABASE_URL=postgresql://… bunx prisma generate --config prisma.config-postgres.ts
//   NEON_DATABASE_URL=postgresql://… bunx prisma db push  --config prisma.config-postgres.ts
//
// Why a separate config: Prisma 7's generated client embeds the datasource
// provider ("activeProvider") and loads the matching WASM query compiler
// dialect from it. The default prisma.config.ts generates the SQLite client
// (local dev); this config generates the PostgreSQL client required to talk
// to Neon through the @prisma/adapter-pg driver adapter. The runtime client
// in src/lib/db.ts selects the target via SGTX_DB_TARGET=postgres.
//
// The pg Pool is created lazily enough for `prisma generate` (no query is
// issued), and `prisma db push` connects through the adapter below.
// ═══════════════════════════════════════════════════════════════════════════════

const NEON_URL = process.env.NEON_DATABASE_URL

if (!NEON_URL) {
  throw new Error(
    '[SGTX][DB] NEON_DATABASE_URL environment variable is required for the postgres Prisma target. ' +
    'Set it in your environment (never commit it).',
  )
}

// Neon's copy-paste URL ends with `&channel_binding=require`, which Prisma's
// connector does not support (observed: P1001 "Can't reach database server"
// until the param is removed; node-postgres ignores it either way). Strip it
// so the operator-provided URL works verbatim.
function normalizeNeonUrl(raw: string): string {
  try {
    const u = new URL(raw)
    u.searchParams.delete('channel_binding')
    return u.toString()
  } catch {
    return raw
  }
}

const NEON_URL_CLEAN = normalizeNeonUrl(NEON_URL)

// @prisma/adapter-pg 7.9.1 API (positional): pass a POOL CONFIG so the
// adapter creates and owns its own Pool (a Pool instance passed across module
// registries can fail the adapter's `instanceof pg.Pool` check — see
// src/lib/db.ts). Pool construction inside the adapter is lazy (no I/O here).
const adapter = new PrismaPg({
  connectionString: NEON_URL_CLEAN,
  ssl: { rejectUnauthorized: false },
  max: 5,
})

export default defineConfig({
  schema: path.join('prisma', 'schema.postgres.prisma'),
  migrations: {
    path: path.join('prisma', 'migrations'),
  },
  // Prisma 7 understands postgresql:// URLs natively in this field; the
  // adapter below is what actually carries the connection for db push.
  datasource: {
    url: NEON_URL_CLEAN,
  },
  adapter,
})

// NOTE (Prisma 7 CLI quirk, observed 2026-12-13): `prisma db push --config
// prisma.config-postgres.ts` connects correctly (native connector via
// datasource.url — hence the channel_binding strip above), but its POST-PUSH
// client auto-regeneration ignores --config and regenerates the DEFAULT
// sqlite client. Always pass `--skip-generate` here and run
// `bunx prisma generate --config prisma.config-postgres.ts` explicitly
// afterwards (scripts/prisma-generate.mjs does this in postinstall).

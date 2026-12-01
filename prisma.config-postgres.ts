// SGTX — Postgres (Neon) prisma config for `prisma db push` against the
// mirror schema. Prisma 7 requires the connection URL here, NOT in the
// schema's datasource block.
//
// Usage:
//   set -a && . ./.env && set +a   # load NEON_DATABASE_URL
//   bun run db:push-postgres
//
// The generated client is written to ../generated/postgres-client (see
// schema-postgres.prisma generator.output) so it NEVER clobbers the SQLite
// client at node_modules/.prisma/client used by the dev runtime.
import path from 'node:path'
import { defineConfig } from 'prisma/config'

const NEON_URL =
  process.env.NEON_DATABASE_URL ||
  process.env.DATABASE_URL_POSTGRES ||
  ''

if (!NEON_URL) {
  throw new Error(
    '[SGTX][postgres-mirror] NEON_DATABASE_URL is not set. Source .env first: `set -a && . ./.env && set +a`.',
  )
}

export default defineConfig({
  schema: path.join('prisma', 'schema-postgres.prisma'),
  migrations: {
    path: path.join('prisma', 'migrations-postgres'),
  },
  datasource: {
    url: NEON_URL,
  },
})

#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX postinstall — dialect-aware `prisma generate`.
//
// Prisma 7 embeds the datasource provider in the generated client and loads
// the matching WASM query-compiler dialect from it. The production target is
// PostgreSQL (Neon), local dev is SQLite — so the SCHEMA used for generation
// must follow SGTX_DB_TARGET:
//
//   SGTX_DB_TARGET=postgres  → prisma/schema.postgres.prisma (via prisma.config-postgres.ts)
//   anything else (default)  → prisma/schema.prisma          (via prisma.config.ts)
//
// On Vercel, project env vars (including SGTX_DB_TARGET) are available during
// the install step, so the postinstall hook generates the correct client
// before `next build` bundles it.
// ═══════════════════════════════════════════════════════════════════════════════
import { spawnSync } from 'node:child_process'

const target = process.env.SGTX_DB_TARGET || ''
const isPostgres = target === 'postgres'

const args = isPostgres
  ? ['generate', '--config', 'prisma.config-postgres.ts']
  : ['generate']

console.log(`[sgtx postinstall] prisma generate (${isPostgres ? 'postgres/Neon' : 'sqlite/local'} target)`)

const bin = 'node_modules/.bin/prisma'
const result = spawnSync(bin, args, {
  stdio: 'inherit',
  env: process.env,
  shell: process.platform === 'win32',
})

if (result.error) {
  console.error('[sgtx postinstall] failed to spawn prisma CLI:', result.error.message)
  process.exit(1)
}
process.exit(result.status ?? 1)

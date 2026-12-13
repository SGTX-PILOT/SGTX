// TEMPORARY diagnostic endpoint — removed after production DB diagnosis.
import { createRequire } from 'module'
import path from 'path'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const out: Record<string, unknown> = {}
  out.cwd = process.cwd()
  out.nodeEnv = process.env.NODE_ENV
  out.dbTarget = process.env.SGTX_DB_TARGET || null
  out.hasNeonUrl = Boolean(process.env.NEON_DATABASE_URL)
  const req = createRequire(path.join(process.cwd(), 'package.json'))
  for (const m of ['pg', '@prisma/adapter-pg', '@prisma/client']) {
    try {
      const resolved = req.resolve(m)
      out[m] = resolved.slice(0, 120)
    } catch (e: any) {
      out[m] = 'RESOLVE_FAIL: ' + String(e.message).slice(0, 160)
    }
  }
  try {
    const { db } = await import('@/lib/db')
    const n = await db.tenant.count()
    out.dbQuery = 'OK tenants=' + n
  } catch (e: any) {
    out.dbQuery = 'FAIL: ' + String(e?.message || e).slice(0, 400)
  }
  return Response.json(out)
}

import { db } from '@/lib/db'
import { ok } from '@/lib/sgtx/api'

/** GET /api/sgtx/bootstrap — synthetic demo directory: tenants, users, provider capabilities. */
export async function GET() {
  const tenants = await db.tenant.findMany({
    include: { users: true },
    orderBy: { name: 'asc' },
  })
  const capabilities = await db.paymentProviderCapability.findMany()
  return ok({
    synthetic: true,
    disclaimer: 'Preparation and controlled proof of concept — not production-authorized. All records are synthetic.',
    tenants,
    capabilities,
  })
}

import { assertCaseAccess, fail, ok } from '@/lib/sgtx/api'
import { getCaseGraph } from '@/lib/sgtx/case-graph'
import { db } from '@/lib/db'

/** GET /api/sgtx/cases/[id]?tenantId=… — permission-filtered transaction explorer. */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const { searchParams } = new URL(req.url)
  const tenantId = searchParams.get('tenantId')
  const { error } = await assertCaseAccess(id, tenantId)
  if (error) return error

  const graph = await getCaseGraph(id, tenantId!)
  if (!graph) return fail('Trade case not found', 404)
  return ok(graph)
}

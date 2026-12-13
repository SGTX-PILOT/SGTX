// ═════════════════════════════════════════════════════════════════════════════
// Audit export (MVP-11). Reconstructs the full decision history for one case:
// actors, source versions, rule runs, findings, governor decisions,
// exceptions and evidence — everything needed to explain HOW and WHY the
// platform reached each state.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { assertCaseAccess, fail, ok, parseJsonSafe } from '@/lib/sgtx/api'
import { RULE_PACK, RULE_VERSION } from '@/lib/sgtx/rules'

export const dynamic = 'force-dynamic'

/** GET /api/sgtx/audit?caseId=…&tenantId=… — full audit export for one case (MVP-11). */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const caseId = searchParams.get('caseId')
  const tenantId = searchParams.get('tenantId')
  if (!caseId) return fail('caseId is required', 400)

  const { error, tradeCase } = await assertCaseAccess(caseId, tenantId)
  if (error) return error
  if (!tradeCase) return fail('Trade case not found', 404)

  const [events, evidence, runs, governorDecisions, exceptions] = await Promise.all([
    db.auditEvent.findMany({
      where: { caseId },
      orderBy: { createdAt: 'asc' },
      include: { actorTenant: true },
    }),
    db.evidenceRecord.findMany({ where: { caseId }, orderBy: { eventTime: 'asc' } }),
    db.reconciliationRun.findMany({
      where: { caseId },
      orderBy: { startedAt: 'desc' },
      include: { findings: true },
    }),
    db.caseGovernorDecision.findMany({ where: { caseId }, orderBy: { createdAt: 'asc' } }),
    db.exceptionCase.findMany({ where: { caseId }, orderBy: { createdAt: 'asc' } }),
  ])

  const auditExport = {
    generatedAt: new Date().toISOString(),
    caseRef: tradeCase.caseRef,
    ustn: tradeCase.ustn,
    rulePack: {
      pack: RULE_PACK,
      version: RULE_VERSION,
      runsTotal: runs.length,
      latestRunId: runs[0]?.id ?? null,
    },
    // Events with actor names resolved (join done in JS after the include).
    events: events.map(({ actorTenant, ...e }) => ({
      ...e,
      detail: parseJsonSafe(e.detail, null),
      actorTenantName: actorTenant?.name ?? null,
      actorTenantPortalType: actorTenant?.portalType ?? null,
    })),
    evidence: evidence.map((e) => ({ ...e, payload: parseJsonSafe(e.payload, null) })),
    // All runs' findings flattened, each carrying its run metadata.
    findings: runs.flatMap((r) =>
      r.findings.map((f) => ({
        ...f,
        run: {
          id: r.id,
          rulePack: r.rulePack,
          ruleVersion: r.ruleVersion,
          startedAt: r.startedAt,
          finishedAt: r.finishedAt,
        },
      })),
    ),
    governorDecisions,
    exceptions: exceptions.map((x) => ({ ...x, resolution: parseJsonSafe(x.resolution, null) })),
  }

  return ok({ export: auditExport })
}

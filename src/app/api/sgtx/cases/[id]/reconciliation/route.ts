import { db } from '@/lib/db'
import { assertCaseAccess, audit, fail, ok } from '@/lib/sgtx/api'
import { runRulePack, RULE_PACK, RULE_VERSION } from '@/lib/sgtx/rules'

/**
 * POST /api/sgtx/cases/[id]/reconciliation — run the deterministic rule pack
 * (§10). A fresh run records current findings; exceptions whose driving
 * findings no longer appear (correction arrived as a new source version)
 * auto-close as ACCEPTED_BY_AUTHORITY.
 */
export const dynamic = 'force-dynamic'

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params
  const body = await req.json().catch(() => ({}))
  const actorTenantId: string | undefined = body.actorTenantId
  const { error } = await assertCaseAccess(id, actorTenantId ?? null)
  if (error) return error

  const tradeCase = await db.tradeCase.findUnique({ where: { id } })
  if (!tradeCase) return fail('Trade case not found', 404)

  const [docs, reqs, engs] = await Promise.all([
    db.documentRecord.findMany({ where: { caseId: id } }),
    db.requirement.findMany({ where: { caseId: id } }),
    db.serviceEngagement.findMany({ where: { caseId: id } }),
  ])
  const docLikes = docs.map((d) => ({
    id: d.id, type: d.type, version: d.version, status: d.status,
    issuerTenantId: d.issuerTenantId, payload: JSON.parse(d.payload),
  }))

  const findings = runRulePack(
    {
      id: tradeCase.id, buyerTenantId: tradeCase.buyerTenantId, sellerTenantId: tradeCase.sellerTenantId,
      tolerancePct: tradeCase.tolerancePct, currency: tradeCase.currency,
      unitPrice: tradeCase.unitPrice, totalValue: tradeCase.totalValue, quantityValue: tradeCase.quantityValue,
    },
    docLikes, reqs, engs,
  )

  const run = await db.reconciliationRun.create({
    data: {
      caseId: id, rulePack: RULE_PACK, ruleVersion: RULE_VERSION,
      finishedAt: new Date(),
      findingsSummary: JSON.stringify({
        total: findings.length,
        byCode: findings.reduce<Record<string, number>>((a, f) => ({ ...a, [f.findingCode]: (a[f.findingCode] ?? 0) + 1 }), {}),
      }),
    },
  })
  for (const f of findings) {
    await db.reconciliationFinding.create({
      data: {
        runId: run.id, ruleId: f.ruleId, findingCode: f.findingCode, severity: f.severity,
        fieldPath: f.fieldPath, expectedValue: f.expectedValue, actualValue: f.actualValue,
        docAId: f.docAId ?? null, docBId: f.docBId ?? null, message: f.message,
        status: 'OPEN', ownerTenantId: f.ownerTenantId ?? null,
      },
    })
  }

  const openExceptions = await db.exceptionCase.findMany({
    where: { caseId: id, status: { in: ['OPEN', 'ACKNOWLEDGED', 'INVESTIGATING', 'RESOLUTION_PROPOSED'] } },
  })
  const stillOpen = new Set(findings.map((f) => f.findingCode))
  const categoryToCodes: Record<string, string[]> = {
    DOCUMENT_MISMATCH: ['PACKAGES_DO_NOT_RECONCILE', 'NET_WEIGHT_MISMATCH', 'QUANTITY_MISMATCH', 'PRICE_MISMATCH', 'INVOICE_CONTRACT_PARTY_MISMATCH'],
    QUALITY_OUT_OF_LIMIT: ['RESULT_EXCEEDS_LIMIT', 'TEST_PANEL_INCOMPLETE'],
    CONDITIONAL_ACTION: ['CONDITIONAL_ACTION_OPEN'],
  }
  let closed = 0
  for (const exc of openExceptions) {
    const codes = categoryToCodes[exc.category] ?? []
    if (codes.length && codes.every((code) => !stillOpen.has(code))) {
      await db.exceptionCase.update({
        where: { id: exc.id },
        data: {
          status: 'ACCEPTED_BY_AUTHORITY',
          resolution: JSON.stringify({
            outcome: 'RESOLVED_BY_SOURCE_CORRECTION',
            authority: 'reconciliation engine (deterministic re-run)',
            closedAt: new Date().toISOString(),
            note: 'Driving findings no longer present after source-owner correction (new document version).',
          }),
        },
      })
      closed++
    }
  }

  await audit({
    caseId: id, actorTenantId: actorTenantId ?? null, action: 'RECON_RUN_COMPLETED',
    targetType: 'ReconciliationRun', targetId: run.id,
    detail: { findings: findings.length, rulePack: RULE_PACK, ruleVersion: RULE_VERSION, exceptionsClosed: closed },
  })

  return ok({ runId: run.id, findings, exceptionsClosed: closed })
}

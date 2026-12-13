import { db } from '@/lib/db'
import { fail, ok } from '@/lib/sgtx/api'

/** GET /api/sgtx/overview?tenantId=… — role-scoped dashboard aggregates. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)
  const tenantId = searchParams.get('tenantId')
  if (!tenantId) return fail('tenantId is required', 400)
  const tenant = await db.tenant.findUnique({ where: { id: tenantId } })
  if (!tenant) return fail('Unknown tenant', 404)

  const partyCases = await db.tradeParty.findMany({
    where: { tenantId },
    select: { caseId: true },
  })
  const caseIds = [
    ...new Set([
      ...partyCases.map((p) => p.caseId),
      ...(await db.tradeCase.findMany({
        where: { OR: [{ buyerTenantId: tenantId }, { sellerTenantId: tenantId }] },
        select: { id: true },
      })).map((c) => c.id),
    ]),
  ]

  const cases = await db.tradeCase.findMany({
    where: { id: { in: caseIds } },
    include: {
      exceptions: true,
      obligations: { include: { financial: true } },
      shipments: true,
      documents: true,
    },
    orderBy: { updatedAt: 'desc' },
  })

  const openExceptions = await db.exceptionCase.count({
    where: { caseId: { in: caseIds }, status: { notIn: ['CLOSED', 'ACCEPTED_BY_AUTHORITY'] } },
  })

  const myObligations = await db.obligation.findMany({
    where: { caseId: { in: caseIds }, OR: [{ ownerTenantId: tenantId }, { beneficiaryTenantId: tenantId }] },
    include: { financial: true },
  })

  const engagementInbox = await db.serviceEngagement.findMany({
    where: { providerTenantId: tenantId, status: { in: ['INVITED', 'QUOTED', 'IN_PROGRESS'] } },
    include: { case: true, customer: true },
    orderBy: { dueDate: 'asc' },
  })

  const recentAudit = await db.auditEvent.findMany({
    where: { caseId: { in: caseIds } },
    orderBy: { createdAt: 'desc' },
    take: 12,
  })

  const pendingFindings = await db.reconciliationFinding.count({
    where: { run: { caseId: { in: caseIds } }, status: 'OPEN' },
  })

  return ok({
    tenant,
    cases: cases.map((c) => ({
      id: c.id, caseRef: c.caseRef, ustn: c.ustn, commodity: c.commodity, status: c.status,
      phase: c.phase, totalValue: c.totalValue, currency: c.currency, updatedAt: c.updatedAt,
      incoterm: c.incoterm, originCountry: c.originCountry, destinationCountry: c.destinationCountry,
      shipmentStatus: c.shipments[0]?.status ?? null,
      openExceptions: c.exceptions.filter((e) => !['CLOSED', 'ACCEPTED_BY_AUTHORITY'].includes(e.status)).length,
      documentCount: c.documents.length,
    })),
    stats: {
      totalCases: cases.length,
      activeCases: cases.filter((c) => c.status === 'ACTIVE').length,
      openExceptions,
      pendingFindings,
      obligationsDue: myObligations.filter((o) => o.status === 'DUE').length,
      obligationValue: myObligations.reduce((a, o) => a + (o.financial?.amount ?? 0), 0),
    },
    engagementInbox,
    recentAudit,
  })
}

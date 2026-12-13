// ═════════════════════════════════════════════════════════════════════════════
// Case graph — one permission-filtered transaction explorer (Part 34.3)
// Fetches the complete trade context for the USTN single-reference view.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'

export async function getCaseGraph(caseId: string, viewerTenantId: string) {
  const c = await db.tradeCase.findUnique({
    where: { id: caseId },
    include: {
      parties: { include: { tenant: true } },
      goodsLines: true,
      shipments: true,
      requirements: true,
      engagements: {
        include: { provider: true, customer: true },
      },
      documents: {
        include: { issuer: true },
        orderBy: [{ type: 'asc' }, { version: 'asc' }],
      },
      obligations: {
        include: {
          owner: true,
          beneficiary: true,
          financial: { include: { groupItems: { include: { group: true } } } },
        },
      },
      payableGroups: {
        include: {
          items: { include: { financialObligation: { include: { obligation: true } } } },
          handoffRefs: {
            include: {
              externalOrders: {
                include: { statusEvents: { orderBy: { sourceEventTime: 'asc' } } },
              },
            },
          },
        },
      },
      reconRuns: {
        include: { findings: true },
        orderBy: { startedAt: 'desc' },
      },
      exceptions: { orderBy: { createdAt: 'desc' } },
      governorDecisions: { orderBy: { createdAt: 'asc' } },
      auditEvents: { orderBy: { createdAt: 'desc' }, take: 50 },
    },
  })
  if (!c) return null

  const evidence = await db.evidenceRecord.findMany({
    where: { caseId },
    orderBy: { eventTime: 'asc' },
  })

  const viewer = await db.tenant.findUnique({ where: { id: viewerTenantId } })
  const isBankOrPsp = viewer?.portalType === 'BANK' || viewer?.portalType === 'PFI'
  const isGovOrAdm = viewer?.portalType === 'GOV' || viewer?.portalType === 'ADM'

  // Role-scoped masking (§3.2: a participant sees only what its role requires)
  const scoped = {
    ...c,
    obligations: c.obligations.map((o) => ({
      ...o,
      financial: o.financial
        ? {
            ...o.financial,
            payeeAccountMask:
              isBankOrPsp || isGovOrAdm || o.ownerTenantId === viewerTenantId
                ? o.financial.payeeAccountMask
                : null,
          }
        : null,
    })),
  }

  return { case: scoped, evidence, viewerRole: viewer?.portalType ?? 'UNKNOWN' }
}

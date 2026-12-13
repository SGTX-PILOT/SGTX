// ═══════════════════════════════════════════════════════════════════════════════
// Financial coordination engine (§13 · §14 · §15.1 · §23.2 steps 8–10).
// SGTX is NON-CUSTODIAL: it assembles payable groups, records payer-controlled
// provider handoffs and maps source-originated statuses — it NEVER creates
// payment orders, sessions or redirects. The provider simulators own their own
// ExternalPaymentOrderReference records (Part 34.5, MVP-05).
//   · Idempotent by unique key (MVP-08) — replay never duplicates.
//   · Exact-match only — unmatched account-report lines are quarantined for
//     review, never fuzzy-guessed (MVP-07).
//   · Fail closed — an ineligible route/state is an error, never a silent
//     switch (§13.9, MVP-15).
// ═══════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { SOURCE_STATUS_MAP } from './states'

export type PaymentRouteType = 'BANK_LED' | 'LICENSED_PSP_LED' | 'MANUAL_EXTERNAL'

export interface PaymentRouteDecision {
  financialObligationId: string
  routeType: PaymentRouteType
}

export interface AccountReportLine {
  instructionRef: string
  amount: number
  currency: string
  status: string
}

// §25.11 6.7 — statuses that close a provider order (and its obligation) for good.
const FINAL_SGTX_STATUSES = ['SETTLED_REPORTED', 'REJECTED', 'RETURNED'] as const

/** Short synthetic reference suffix (display-grade randomness, never security). */
function refSuffix(len: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'
  let out = ''
  for (let i = 0; i < len; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)]
  return out
}

async function auditEvent(input: {
  caseId?: string | null
  actorTenantId?: string | null
  action: string
  targetType: string
  targetId?: string | null
  detail?: unknown
}) {
  await db.auditEvent.create({
    data: {
      caseId: input.caseId ?? null,
      actorTenantId: input.actorTenantId ?? null,
      action: input.action,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      detail: input.detail ? JSON.stringify(input.detail) : null,
    },
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// §13 — Payable group assembly (payer-only, non-submittable bundle)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Assemble (or idempotently replay) the payer's payable group for a case.
 * The group is a NON-SUBMITTABLE bundle of business payable data + evidence
 * references — never a payment batch.
 *   · Payer consistency (§13.3): every financial obligation must be paid by
 *     the acting tenant.
 *   · Idempotency (MVP-08): the group is keyed by
 *     `TPG|caseId|payerTenantId|sortedFoIds|v1` — replay returns the existing
 *     group and never duplicates.
 * Writes its own PAYABLE_GROUP_ASSEMBLED audit event.
 */
export async function assemblePayableGroup(
  caseId: string,
  routes: PaymentRouteDecision[],
  actorTenantId: string,
): Promise<{ groupId: string; created: boolean }> {
  if (!routes.length) throw new Error('A payable group needs at least one routed obligation (§13)')

  const obligations = await db.financialObligation.findMany({
    where: { id: { in: routes.map((r) => r.financialObligationId) } },
    include: { obligation: true },
  })
  if (obligations.length !== routes.length) {
    throw new Error('Unknown financial obligation in payable-group routes (§13)')
  }
  const onCase = obligations.filter((o) => o.caseId === caseId)
  if (onCase.length !== obligations.length) {
    throw new Error('Financial obligation(s) do not belong to this trade case (§13)')
  }
  // §13.3 — payer consistency: every obligation must be payable by the actor.
  const foreign = onCase.filter((o) => o.payerTenantId !== actorTenantId)
  if (foreign.length) {
    throw new Error(
      `Payer consistency violated (§13.3): obligation(s) ${foreign
        .map((o) => o.id.slice(0, 8))
        .join(', ')} are payable by another tenant`,
    )
  }

  // MVP-08 — deterministic idempotency key; replay returns the existing group.
  const idempotencyKey = `TPG|${caseId}|${actorTenantId}|${onCase
    .map((o) => o.id)
    .sort()
    .join(',')}|v1`
  const existing = await db.tradePayableGroup.findUnique({ where: { idempotencyKey } })
  if (existing) return { groupId: existing.id, created: false }

  // Totals per currency — business data only, never a payment batch.
  const totals: Record<string, number> = {}
  for (const o of onCase) {
    totals[o.currency] = (totals[o.currency] ?? 0) + o.amount
  }

  const group = await db.tradePayableGroup.create({
    data: {
      caseId,
      payerTenantId: actorTenantId,
      status: 'DRAFT',
      totalsByCurrency: JSON.stringify(totals),
      idempotencyKey,
      routeSnapshot: JSON.stringify(routes),
      items: {
        create: routes.map((r) => ({
          financialObligationId: r.financialObligationId,
          routeType: r.routeType,
          routeBasis: 'payer selection recorded at assembly (§13.9)',
        })),
      },
    },
  })

  // §14.5 — assembled obligations are ready for provider handoff.
  await db.financialObligation.updateMany({
    where: { id: { in: onCase.map((o) => o.id) } },
    data: { status: 'READY_FOR_HANDOFF' },
  })

  await auditEvent({
    caseId,
    actorTenantId,
    action: 'PAYABLE_GROUP_ASSEMBLED',
    targetType: 'TradePayableGroup',
    targetId: group.id,
    detail: {
      groupId: group.id,
      itemCount: routes.length,
      totals,
      routes: routes.map((r) => ({ fo: r.financialObligationId.slice(0, 8), routeType: r.routeType })),
      nonSubmittable: true,
    },
  })

  return { groupId: group.id, created: true }
}

// ─────────────────────────────────────────────────────────────────────────────
// §15.1 — Payer-controlled provider handoff (record, never redirect)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Record the payer's acknowledgement that it will open the provider's channel
 * itself. SGTX creates NO session, redirect or deep-link — only an auditable
 * handoff reference. Idempotent for the same group/provider/route triple
 * while the handoff is still open (MVP-08).
 */
export async function openProviderHandoff(
  groupId: string,
  providerTenantId: string,
  routeType: 'BANK_LED' | 'LICENSED_PSP_LED',
  actorTenantId: string,
): Promise<string> {
  const group = await db.tradePayableGroup.findUnique({ where: { id: groupId } })
  if (!group) throw new Error('Payable group not found (§15.1)')
  if (group.status !== 'READY_FOR_PROVIDER_HANDOFF' && group.status !== 'HANDOFF_OPENED') {
    throw new Error(
      `Payable group status ${group.status} is not handoff-ready — assemble it first (§13, §15.1)`,
    )
  }

  // MVP-08 — an already-open handoff for the same provider and route replays.
  const existing = await db.providerHandoffReference.findFirst({
    where: { groupId, providerTenantId, routeType, status: 'HANDOFF_OPENED' },
  })
  if (existing) return existing.id

  const isBank = routeType === 'BANK_LED'
  const handoff = await db.providerHandoffReference.create({
    data: {
      groupId,
      providerTenantId,
      routeType,
      providerRef: `${isBank ? 'BNK' : 'PSP'}-HO-${refSuffix(8)}`,
      mockSessionRef: `SESS-${isBank ? 'BANK' : 'PSP'}-${refSuffix(4)}`,
      status: 'HANDOFF_OPENED',
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  })

  await db.tradePayableGroup.update({
    where: { id: groupId },
    data: { status: 'HANDOFF_OPENED' },
  })

  // Only the obligations routed via this route type move to HANDOFF_OPENED.
  const items = await db.payableGroupItem.findMany({ where: { groupId, routeType } })
  await db.financialObligation.updateMany({
    where: { id: { in: items.map((i) => i.financialObligationId) } },
    data: { status: 'HANDOFF_OPENED' },
  })

  await auditEvent({
    caseId: group.caseId,
    actorTenantId,
    action: 'HANDOFF_OPENED',
    targetType: 'ProviderHandoffReference',
    targetId: handoff.id,
    detail: {
      handoffId: handoff.id,
      groupId,
      providerTenantId,
      routeType,
      payerControlled: true,
      note: 'SGTX records the handoff only — no session, redirect or deep-link (§15.1).',
    },
  })

  return handoff.id
}

// ─────────────────────────────────────────────────────────────────────────────
// §23.2 step 8 — Provider simulator batch processing (provider-owned orders)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * The mock external institution processes its OWN handoff: it creates its own
 * batch reference, instruction refs, EndToEndIds/UETRs and initial status
 * events. SGTX core never constructs order references (Part 34.5, MVP-05).
 * Idempotent (MVP-08): replaying returns the previously created orders.
 */
export async function simulatorProcessHandoff(
  handoffId: string,
): Promise<{ batchRef: string; orders: { instructionRef: string; initialStatus: string }[] }> {
  const handoff = await db.providerHandoffReference.findUnique({
    where: { id: handoffId },
    include: { group: { include: { items: { include: { financialObligation: true } } } } },
  })
  if (!handoff) throw new Error('Handoff not found (§23.2 step 8)')

  // MVP-08 — replay returns the provider's previously created orders.
  const prior = await db.externalPaymentOrderReference.findMany({
    where: { handoffId },
    orderBy: { createdAt: 'asc' },
  })
  if (prior.length) {
    return {
      batchRef: prior[0].providerBatchRef ?? '',
      orders: prior.map((o) => ({
        instructionRef: o.providerInstructionRef ?? '',
        initialStatus: o.nativeStatus,
      })),
    }
  }

  const isBank = handoff.routeType === 'BANK_LED'
  const batchRef = `${isBank ? 'BAT' : 'PSP-BAT'}-${refSuffix(8)}`
  const routed = handoff.group.items.filter((i) => i.routeType === handoff.routeType)
  if (!routed.length) {
    throw new Error(`No obligations in the payable group are routed via ${handoff.routeType} (§13.9)`)
  }

  const created: { instructionRef: string; initialStatus: string }[] = []
  let seq = 440 + Math.floor(Math.random() * 100)
  for (const item of routed) {
    const ins = `INS-${refSuffix(10)}`
    const e2e = `E2E-2026-${isBank ? 'BNK' : 'PSP'}-${String(seq++).padStart(6, '0')}`
    // MVP-05 — the provider simulator owns order creation. linkedObligationId
    // references the OBLIGATION id (§13), resolvable to the financial obligation.
    const order = await db.externalPaymentOrderReference.create({
      data: {
        caseId: handoff.group.caseId,
        handoffId,
        providerTenantId: handoff.providerTenantId,
        providerBatchRef: batchRef,
        providerInstructionRef: ins,
        endToEndId: e2e,
        uetr: `UETR-${ins}-${isBank ? 'BNK' : 'PSP'}`,
        nativeStatus: 'received',
        nativeStatusLabel: SOURCE_STATUS_MAP.received.label,
        linkedObligationId: item.financialObligation.obligationId,
      },
    })
    await db.externalPaymentStatusEvent.create({
      data: {
        orderRefId: order.id,
        sourceProviderTenantId: handoff.providerTenantId,
        nativeStatus: 'received',
        sourceEventId: `EVT-${ins}-1`,
        sourceEventTime: new Date(),
        evidenceDigest: `sha-synth-${ins}`,
        matchStatus: 'MATCHED',
        matchedObligationId: item.financialObligation.obligationId,
        payload: JSON.stringify({
          simulator: handoff.routeType,
          instructionRef: ins,
          endToEndId: e2e,
          status: 'received',
          note: 'Mock provider-originated status (initial).',
        }),
      },
    })
    created.push({ instructionRef: ins, initialStatus: 'received' })
  }

  // §14.5 — instructions acknowledged by the provider move the obligations on.
  await db.financialObligation.updateMany({
    where: { id: { in: routed.map((i) => i.financialObligationId) } },
    data: { status: 'PROVIDER_REFERENCE_LINKED' },
  })
  await db.providerHandoffReference.update({
    where: { id: handoffId },
    data: { status: 'PROVIDER_REFERENCE_LINKED' },
  })
  await db.tradePayableGroup.update({
    where: { id: handoff.groupId },
    data: { status: 'PROVIDER_REFERENCE_LINKED' },
  })

  await auditEvent({
    caseId: handoff.group.caseId,
    actorTenantId: handoff.providerTenantId,
    action: 'PROVIDER_BATCH_CREATED',
    targetType: 'ProviderHandoffReference',
    targetId: handoffId,
    detail: {
      handoffId,
      batchRef,
      routeType: handoff.routeType,
      orderCount: created.length,
      providerOwned: true,
      note: 'Simulator-created batch/instruction/UETR references — SGTX core never constructs order references (Part 34.5, MVP-05).',
    },
  })

  return { batchRef, orders: created }
}

// ─────────────────────────────────────────────────────────────────────────────
// §14.5 — Source-originated status mapping (record verbatim, never infer)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Map a source-native provider status onto the financial obligation via the
 * canonical §14.5 mapping. SGTX never infers a STRONGER state than the source
 * reported. FINALITY GUARD (MVP-06/07, §25.11 6.7): once a final status is
 * recorded, no further status mutation is possible on that obligation.
 */
export async function applySourceStatus(
  financialObligationId: string,
  nativeStatus: string,
  actorTenantId: string,
): Promise<void> {
  const mapping = SOURCE_STATUS_MAP[nativeStatus]
  if (!mapping) {
    throw new Error(`Unknown native status "${nativeStatus}" — valid keys: ${Object.keys(SOURCE_STATUS_MAP).join(', ')} (§14.5)`)
  }

  const fo = await db.financialObligation.findUnique({ where: { id: financialObligationId } })
  if (!fo) throw new Error('Financial obligation not found (§14.5)')

  // FINALITY GUARD (MVP-06/07, §25.11 6.7): once a final status is recorded,
  // no further status MUTATION is possible — re-recording the identical final
  // status is not a mutation (idempotent), but any different status throws.
  if (
    (FINAL_SGTX_STATUSES as readonly string[]).includes(fo.status) &&
    mapping.sgtx !== fo.status
  ) {
    throw new Error(
      `Final status ${fo.status} already recorded — no status mutation after finality (§25.11 6.7)`,
    )
  }

  await db.financialObligation.update({
    where: { id: financialObligationId },
    data: { status: mapping.sgtx },
  })

  await auditEvent({
    caseId: fo.caseId,
    actorTenantId,
    action: 'SOURCE_STATUS_APPLIED',
    targetType: 'FinancialObligation',
    targetId: financialObligationId,
    detail: {
      financialObligationId,
      nativeStatus,
      mappedSgtxStatus: mapping.sgtx,
      final: mapping.final,
      verbatim: true,
    },
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// §23.2 step 10 — Bank account-report ingestion (exact match only)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Ingest fictional account-statement lines and match them against provider
 * instruction references by EXACT match only. Matched lines are recorded as
 * source status events (and mapped onto the obligation via §14.5); unmatched
 * lines become BANK_STATUS_UNMATCHED reconciliation findings attached to the
 * latest run — quarantined for review, never guessed (MVP-07).
 */
export async function ingestAccountReport(
  caseId: string,
  actorTenantId: string,
  lines: AccountReportLine[],
): Promise<{ matched: string[]; unmatched: string[] }> {
  const matched: string[] = []
  const unmatched: string[] = []

  for (const line of lines) {
    // EXACT provider-instruction-reference match — no fuzzy matching (MVP-07).
    const order = await db.externalPaymentOrderReference.findFirst({
      where: { caseId, providerInstructionRef: line.instructionRef },
    })
    if (!order) {
      unmatched.push(line.instructionRef)
      const latestRun = await db.reconciliationRun.findFirst({
        where: { caseId },
        orderBy: { startedAt: 'desc' },
      })
      if (latestRun) {
        await db.reconciliationFinding.create({
          data: {
            runId: latestRun.id,
            ruleId: 'bank-account-report-match',
            findingCode: 'BANK_STATUS_UNMATCHED',
            severity: 'HIGH',
            fieldPath: 'instructionRef',
            expectedValue: 'exact provider instruction reference',
            actualValue: line.instructionRef,
            message: `Account-report line ${line.instructionRef} matched no provider instruction by exact reference — quarantined for review (REVIEW_REQUIRED, MVP-07).`,
            status: 'OPEN',
          },
        })
      }
      continue
    }

    const mapping = SOURCE_STATUS_MAP[line.status]
    const event = await db.externalPaymentStatusEvent.create({
      data: {
        orderRefId: order.id,
        sourceProviderTenantId: actorTenantId,
        nativeStatus: line.status,
        sourceEventId: `EVT-ACCRPT-${refSuffix(6)}`,
        sourceEventTime: new Date(),
        evidenceDigest: `sha-synth-${line.instructionRef}`,
        matchStatus: 'MATCHED',
        matchedObligationId: order.linkedObligationId,
        payload: JSON.stringify({
          accountReport: true,
          instructionRef: line.instructionRef,
          amount: line.amount,
          currency: line.currency,
          status: line.status,
        }),
      },
    })
    await db.externalPaymentOrderReference.update({
      where: { id: order.id },
      data: {
        nativeStatus: line.status,
        nativeStatusLabel: mapping?.label ?? line.status,
      },
    })

    // linkedObligationId may store either the obligation id or the financial
    // obligation id — resolve exactly one financial obligation either way.
    // A post-finality mapping error never fails the whole report: the event
    // is already recorded verbatim, so the line stays matched and the error
    // is surfaced in the event payload (quarantine-for-review, MVP-07).
    if (order.linkedObligationId) {
      const fo = await db.financialObligation.findFirst({
        where: { OR: [{ obligationId: order.linkedObligationId }, { id: order.linkedObligationId }] },
      })
      if (fo) {
        try {
          await applySourceStatus(fo.id, line.status, actorTenantId)
        } catch (e) {
          await db.externalPaymentStatusEvent.update({
            where: { id: event.id },
            data: {
              matchStatus: 'REVIEW_REQUIRED',
              payload: JSON.stringify({
                accountReport: true,
                instructionRef: line.instructionRef,
                amount: line.amount,
                currency: line.currency,
                status: line.status,
                mappingError: e instanceof Error ? e.message : String(e),
              }),
            },
          })
        }
      }
    }
    matched.push(line.instructionRef)
  }

  await auditEvent({
    caseId,
    actorTenantId,
    action: 'ACCOUNT_REPORT_INGESTED',
    targetType: 'TradeCase',
    targetId: caseId,
    detail: {
      matched,
      unmatched,
      exactMatchOnly: true,
      note: unmatched.length
        ? 'Unmatched line(s) quarantined for review — REVIEW_REQUIRED, no fuzzy matching (MVP-07).'
        : 'All lines matched by exact provider instruction reference.',
    },
  })

  return { matched, unmatched }
}

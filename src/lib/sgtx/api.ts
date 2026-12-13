// ═════════════════════════════════════════════════════════════════════════════
// SGTX API helpers — role scoping, audit, case graph (Blueprint §15, §17.1)
// Demo-auth model: the client declares its tenant (synthetic demo login);
// the server enforces participation-based visibility before returning data.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '@/lib/db'
import { NextResponse } from 'next/server'

export function ok(data: unknown, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init)
}

export function fail(message: string, status = 400, code?: string) {
  return NextResponse.json({ ok: false, error: message, code }, { status })
}

export async function audit(input: {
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

export async function getTenant(tenantId: string | null | undefined) {
  if (!tenantId) return null
  return db.tenant.findUnique({ where: { id: tenantId } })
}

/** The tenant must be a participant (or the platform operator) of the case. */
export async function assertCaseAccess(caseId: string, tenantId: string | null | undefined) {
  const tradeCase = await db.tradeCase.findUnique({ where: { id: caseId } })
  if (!tradeCase) return { error: fail('Trade case not found', 404) as NextResponse, tradeCase: null }
  if (!tenantId) return { error: fail('tenantId query parameter is required', 401) as NextResponse, tradeCase: null }
  if (tradeCase.buyerTenantId === tenantId || tradeCase.sellerTenantId === tenantId) {
    return { error: null, tradeCase }
  }
  const party = await db.tradeParty.findFirst({ where: { caseId, tenantId } })
  const actor = await getTenant(tenantId)
  if (party || actor?.portalType === 'ADM' || actor?.portalType === 'GOV') {
    return { error: null, tradeCase }
  }
  return { error: fail('You are not a participant of this trade case (MVP-09 isolation)', 403) as NextResponse, tradeCase: null }
}

export function parseJsonSafe<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

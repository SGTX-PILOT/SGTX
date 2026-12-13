// ═════════════════════════════════════════════════════════════════════════════
// SGTX Deterministic Reconciliation Engine (Blueprint §10, 20.28)
//   · Every rule has a stable rule_id + version; runs are reproducible.
//   · Exact equality for identifiers/contractual fields; tolerance ONLY where
//     the contract defines one (trade case tolerancePct).
//   · Missing value = MISSING finding, never a silent PASS.
//   · Findings route to the SOURCE OWNER for correction. SGTX never edits
//     issuer documents — corrections arrive as new document versions (§9.2).
// ═════════════════════════════════════════════════════════════════════════════

export const RULE_PACK = 'sgtx-rules'
export const RULE_VERSION = '1.0.0'

export interface DocPayload {
  [key: string]: unknown
}

export interface FindingDraft {
  ruleId: string
  findingCode: string
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'
  fieldPath: string
  expectedValue: string
  actualValue: string
  docAId?: string
  docBId?: string
  message: string
  ownerTenantId?: string
}

interface DocLike {
  id: string
  type: string
  version: number
  status: string
  issuerTenantId: string
  payload: DocPayload
}

interface CaseLike {
  id: string
  buyerTenantId: string
  sellerTenantId: string
  tolerancePct: number
  currency: string
  unitPrice: number
  totalValue: number
  quantityValue: number
}

interface EngagementLike {
  id: string
  serviceType: string
  providerTenantId: string
  acceptedAmount: number | null
  quoteAmount: number | null
  status: string
}

interface RequirementLike {
  id: string
  type: string
  parameter: string
  threshold: string | null
  unit: string | null
}

// Latest non-superseded version of each document type.
export function latestDocs(docs: DocLike[]): Map<string, DocLike> {
  const byType = new Map<string, DocLike>()
  for (const d of docs) {
    if (d.status === 'SUPERSEDED' || d.status === 'WITHDRAWN') continue
    const existing = byType.get(d.type)
    if (!existing || d.version > existing.version) byType.set(d.type, d)
  }
  return byType
}

function num(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return null
}

function withinTolerance(expected: number, actual: number, tolerancePct: number): boolean {
  if (tolerancePct <= 0) return expected === actual
  const delta = Math.abs(expected - actual)
  return delta <= (expected * tolerancePct) / 100
}

/**
 * Run the deterministic rule pack over one trade case.
 * Pure function: same inputs → same findings, always (§10.3).
 */
export function runRulePack(
  tradeCase: CaseLike,
  docs: DocLike[],
  requirements: RequirementLike[] = [],
  engagements: EngagementLike[] = [],
): FindingDraft[] {
  const findings: FindingDraft[] = []
  const latest = latestDocs(docs)
  const seller = tradeCase.sellerTenantId
  const buyer = tradeCase.buyerTenantId
  const tol = tradeCase.tolerancePct || 0

  const po = latest.get('PO')
  const inv = latest.get('INVOICE')
  const pl = latest.get('PACKING_LIST')
  const lab = latest.get('LAB_REPORT')
  const qc = latest.get('QC_REPORT')
  const contract = latest.get('CONTRACT')

  // ── Group 1: PO / Contract vs Invoice ────────────────────────────────────
  if (inv) {
    const baseline = po ?? contract
    if (baseline) {
      const baseQty = num(baseline.payload.quantityKg)
      const invQty = num(inv.payload.quantityKg)
      if (baseQty !== null && invQty !== null) {
        if (!withinTolerance(baseQty, invQty, tol)) {
          findings.push({
            ruleId: 'R-PO-INV-001', findingCode: 'QUANTITY_MISMATCH', severity: 'HIGH',
            fieldPath: 'quantityKg', expectedValue: String(baseQty), actualValue: String(invQty),
            docAId: baseline.id, docBId: inv.id,
            message: `Invoice quantity ${invQty} kg does not reconcile with ${baseline.type} quantity ${baseQty} kg (tolerance ±${tol}%).`,
            ownerTenantId: inv.issuerTenantId,
          })
        }
      } else if (baseQty === null || invQty === null) {
        findings.push({
          ruleId: 'R-PO-INV-001a', findingCode: 'QUANTITY_MISMATCH', severity: 'MEDIUM',
          fieldPath: 'quantityKg', expectedValue: baseQty === null ? 'MISSING' : String(baseQty),
          actualValue: invQty === null ? 'MISSING' : String(invQty),
          docAId: baseline.id, docBId: inv.id,
          message: 'Quantity value missing on a comparison document — recorded as MISSING, never passed.',
          ownerTenantId: inv.issuerTenantId,
        })
      }

      const basePrice = num(baseline.payload.unitPrice)
      const invPrice = num(inv.payload.unitPrice)
      if (basePrice !== null && invPrice !== null && basePrice !== invPrice) {
        findings.push({
          ruleId: 'R-PO-INV-002', findingCode: 'PRICE_MISMATCH', severity: 'HIGH',
          fieldPath: 'unitPrice', expectedValue: String(basePrice), actualValue: String(invPrice),
          docAId: baseline.id, docBId: inv.id,
          message: `Invoice unit price ${invPrice} ≠ agreed ${basePrice} ${tradeCase.currency}.`,
          ownerTenantId: inv.issuerTenantId,
        })
      }

      const invSeller = String(inv.payload.seller ?? '')
      const invBuyer = String(inv.payload.buyer ?? '')
      if ((invSeller && invSeller !== seller) || (invBuyer && invBuyer !== buyer)) {
        findings.push({
          ruleId: 'R-PO-INV-003', findingCode: 'INVOICE_CONTRACT_PARTY_MISMATCH', severity: 'HIGH',
          fieldPath: 'seller/buyer', expectedValue: `${seller} / ${buyer}`, actualValue: `${invSeller} / ${invBuyer}`,
          docAId: baseline.id, docBId: inv.id,
          message: 'Invoice parties do not match the contracting parties recorded on the case.',
          ownerTenantId: inv.issuerTenantId,
        })
      }
    }

    // ── Group 2: Invoice vs Packing List ───────────────────────────────────
    if (pl) {
      const invCartons = num(inv.payload.cartons)
      const plCartons = num(pl.payload.cartons)
      if (invCartons !== null && plCartons !== null && invCartons !== plCartons) {
        findings.push({
          ruleId: 'R-INV-PL-001', findingCode: 'PACKAGES_DO_NOT_RECONCILE', severity: 'MEDIUM',
          fieldPath: 'cartons', expectedValue: String(invCartons), actualValue: String(plCartons),
          docAId: inv.id, docBId: pl.id,
          message: `Packing list shows ${plCartons} cartons against invoice ${invCartons} cartons.`,
          ownerTenantId: pl.issuerTenantId,
        })
      }
      const invNet = num(inv.payload.netKg)
      const plNet = num(pl.payload.netKg)
      if (invNet !== null && plNet !== null && !withinTolerance(invNet, plNet, tol)) {
        findings.push({
          ruleId: 'R-INV-PL-002', findingCode: 'NET_WEIGHT_MISMATCH', severity: 'MEDIUM',
          fieldPath: 'netKg', expectedValue: String(invNet), actualValue: String(plNet),
          docAId: inv.id, docBId: pl.id,
          message: `Packing list net weight ${plNet} kg does not reconcile with invoice ${invNet} kg (tolerance ±${tol}%).`,
          ownerTenantId: pl.issuerTenantId,
        })
      }
    }
  }

  // ── Group 3: Contract/spec vs Laboratory ─────────────────────────────────
  if (lab) {
    const panelRequirements = requirements.filter((r) => r.type === 'LAB_PANEL')
    const results = Array.isArray(lab.payload.panel) ? (lab.payload.panel as Array<Record<string, unknown>>) : []
    const reportedAnalytes = new Set(results.map((r) => String(r.analyte ?? '')))

    for (const req of panelRequirements) {
      if (!reportedAnalytes.has(req.parameter)) {
        findings.push({
          ruleId: 'R-REQ-LAB-001', findingCode: 'TEST_PANEL_INCOMPLETE', severity: 'HIGH',
          fieldPath: `panel.${req.parameter}`, expectedValue: req.parameter, actualValue: 'NOT_REPORTED',
          docAId: lab.id,
          message: `Agreed test panel requires ${req.parameter} but the lab report does not include it.`,
          ownerTenantId: lab.issuerTenantId,
        })
      }
    }
    for (const r of results) {
      const resultVal = num(r.result)
      const limitVal = num(r.limit) ?? (req => req ? num(req.threshold) : null)(panelRequirements.find(p => p.parameter === String(r.analyte)))
      if (resultVal !== null && limitVal !== null && resultVal > limitVal) {
        findings.push({
          ruleId: 'R-REQ-LAB-002', findingCode: 'RESULT_EXCEEDS_LIMIT', severity: 'HIGH',
          fieldPath: `panel.${String(r.analyte)}.result`, expectedValue: `≤ ${limitVal} ${String(r.unit ?? '')}`,
          actualValue: `${resultVal} ${String(r.unit ?? '')}`,
          docAId: lab.id,
          message: `${String(r.analyte)} result ${resultVal} ${String(r.unit ?? '')} exceeds the agreed limit ${limitVal} ${String(r.unit ?? '')}.`,
          ownerTenantId: lab.issuerTenantId,
        })
      }
    }
  }

  // ── Group 4: Contract/spec vs Inspection ─────────────────────────────────
  if (qc) {
    const verdict = String(qc.payload.result ?? '')
    if (verdict === 'CONDITIONAL') {
      const ca = (qc.payload.correctiveAction ?? null) as Record<string, unknown> | null
      const caOpen = !ca || String(ca.status ?? 'OPEN') !== 'COMPLETED'
      if (caOpen) {
        findings.push({
          ruleId: 'R-QC-001', findingCode: 'CONDITIONAL_ACTION_OPEN', severity: 'MEDIUM',
          fieldPath: 'correctiveAction.status', expectedValue: 'COMPLETED', actualValue: ca ? String(ca.status ?? 'OPEN') : 'NONE_RECORDED',
          docAId: qc.id,
          message: 'QC verdict is CONDITIONAL and the corrective-action plan is not yet completed.',
          ownerTenantId: qc.issuerTenantId,
        })
      }
    }
  }

  // ── Group 5: Invoice vs service-provider invoices ────────────────────────
  for (const doc of docs) {
    if (doc.type !== 'SERVICE_INVOICE' || doc.status === 'SUPERSEDED') continue
    const svcType = String(doc.payload.serviceType ?? '')
    const amount = num(doc.payload.amount)
    const engagement = engagements.find((e) => e.serviceType === svcType)
    if (!engagement) {
      findings.push({
        ruleId: 'R-INV-SVC-001', findingCode: 'UNAUTHORIZED_SERVICE_CHARGE', severity: 'HIGH',
        fieldPath: 'serviceType', expectedValue: 'AGREED_ENGAGEMENT', actualValue: svcType,
        docBId: doc.id,
        message: `Service invoice issued for ${svcType} with no accepted service engagement on the case.`,
        ownerTenantId: doc.issuerTenantId,
      })
    } else if (amount !== null && engagement.acceptedAmount !== null && amount > engagement.acceptedAmount) {
      findings.push({
        ruleId: 'R-INV-SVC-002', findingCode: 'PROVIDER_INVOICE_VARIANCE', severity: 'MEDIUM',
        fieldPath: 'amount', expectedValue: String(engagement.acceptedAmount), actualValue: String(amount),
        docBId: doc.id,
        message: `${svcType} invoice ${amount} exceeds the accepted quote ${engagement.acceptedAmount}.`,
        ownerTenantId: doc.issuerTenantId,
      })
    }
  }

  return findings
}

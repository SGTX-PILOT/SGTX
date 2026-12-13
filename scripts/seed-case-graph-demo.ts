// ═════════════════════════════════════════════════════════════════════════════
// SGTX L1 Synthetic MVP — Seed
// Implements the canonical demonstration fixture (Blueprint §23.1–23.2,
// §25.4 running example, Annex F):
//   · Egypt → Germany frozen strawberries, HS 0811.10
//   · 20,000 kg / 800 cartons / invoice USD 45,000
//   · Deliberate packing-list v1 mismatch (798 cartons / 19,950 kg)
//   · Lab v1: one analyte out of agreed limit (Thiabendazole)
//   · QC v1: CONDITIONAL verdict with open corrective action
//   · 4 financial obligations → non-submittable TradePayableGroup
//   · Dual-route simulators: mixed outcomes, one account-report match,
//     unmatched decoy line → REVIEW_REQUIRED
// Everything is SYNTHETIC (MVP-01). No real parties, credentials or networks.
// ═════════════════════════════════════════════════════════════════════════════

import { db } from '../src/lib/db'
import { runRulePack, RULE_PACK, RULE_VERSION } from '../src/lib/sgtx/rules'

function daysAgo(n: number, h = 10, m = 0): Date {
  const d = new Date()
  d.setUTCDate(d.getUTCDate() - n)
  d.setUTCHours(h, m, 0, 0)
  return d
}

function at(dateStr: string, h = 10, m = 0): Date {
  return new Date(`${dateStr}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`)
}

async function wipe() {
  // Children first (FK order). CASE-GRAPH TABLES ONLY — never Tenant, never
  // the Loom GovernorDecision chain (see header).
  await db.externalPaymentStatusEvent.deleteMany()
  await db.externalPaymentOrderReference.deleteMany()
  await db.providerHandoffReference.deleteMany()
  await db.payableGroupItem.deleteMany()
  await db.tradePayableGroup.deleteMany()
  await db.financialObligation.deleteMany()
  await db.obligation.deleteMany()
  await db.reconciliationFinding.deleteMany()
  await db.reconciliationRun.deleteMany()
  await db.exceptionCase.deleteMany()
  await db.evidenceRecord.deleteMany()
  await db.documentRecord.deleteMany()
  await db.serviceEngagement.deleteMany()
  await db.requirement.deleteMany()
  await db.goodsLine.deleteMany()
  await db.shipmentContext.deleteMany()
  await db.tradeParty.deleteMany()
  await db.auditEvent.deleteMany()
  await db.tradeCase.deleteMany()
  await db.paymentProviderCapability.deleteMany()
  await db.user.deleteMany()
  await db.vesselPosition.deleteMany()
  // GovernorDecision maps to its OWN physical table (CaseGovernorDecision,
  // @@map in schema.prisma) — the protected Loom GovernorDecision chain is
  // a different physical table and is never touched.
  await db.$executeRawUnsafe('DELETE FROM "CaseGovernorDecision"')
}

/**
 * Hybrid-safe tenant upsert. Merges the production Tenant shape
 * (legalName/type/country are required columns of the production snapshot)
 * with the case-graph shape (name/portalType/roleLabel). Existing tenants
 * (55 production demo tenants) keep their bank/KYB columns untouched.
 */
const TYPE_BY_PORTAL: Record<string, string> = {
  BUYER: 'IMPORTER', SELLER: 'EXPORTER', LAB: 'LAB', QC: 'QC', LSP: 'LSP',
  SHIP: 'CARRIER', CBR: 'CUSTOMS_BROKER', BANK: 'BANK', PFI: 'PRIVATE_FINANCIER',
  PSP: 'PSP', GOV: 'REGULATOR', ADM: 'PLATFORM_ADMIN', MP: 'MARKETPLACE_PARTNER',
}

async function upsertTenant(data: {
  gtid: string; name: string; legalName: string; country: string;
  city?: string; portalType: string; roleLabel: string;
  description?: string; trustScore?: number; logoSeed?: string;
}) {
  // Raw SQL: the hybrid Tenant table carries BOTH shapes (production NOT
  // NULL columns like `type` are unknown to the case-graph Prisma model, so
  // a Prisma upsert cannot satisfy them). ON CONFLICT keeps existing rows
  // (55 production demo tenants) untouched except the case-graph labels.
  await db.$executeRawUnsafe(
    `INSERT INTO "Tenant"
      ("id","gtid","legalName","name","type","country","city","portalType","roleLabel",
       "description","trustScore","isSynthetic","logoSeed","traderMode","lifecycleState")
     VALUES (
      lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)),2) || '-' || substr('89ab',abs(random()) % 4 + 1, 1) || substr(hex(randomblob(2)),2) || '-' || hex(randomblob(6))),
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, 'NONE', 'VERIFIED')
     ON CONFLICT("gtid") DO UPDATE SET
      "name" = excluded."name",
      "portalType" = excluded."portalType",
      "roleLabel" = excluded."roleLabel",
      "city" = excluded."city",
      "description" = excluded."description",
      "logoSeed" = excluded."logoSeed"`,
    data.gtid, data.legalName, data.name,
    TYPE_BY_PORTAL[data.portalType] ?? 'TRD', data.country,
    data.city ?? null, data.portalType, data.roleLabel,
    data.description ?? null, data.trustScore ?? 75, data.logoSeed ?? null,
  )
  return db.tenant.findUniqueOrThrow({ where: { gtid: data.gtid } })
}

async function main() {
  console.log('── SGTX seed: wiping database …')
  await wipe()

  // ─────────────────────────────────────────────────────────────────────────
  // Tenants & demo users (13 synthetic participants)
  // ─────────────────────────────────────────────────────────────────────────
  console.log('── seeding tenants & users …')
  const t = {
    buyer: await upsertTenant({ gtid: 'SGTX-DE-TRD-004567-7B3A', name: 'Rhein Fresh GmbH', legalName: 'Rhein Fresh Import-Export GmbH',
      country: 'DE', city: 'Hamburg', portalType: 'BUYER', roleLabel: 'Importer / Buyer',
      description: 'Synthetic German fresh & frozen produce importer. Demo party — not a real company.',
      trustScore: 88, logoSeed: 'rhein' }),
    seller: await upsertTenant({ gtid: 'SGTX-EG-TRD-002139-7F3A', name: 'Delta Frozen Foods', legalName: 'Delta Frozen Foods S.A.E.',
      country: 'EG', city: 'Damietta', portalType: 'SELLER', roleLabel: 'Exporter / Seller',
      description: 'Synthetic Egyptian frozen-fruit exporter. Demo party — not a real company.',
      trustScore: 85, logoSeed: 'delta' }),
    seller2: await upsertTenant({ gtid: 'SGTX-EG-TRD-002144-8A4B', name: 'Nile Valley Citrus', legalName: 'Nile Valley Citrus Exports S.A.E.',
      country: 'EG', city: 'Alexandria', portalType: 'SELLER', roleLabel: 'Exporter / Seller',
      description: 'Synthetic Egyptian fruit exporter (second corridor demo). Demo party.',
      trustScore: 81, logoSeed: 'nilevalley' }),
    lab: await upsertTenant({ gtid: 'SGTX-EG-LAB-000312-4C8E', name: 'SGS Egypt Laboratories', legalName: 'SGS Egypt for Testing & Labs (Synthetic)',
      country: 'EG', city: 'Alexandria', portalType: 'LAB', roleLabel: 'Testing Laboratory',
      description: 'Synthetic laboratory role. SGTX does not test, certify or warrant quality (§2.4).',
      trustScore: 92, logoSeed: 'sgslab' }),
    qc: await upsertTenant({ gtid: 'SGTX-EG-QCS-000441-9D2F', name: 'SGS Quality Services', legalName: 'SGS QC & Inspection (Synthetic)',
      country: 'EG', city: 'Damietta', portalType: 'QC', roleLabel: 'QC / Inspection Provider',
      description: 'Synthetic inspection provider. Verdicts are source-owned.',
      trustScore: 90, logoSeed: 'sgsqc' }),
    lsp: await upsertTenant({ gtid: 'SGTX-EG-LSP-000723-1A5C', name: 'Fast Trucking Co', legalName: 'Fast Trucking & Freight Co (Synthetic)',
      country: 'EG', city: 'Cairo', portalType: 'LSP', roleLabel: 'Forwarder / LSP',
      description: 'Synthetic logistics provider coordinating inland + ocean booking.',
      trustScore: 83, logoSeed: 'fasttruck' }),
    ship: await upsertTenant({ gtid: 'SGTX-EG-SHP-000118-6E0B', name: 'MSC Egypt (Carrier)', legalName: 'Mediterranean Shipping Egypt (Synthetic)',
      country: 'EG', city: 'Alexandria', portalType: 'SHIP', roleLabel: 'Ocean Carrier',
      description: 'Synthetic carrier. eBL issuance/transfer remains with authorized issuers (§2.4).',
      trustScore: 94, logoSeed: 'msc' }),
    cbr: await upsertTenant({ gtid: 'SGTX-EG-CBR-000205-3F71', name: 'Nile Customs Services', legalName: 'Nile Customs Brokerage (Synthetic)',
      country: 'EG', city: 'Damietta', portalType: 'CBR', roleLabel: 'Customs Broker / Declarant',
      description: 'Synthetic authorized declarant. SGTX performs no customs filing (§2.4).',
      trustScore: 80, logoSeed: 'nilecustoms' }),
    bank: await upsertTenant({ gtid: 'SGTX-EG-BNK-000089-2B94', name: 'Alexandria Trade Bank', legalName: 'Alexandria Trade Bank S.A.E. (Synthetic)',
      country: 'EG', city: 'Alexandria', portalType: 'BANK', roleLabel: 'Bank (Payer-side Simulator)',
      description: 'Synthetic bank simulator: owns mock order creation, payer authentication and source statuses.',
      trustScore: 80, logoSeed: 'atb' }),
    psp: await upsertTenant({ gtid: 'SGTX-EG-PSP-000154-8C36', name: 'CairoPay Financial Services', legalName: 'CairoPay FS — Licensed PSP (Synthetic)',
      country: 'EG', city: 'Cairo', portalType: 'PFI', roleLabel: 'Licensed PSP (Simulator)',
      description: 'Synthetic licensed-PSP simulator: PIS consent + own initiation journeys.',
      trustScore: 80, logoSeed: 'cairopay' }),
    gov: await upsertTenant({ gtid: 'SGTX-EG-GOV-000011-5D08', name: 'Egyptian Trade Authority', legalName: 'Trade Regulatory Authority (Synthetic)',
      country: 'EG', city: 'Cairo', portalType: 'GOV', roleLabel: 'Regulatory Oversight',
      description: 'Synthetic regulatory observer. Read-only evidence channel.',
      trustScore: 80, logoSeed: 'eta' }),
    adm: await upsertTenant({ gtid: 'SGTX-JO-OPS-000001-A0F2', name: 'JOZOUR Platform Ops', legalName: 'JOZOUR, LLC — SGTX Operations',
      country: 'JO', city: 'Amman', portalType: 'ADM', roleLabel: 'Platform Operator',
      description: 'Platform operator workspace (scoped permissions only).',
      trustScore: 80, logoSeed: 'jozour' }),
    mp: await upsertTenant({ gtid: 'SGTX-JO-MPR-000002-B1E3', name: 'Souk Partners Registry', legalName: 'SGTX Saved-Contacts Registry (Synthetic)',
      country: 'JO', city: 'Amman', portalType: 'MP', roleLabel: 'Provider Registry',
      description: 'Saved-contacts registry only. No open marketplace, ranking or RFQ broadcast (§2.4).',
      trustScore: 80, logoSeed: 'souk' }),
  }

  const users = [
    { tenant: t.buyer, name: 'Lena Hartmann', email: 'lena@rheinfresh.demo', jobTitle: 'Procurement Director' },
    { tenant: t.seller, name: 'Omar El-Dib', email: 'omar@deltafrozen.demo', jobTitle: 'Export Manager' },
    { tenant: t.seller2, name: 'Hana Mansour', email: 'hana@nilevalley.demo', jobTitle: 'Export Manager' },
    { tenant: t.lab, name: 'Dr. Amira Fahmy', email: 'amira@sgslab.demo', jobTitle: 'Lab Operations Lead' },
    { tenant: t.qc, name: 'Karim Sabry', email: 'karim@sgsqc.demo', jobTitle: 'Chief Inspector' },
    { tenant: t.lsp, name: 'Tarek Hosny', email: 'tarek@fasttruck.demo', jobTitle: 'Freight Coordinator' },
    { tenant: t.ship, name: 'Nadia Farouk', email: 'nadia@mscegypt.demo', jobTitle: 'Voyage Operations' },
    { tenant: t.cbr, name: 'Mostafa Gamal', email: 'mostafa@nilecustoms.demo', jobTitle: 'Licensed Declarant' },
    { tenant: t.bank, name: 'Youssef Raphael', email: 'youssef@alexbank.demo', jobTitle: 'Trade Finance Officer' },
    { tenant: t.psp, name: 'Salma Adel', email: 'salma@cairopay.demo', jobTitle: 'PIS Operations' },
    { tenant: t.gov, name: 'Eng. Rania Kamel', email: 'rania@eta.demo', jobTitle: 'Trade Facilitation Officer' },
    { tenant: t.adm, name: 'Zaid Jozour', email: 'zaid@jozour.demo', jobTitle: 'Platform Administrator' },
    { tenant: t.mp, name: 'Registry Console', email: 'registry@sgtx.demo', jobTitle: 'Registry Custodian' },
  ]
  for (const u of users) {
    await db.user.upsert({ where: { email: u.email }, create: { tenantId: u.tenant.id, name: u.name, email: u.email, jobTitle: u.jobTitle }, update: { name: u.name, jobTitle: u.jobTitle } })
  }

  // Provider capability registry (§5.2 PaymentProviderCapability)
  await db.paymentProviderCapability.create({ data: {
    tenantId: t.bank.id, legalEntity: 'Alexandria Trade Bank S.A.E. (Synthetic)', regulator: 'Central Bank of Egypt (synthetic record)',
    licenceRef: 'CBE-SIM-BANK-0089', jurisdiction: 'EG', serviceScope: 'TRANSFER', corridor: 'EG→DE',
    currencies: 'USD|EUR|EGP', limits: JSON.stringify({ perPayment: 250000, daily: 1000000 }), status: 'ACTIVE',
  } })
  await db.paymentProviderCapability.create({ data: {
    tenantId: t.psp.id, legalEntity: 'CairoPay FS (Synthetic)', regulator: 'FRA Egypt (synthetic record)',
    licenceRef: 'FRA-SIM-PSP-0154-PIS', jurisdiction: 'EG|DE', serviceScope: 'PIS', corridor: 'EG→DE',
    currencies: 'USD|EUR', limits: JSON.stringify({ perPayment: 5000, daily: 20000 }), status: 'ACTIVE',
  } })

  // ─────────────────────────────────────────────────────────────────────────
  // TRADE CASE 1 — golden path (§23.2): TRD-2026-0001 / USTN SGTX-EG-26-F3A-1
  // ─────────────────────────────────────────────────────────────────────────
  console.log('── seeding trade case 1 (golden path) …')
  const case1 = await db.tradeCase.create({ data: {
    requestUuid: 'b2c3d4e5-f6a7-48b9-9c0d-1e2f3a4b5c6d',
    ustn: 'SGTX-EG-26-F3A-1',
    caseRef: 'TRD-2026-0001',
    buyerTenantId: t.buyer.id, sellerTenantId: t.seller.id,
    status: 'ACTIVE', phase: 6,
    commodity: 'Frozen strawberries, whole, IQF grade A', hsCode: '0811.10',
    incoterm: 'CIF Hamburg', originCountry: 'EG', destinationCountry: 'DE',
    portLoad: 'EGDAM — Damietta', portDischarge: 'DEHAM — Hamburg',
    quantityValue: 20000, quantityUnit: 'kg', tolerancePct: 5,
    unitPrice: 2.25, currency: 'USD', totalValue: 45000,
    paymentTerms: 'Documents against payment, 30-day credit',
    deliveryWindow: '2026-06-25 → 2026-07-10', priority: 75, criticality: 'PRIORITY',
    temperatureC: -18, jurisdictionPack: 'EG-DE-PERISHABLE-v1', policyVersion: 'rules-v1.0.0',
    canClose: false, lockedAt: at('2026-06-12', 9),
    createdAt: at('2026-06-04', 14), updatedAt: at('2026-08-07', 16),
  } })

  const partyRoles: Array<[typeof t[keyof typeof t], string, string]> = [
    [t.buyer, 'BUYER', 'ACCEPTED'], [t.seller, 'SELLER', 'ACCEPTED'],
    [t.lab, 'LAB', 'ACCEPTED'], [t.qc, 'QC', 'ACCEPTED'], [t.lsp, 'LSP', 'ACCEPTED'],
    [t.ship, 'CARRIER', 'ACCEPTED'], [t.cbr, 'BROKER', 'ACCEPTED'],
    [t.bank, 'BANK', 'ACCEPTED'], [t.psp, 'PSP', 'ACCEPTED'], [t.gov, 'GOV', 'ACCEPTED'],
  ]
  for (const [tenant, role, status] of partyRoles) {
    await db.tradeParty.create({ data: {
      caseId: case1.id, tenantId: tenant.id, participantRole: role, status,
      invitedAt: at('2026-06-04', 15), acceptedAt: at('2026-06-05', 9),
    } })
  }

  await db.goodsLine.create({ data: {
    caseId: case1.id, sku: 'DFF-FRZ-STRW-10KG', description: 'Frozen strawberries IQF grade A, 10 kg export cartons',
    grade: 'A', lotBatch: 'LOT-2026-0611-A', quantity: 20000, unit: 'kg',
    netKg: 20000, grossKg: 21450, cartons: 800, pallets: 44,
  } })

  // Requirements — agreed lab panel, QC scope, packaging, payment condition
  const reqs = [
    { type: 'LAB_PANEL', parameter: 'Cypermethrin', threshold: '0.05', unit: 'mg/kg' },
    { type: 'LAB_PANEL', parameter: 'Chlorpyrifos', threshold: '0.01', unit: 'mg/kg' },
    { type: 'LAB_PANEL', parameter: 'Thiabendazole', threshold: '0.01', unit: 'mg/kg' },
    { type: 'QC_SCOPE', parameter: 'AQL General Level II, 5 random pallets', threshold: 'AQL-II', unit: null },
    { type: 'PACKAGING', parameter: 'Export cartons 10 kg, 44 pallets, reefer −18 °C', threshold: '−18 °C', unit: '°C' },
    { type: 'PAYMENT_CONDITION', parameter: 'Documents against payment + 30-day credit after delivery', threshold: null, unit: null },
  ]
  for (const r of reqs) {
    await db.requirement.create({ data: {
      caseId: case1.id, type: r.type, parameter: r.parameter, threshold: r.threshold, unit: r.unit,
      sourceClause: 'Contract DFF-RF-2026-041 §4.2', ownerTenantId: t.buyer.id,
    } })
  }

  // Shipment — delivered (milestone history preserved)
  const shipment1 = await db.shipmentContext.create({ data: {
    caseId: case1.id, mode: 'OCEAN', shipmentUstn: 'SGTX-EG-26-F3A-1-S1',
    vesselName: 'MSC FIONA', imo: 'IMO9390217', mmsi: '636019825', voyage: 'MSF123E',
    bookingRef: 'BK-DAM-2026-1188', blRef: 'MSCU-DAM-6620417', containerCount: 2,
    containerType: '2 × 40ft reefer (set −18 °C)', reeferSetPointC: -18,
    portLoad: 'EGDAM — Damietta', portDischarge: 'DEHAM — Hamburg',
    etd: at('2026-06-20', 8), eta: at('2026-07-06', 14),
    status: 'DELIVERED', statusDetail: 'Delivered — 39,880 kg received (−0.3%, within ±5% tolerance)',
    events: JSON.stringify([
      { status: 'BOOKED', at: at('2026-06-15', 11), by: t.lsp.id, note: 'Booking confirmed — MSC FIONA, voyage MSF123E' },
      { status: 'LOADED', at: at('2026-06-19', 16), by: t.ship.id, note: '2 × 40ft reefer loaded, set-point −18 °C verified at stuffing' },
      { status: 'CUSTOMS_SUBMITTED', at: at('2026-06-19', 18), by: t.cbr.id, note: 'Export declaration SAD20260619-000147, ACID ACI20260615-0001' },
      { status: 'DEPARTED', at: at('2026-06-20', 8), by: t.ship.id, note: 'Vessel departed Damietta' },
      { status: 'IN_TRANSIT', at: at('2026-06-21', 20), by: 'AIS-CORROBORATION', note: 'AIS position >12 h after departure — provisional IN_TRANSIT_OBSERVED (I-15)' },
      { status: 'ARRIVED', at: at('2026-07-06', 14), by: t.ship.id, note: 'Vessel arrived Hamburg' },
      { status: 'CUSTOMS_IMPORT', at: at('2026-07-07', 10), by: t.cbr.id, note: 'Import declaration DE-IMP-2026-77841, CHED-PP ref DE-CHED-2026-0442' },
      { status: 'DELIVERED', at: at('2026-07-08', 9), by: t.buyer.id, note: '39,880 kg received at Rhein Fresh DC — POD signed' },
    ]),
  } })

  // Service engagements
  const eng = {
    lab: await db.serviceEngagement.create({ data: {
      caseId: case1.id, providerTenantId: t.lab.id, customerTenantId: t.buyer.id, serviceType: 'LAB',
      scope: 'Pesticide residue panel: Cypermethrin, Chlorpyrifos, Thiabendazole (MRL check, EU destination)',
      status: 'COMPLETED', quoteAmount: 350, quoteCurrency: 'USD', acceptedAmount: 350,
      dueDate: at('2026-06-18', 12), resultRef: 'LAB-RPT-2026-0871',
      resultPayload: JSON.stringify({ verdict: 'FAIL_ONE_ANALYTE', correctedOnRetest: 'pending v2' }),
    } }),
    qc: await db.serviceEngagement.create({ data: {
      caseId: case1.id, providerTenantId: t.qc.id, customerTenantId: t.buyer.id, serviceType: 'QC',
      scope: 'AQL General Level II sampling, 5 random pallets, cold-chain & packaging condition at stuffing',
      status: 'IN_PROGRESS', quoteAmount: 500, quoteCurrency: 'USD', acceptedAmount: 500,
      dueDate: at('2026-06-19', 18), resultRef: 'QC-RPT-2026-0319',
      resultPayload: JSON.stringify({ verdict: 'CONDITIONAL', correctiveActionOpen: true }),
    } }),
    freight: await db.serviceEngagement.create({ data: {
      caseId: case1.id, providerTenantId: t.lsp.id, customerTenantId: t.buyer.id, serviceType: 'FREIGHT',
      scope: 'Inland trucking Damietta + ocean booking 2 × 40ft reefer to Hamburg',
      status: 'COMPLETED', quoteAmount: 2400, quoteCurrency: 'USD', acceptedAmount: 2400,
      dueDate: at('2026-06-20', 8), resultRef: 'FRT-INV-2026-0556',
    } }),
  }

  // ── Documents ────────────────────────────────────────────────────────────
  console.log('── seeding documents …')
  const docCommon = { caseId: case1.id, isSynthetic: true }
  const contract = await db.documentRecord.create({ data: { ...docCommon,
    type: 'CONTRACT', issuerTenantId: t.seller.id, version: 1, status: 'SOURCE_CONFIRMED',
    nativeRef: 'DFF-RF-2026-041', issueDate: at('2026-06-11', 12), title: 'Sales Contract DFF-RF-2026-041 (synthetic)',
    payload: JSON.stringify({
      seller: t.seller.id, buyer: t.buyer.id, commodity: 'Frozen strawberries IQF grade A', hsCode: '0811.10',
      quantityKg: 20000, unitPrice: 2.25, currency: 'USD', totalValue: 45000, incoterm: 'CIF Hamburg',
      paymentTerms: 'Documents against payment, 30-day credit', tolerancePct: 5,
    }),
  } })
  const po = await db.documentRecord.create({ data: { ...docCommon,
    type: 'PO', issuerTenantId: t.buyer.id, version: 1, status: 'SOURCE_CONFIRMED',
    nativeRef: 'PO-RF-2026-0733', issueDate: at('2026-06-05', 10), title: 'Purchase Order PO-RF-2026-0733 (synthetic)',
    payload: JSON.stringify({
      seller: t.seller.id, buyer: t.buyer.id, quantityKg: 20000, cartons: 800, unitPrice: 2.25,
      currency: 'USD', totalValue: 45000, incoterm: 'CIF Hamburg', lotBatch: 'LOT-2026-0611-A',
    }),
  } })
  const invoice = await db.documentRecord.create({ data: { ...docCommon,
    type: 'INVOICE', issuerTenantId: t.seller.id, version: 1, status: 'SOURCE_CONFIRMED',
    nativeRef: 'INV-2026-00417', issueDate: at('2026-06-16', 9), title: 'Commercial Invoice INV-2026-00417 (synthetic)',
    payload: JSON.stringify({
      seller: t.seller.id, buyer: t.buyer.id, invoiceNo: 'INV-2026-00417', quantityKg: 20000,
      cartons: 800, netKg: 20000, grossKg: 21450, unitPrice: 2.25, currency: 'USD', totalValue: 45000,
      incoterm: 'CIF Hamburg', poRef: 'PO-RF-2026-0733',
    }),
  } })
  // Packing list v1 — the deliberate mismatch (798 cartons / 19,950 kg)
  const pl1 = await db.documentRecord.create({ data: { ...docCommon,
    type: 'PACKING_LIST', issuerTenantId: t.seller.id, version: 1, status: 'ISSUED',
    nativeRef: 'PL-2026-00388', issueDate: at('2026-06-16', 10), title: 'Packing List PL-2026-00388 v1 (synthetic)',
    payload: JSON.stringify({
      seller: t.seller.id, buyer: t.buyer.id, plNo: 'PL-2026-00388', cartons: 798, netKg: 19950,
      grossKg: 21360, pallets: 44, containerNo: 'MSCU-471128-0 / MSCU-471129-0',
      note: 'v1 as issued — mismatch against invoice detected by rule R-INV-PL-001/002',
    }),
  } })
  await db.documentRecord.create({ data: { ...docCommon,
    type: 'LAB_REPORT', issuerTenantId: t.lab.id, version: 1, status: 'ISSUED',
    nativeRef: 'LAB-RPT-2026-0871', issueDate: at('2026-06-18', 15), title: 'Pesticide Residue Report LAB-RPT-2026-0871 v1 (synthetic)',
    payload: JSON.stringify({
      lab: t.lab.id, sampleRef: 'SMP-2026-1187', sampledAt: at('2026-06-17', 8), verdict: 'FAIL_ONE_ANALYTE',
      panel: [
        { analyte: 'Cypermethrin', result: 0.018, unit: 'mg/kg', limit: 0.05, pass: true },
        { analyte: 'Chlorpyrifos', result: 0.006, unit: 'mg/kg', limit: 0.01, pass: true },
        { analyte: 'Thiabendazole', result: 0.014, unit: 'mg/kg', limit: 0.01, pass: false },
      ],
    }),
  } })
  await db.documentRecord.create({ data: { ...docCommon,
    type: 'QC_REPORT', issuerTenantId: t.qc.id, version: 1, status: 'ISSUED',
    nativeRef: 'QC-RPT-2026-0319', issueDate: at('2026-06-19', 17), title: 'Inspection Report QC-RPT-2026-0319 v1 (synthetic)',
    payload: JSON.stringify({
      qcProvider: t.qc.id, scope: 'AQL General Level II, 5 random pallets', result: 'CONDITIONAL',
      defects: [{ type: 'CONDENSATION', count: 3, cartonRefs: ['C-0212', 'C-0213', 'C-0214'] }],
      correctiveAction: {
        plan: 'Re-ice and re-pack 3 affected cartons; re-verify set-point −18 °C before gate-in',
        owner: t.qc.id, dueDate: '2026-06-19T21:00:00.000Z', status: 'OPEN',
      },
    }),
  } })
  const svcInvoices = [
    { type: 'SERVICE_INVOICE', issuer: t.lab, ref: 'LAB-INV-2026-0291', serviceType: 'LAB', amount: 350, date: at('2026-06-18', 16), title: 'Lab Service Invoice LAB-INV-2026-0291 (synthetic)' },
    { type: 'SERVICE_INVOICE', issuer: t.qc, ref: 'QC-INV-2026-0152', serviceType: 'QC', amount: 500, date: at('2026-06-19', 18), title: 'QC Service Invoice QC-INV-2026-0152 (synthetic)' },
    { type: 'SERVICE_INVOICE', issuer: t.lsp, ref: 'FRT-INV-2026-0556', serviceType: 'FREIGHT', amount: 2400, date: at('2026-06-20', 12), title: 'Freight Service Invoice FRT-INV-2026-0556 (synthetic)' },
  ]
  // (caseId, type, version) is UNIQUE — sibling service invoices of the same
  // type must carry distinct versions (1, 2, 3 …), not collide on v1.
  for (const [i, s] of svcInvoices.entries()) {
    await db.documentRecord.create({ data: { ...docCommon,
      type: s.type, issuerTenantId: s.issuer.id, version: i + 1, status: 'SOURCE_CONFIRMED',
      nativeRef: s.ref, issueDate: s.date, title: s.title,
      payload: JSON.stringify({ provider: s.issuer.id, serviceType: s.serviceType, amount: s.amount, currency: 'USD', invoiceNo: s.ref }),
    } })
  }
  const statutory = [
    { type: 'PHYTO', issuer: t.gov, ref: 'EG-PHYTO-2026-33128', title: 'Phytosanitary Certificate (synthetic)', payload: { authority: t.gov.id, certNo: 'EG-PHYTO-2026-33128', commodity: 'Frozen strawberries', lotBatch: 'LOT-2026-0611-A', inspectionDate: '2026-06-18' } },
    { type: 'COO', issuer: t.gov, ref: 'EG-COO-2026-22145', title: 'Certificate of Origin (synthetic)', payload: { authority: t.gov.id, certNo: 'EG-COO-2026-22145', originCountry: 'EG', commodity: 'Frozen strawberries' } },
    { type: 'EBL', issuer: t.ship, ref: 'MSCU-DAM-6620417', title: 'Sea Waybill / eBL reference (synthetic)', payload: { blNo: 'MSCU-DAM-6620417', vessel: 'MSC FIONA', voyage: 'MSF123E', portLoad: 'EGDAM', portDischarge: 'DEHAM', shipper: t.seller.id, consignee: t.buyer.id } },
    { type: 'EXPORT_DECL', issuer: t.cbr, ref: 'SAD20260619-000147', title: 'Export Declaration (synthetic)', payload: { sadRef: 'SAD20260619-000147', acid: 'ACI20260615-0001', declarant: t.cbr.id, customsOffice: 'Damietta Customs', status: 'cleared' } },
  ]
  for (const s of statutory) {
    await db.documentRecord.create({ data: { ...docCommon,
      type: s.type, issuerTenantId: s.issuer.id, version: 1, status: 'SOURCE_CONFIRMED',
      nativeRef: s.ref, issueDate: at('2026-06-19', 18), title: s.title, payload: JSON.stringify(s.payload),
    } })
  }

  // ── Obligations & financial obligations ──────────────────────────────────
  console.log('── seeding obligations …')
  const obligations: Array<{ type: string; payee: string; amount: number; basis: string; trigger: string; due: Date; terms?: string; routes: string }> = [
    { type: 'GOODS', payee: t.seller.id, amount: 45000, basis: 'Contract DFF-RF-2026-041 §4.1 + Invoice INV-2026-00417', trigger: 'Delivery + documents against payment (30-day credit)', due: at('2026-08-07', 9), terms: '30-day credit from POD', routes: 'BANK_LED|LICENSED_PSP_LED|MANUAL_EXTERNAL' },
    { type: 'LAB', payee: t.lab.id, amount: 350, basis: 'Accepted quote + Lab invoice LAB-INV-2026-0291', trigger: 'Lab report issued', due: at('2026-07-18', 9), routes: 'BANK_LED|LICENSED_PSP_LED|MANUAL_EXTERNAL' },
    { type: 'QC', payee: t.qc.id, amount: 500, basis: 'Accepted quote + QC invoice QC-INV-2026-0152', trigger: 'QC report issued', due: at('2026-07-19', 9), routes: 'BANK_LED|LICENSED_PSP_LED|MANUAL_EXTERNAL' },
    { type: 'FREIGHT', payee: t.lsp.id, amount: 2400, basis: 'Accepted quote + Freight invoice FRT-INV-2026-0556', trigger: 'Vessel departure', due: at('2026-07-20', 9), routes: 'BANK_LED|LICENSED_PSP_LED|MANUAL_EXTERNAL' },
  ]
  const finObs: string[] = []
  for (const o of obligations) {
    const obl = await db.obligation.create({ data: {
      caseId: case1.id, ownerTenantId: t.buyer.id, beneficiaryTenantId: o.payee, type: o.type,
      description: `${o.type} obligation — ${o.basis}`, dueDate: o.due, triggerCondition: o.trigger,
      status: o.type === 'GOODS' ? 'DUE' : 'DUE',
    } })
    const fo = await db.financialObligation.create({ data: {
      obligationId: obl.id, caseId: case1.id, payerTenantId: t.buyer.id, payeeTenantId: o.payee,
      amount: o.amount, currency: 'USD', dueDate: o.due, basisRef: o.basis, terms: o.terms,
      payeeAccountMask: 'IBAN ****8841', permittedRoutes: o.routes, status: 'PAYABLE_VALIDATED',
    } })
    finObs.push(fo.id)
  }

  // ── Payable group + handoffs + simulator orders + statuses ───────────────
  console.log('── seeding payable group & provider simulators …')
  const routes = [
    { financialObligationId: finObs[0], routeType: 'BANK_LED' as const },      // goods → bank
    { financialObligationId: finObs[1], routeType: 'BANK_LED' as const },      // lab → bank
    { financialObligationId: finObs[2], routeType: 'LICENSED_PSP_LED' as const }, // qc → PSP
    { financialObligationId: finObs[3], routeType: 'BANK_LED' as const },      // freight → bank
  ]
  const totals = { USD: 45000 + 350 + 500 + 2400 }
  const group = await db.tradePayableGroup.create({ data: {
    caseId: case1.id, payerTenantId: t.buyer.id, status: 'PROVIDER_REFERENCE_LINKED',
    totalsByCurrency: JSON.stringify(totals),
    idempotencyKey: `TPG|${case1.id}|${t.buyer.id}|${finObs.slice().sort().join(',')}|v1`,
    routeSnapshot: JSON.stringify(routes),
    createdAt: at('2026-08-05', 10), updatedAt: at('2026-08-07', 15),
    items: { create: routes.map((r) => ({
      financialObligationId: r.financialObligationId, routeType: r.routeType,
      routeBasis: 'payer selection recorded at assembly (§13.9)',
    })) },
  } })

  const bankHandoff = await db.providerHandoffReference.create({ data: {
    groupId: group.id, providerTenantId: t.bank.id, routeType: 'BANK_LED',
    providerRef: 'BNK-HO-7K2MQP9A', mockSessionRef: 'SESS-BANK-01', status: 'PROVIDER_REFERENCE_LINKED',
    openedAt: at('2026-08-06', 9), expiresAt: at('2026-08-13', 9),
  } })
  const pspHandoff = await db.providerHandoffReference.create({ data: {
    groupId: group.id, providerTenantId: t.psp.id, routeType: 'LICENSED_PSP_LED',
    providerRef: 'PSP-HO-4M8XTQ2C', mockSessionRef: 'SESS-PSP-01', status: 'PROVIDER_REFERENCE_LINKED',
    openedAt: at('2026-08-06', 9), expiresAt: at('2026-08-13', 9),
  } })

  // Bank simulator creates its batch: goods=accepted→settled, lab=rejected, freight=accepted
  const bankBatch = 'BAT-9D4KQ7W2'
  const bankOrders = [
    { foIdx: 0, ins: 'INS-7YK2MQP9XA', e2e: 'E2E-2026-BNK-000441', status: 'settled', finalStatus: 'settled' },
    { foIdx: 1, ins: 'INS-3FT8RJC5WB', e2e: 'E2E-2026-BNK-000442', status: 'rejected', finalStatus: 'rejected' },
    { foIdx: 3, ins: 'INS-9KM4XTZ6PD', e2e: 'E2E-2026-BNK-000443', status: 'accepted', finalStatus: 'settled' },
  ]
  const orderIdByFo: Record<number, string> = {}
  for (const o of bankOrders) {
    const order = await db.externalPaymentOrderReference.create({ data: {
      caseId: case1.id, handoffId: bankHandoff.id, providerTenantId: t.bank.id,
      providerBatchRef: bankBatch, providerInstructionRef: o.ins, endToEndId: o.e2e,
      uetr: `UETR-${o.ins}-BNK`, nativeStatus: o.finalStatus,
      nativeStatusLabel: o.finalStatus === 'rejected' ? 'Rejected by provider' : 'Settled (source-reported)',
      linkedObligationId: finObs[o.foIdx], createdAt: at('2026-08-06', 11),
    } })
    orderIdByFo[o.foIdx] = order.id
    await db.externalPaymentStatusEvent.create({ data: {
      orderRefId: order.id, sourceProviderTenantId: t.bank.id, nativeStatus: o.status,
      sourceEventId: `EVT-${o.ins}-1`, sourceEventTime: at('2026-08-06', 11),
      evidenceDigest: `sha-synth-${o.ins}`, matchStatus: 'MATCHED', matchedObligationId: finObs[o.foIdx],
      payload: JSON.stringify({ simulator: 'BANK_LED', instructionRef: o.ins, endToEndId: o.e2e, status: o.status, note: 'Mock provider-originated status (initial).' }),
    } })
    await db.externalPaymentStatusEvent.create({ data: {
      orderRefId: order.id, sourceProviderTenantId: t.bank.id, nativeStatus: o.finalStatus,
      sourceEventId: `EVT-${o.ins}-2`, sourceEventTime: at('2026-08-07', 14),
      evidenceDigest: `sha-synth-${o.ins}-2`, matchStatus: 'MATCHED', matchedObligationId: finObs[o.foIdx],
      payload: JSON.stringify({ simulator: 'BANK_LED', instructionRef: o.ins, status: o.finalStatus, note: 'Mock provider-originated status (final).' }),
    } })
  }
  // PSP simulator creates its PIS journey: qc=processing (pending)
  const pspBatch = 'PSP-BAT-5N2XRQ8K'
  const pspOrder = await db.externalPaymentOrderReference.create({ data: {
    caseId: case1.id, handoffId: pspHandoff.id, providerTenantId: t.psp.id,
    providerBatchRef: pspBatch, providerInstructionRef: 'PIS-6CJ9WTA3KE', endToEndId: 'E2E-2026-PSP-000118',
    nativeStatus: 'processing', nativeStatusLabel: 'Processing',
    linkedObligationId: finObs[2], createdAt: at('2026-08-06', 12),
  } })
  await db.externalPaymentStatusEvent.create({ data: {
    orderRefId: pspOrder.id, sourceProviderTenantId: t.psp.id, nativeStatus: 'processing',
    sourceEventId: 'EVT-PIS-6CJ9WTA3KE-1', sourceEventTime: at('2026-08-06', 12),
    evidenceDigest: 'sha-synth-PIS-6CJ9WTA3KE', matchStatus: 'MATCHED', matchedObligationId: finObs[2],
    payload: JSON.stringify({ simulator: 'LICENSED_PSP_LED', instructionRef: 'PIS-6CJ9WTA3KE', consent: 'payer-consent-fixture-01', status: 'processing', note: 'Mock PIS initiation — consent fixture, never real credentials.' }),
  } })

  // Financial obligation statuses per §14.5 (each independent — never aggregated)
  await db.financialObligation.update({ where: { id: finObs[0] }, data: { status: 'SETTLED_REPORTED' } })
  await db.financialObligation.update({ where: { id: finObs[1] }, data: { status: 'REJECTED' } })
  await db.financialObligation.update({ where: { id: finObs[2] }, data: { status: 'SOURCE_STATUS_RECEIVED' } })
  await db.financialObligation.update({ where: { id: finObs[3] }, data: { status: 'SETTLED_REPORTED' } })

  // Bank account report: matches ONE instruction (freight), decoy line unmatched
  const freightOrder = await db.externalPaymentOrderReference.findFirst({ where: { providerInstructionRef: 'INS-9KM4XTZ6PD' } })
  if (freightOrder) {
    await db.evidenceRecord.create({ data: {
      caseId: case1.id, sourceTenantId: t.bank.id, evidenceType: 'ACCOUNT_REPORT',
      payload: JSON.stringify({
        bank: t.bank.id, reportRef: 'ACC-RPT-2026-0812',
        lines: [
          { instructionRef: 'INS-9KM4XTZ6PD', amount: 2400, currency: 'USD', status: 'settled' },
          { instructionRef: 'INS-UNKNOWN-99X', amount: 1250, currency: 'USD', status: 'settled' },
        ],
        note: 'One line matched by exact instruction reference; the decoy line has no exact match → REVIEW_REQUIRED (MVP-07).',
      }),
      provenanceClass: 'SYNTHETIC_SOURCE', eventTime: at('2026-08-07', 15), observedAt: at('2026-08-07', 15),
      digest: 'sha-synth-ACC-RPT-2026-0812',
    } })
    await db.externalPaymentStatusEvent.create({ data: {
      orderRefId: freightOrder.id, sourceProviderTenantId: t.bank.id, nativeStatus: 'settled',
      sourceEventId: 'EVT-ACCRPT-0001', sourceEventTime: at('2026-08-07', 15),
      evidenceDigest: 'sha-synth-ACC-RPT-2026-0812', matchStatus: 'MATCHED', matchedObligationId: finObs[3],
      payload: JSON.stringify({ accountReport: true, instructionRef: 'INS-9KM4XTZ6PD', amount: 2400, currency: 'USD', status: 'settled' }),
    } })
  }

  // ── Reconciliation runs (real engine output over seeded docs) ────────────
  console.log('── running reconciliation engine …')
  const allDocs = await db.documentRecord.findMany({ where: { caseId: case1.id } })
  const allReqs = await db.requirement.findMany({ where: { caseId: case1.id } })
  const allEngs = await db.serviceEngagement.findMany({ where: { caseId: case1.id } })
  const docLikes = allDocs.map((d) => ({ id: d.id, type: d.type, version: d.version, status: d.status, issuerTenantId: d.issuerTenantId, payload: JSON.parse(d.payload) }))
  const findings = runRulePack(
    { id: case1.id, buyerTenantId: t.buyer.id, sellerTenantId: t.seller.id, tolerancePct: 5, currency: 'USD', unitPrice: 2.25, totalValue: 45000, quantityValue: 20000 },
    docLikes, allReqs, allEngs,
  )
  const run = await db.reconciliationRun.create({ data: {
    caseId: case1.id, rulePack: RULE_PACK, ruleVersion: RULE_VERSION,
    startedAt: at('2026-08-05', 16), finishedAt: at('2026-08-05', 16),
    findingsSummary: JSON.stringify({ total: findings.length, byCode: findings.reduce<Record<string, number>>((a, f) => ({ ...a, [f.findingCode]: (a[f.findingCode] ?? 0) + 1 }), {}) }),
  } })
  for (const f of findings) {
    await db.reconciliationFinding.create({ data: {
      runId: run.id, ruleId: f.ruleId, findingCode: f.findingCode, severity: f.severity,
      fieldPath: f.fieldPath, expectedValue: f.expectedValue, actualValue: f.actualValue,
      docAId: f.docAId ?? null, docBId: f.docBId ?? null, message: f.message,
      status: 'OPEN', ownerTenantId: f.ownerTenantId ?? null,
    } })
  }

  // ── Exceptions ───────────────────────────────────────────────────────────
  const plFindings = findings.filter((f) => f.findingCode === 'PACKAGES_DO_NOT_RECONCILE' || f.findingCode === 'NET_WEIGHT_MISMATCH')
  const labFinding = findings.find((f) => f.findingCode === 'RESULT_EXCEEDS_LIMIT')
  const qcFinding = findings.find((f) => f.findingCode === 'CONDITIONAL_ACTION_OPEN')
  if (plFindings.length) {
    await db.exceptionCase.create({ data: {
      caseId: case1.id, category: 'DOCUMENT_MISMATCH', severity: 'MEDIUM',
      title: 'Packing list v1 does not reconcile with commercial invoice',
      detail: `${plFindings.map((f) => f.message).join(' ')} Correction path: seller issues packing list v2 as a new source version (§9.2 — versions never overwrite).`,
      ownerTenantId: t.seller.id, status: 'OPEN', slaDueAt: at('2026-08-12', 17),
    } })
  }
  if (labFinding) {
    await db.exceptionCase.create({ data: {
      caseId: case1.id, category: 'QUALITY_OUT_OF_LIMIT', severity: 'HIGH',
      title: 'Thiabendazole result exceeds agreed EU MRL limit',
      detail: `${labFinding.message} Lab owns the finding; retest evidence must arrive as LAB_REPORT v2 from the source.`,
      ownerTenantId: t.lab.id, status: 'OPEN', slaDueAt: at('2026-08-10', 17),
    } })
  }
  if (qcFinding) {
    await db.exceptionCase.create({ data: {
      caseId: case1.id, category: 'CONDITIONAL_ACTION', severity: 'MEDIUM',
      title: 'QC conditional verdict — corrective action plan open',
      detail: '3 cartons with condensation flagged at stuffing. Corrective plan: re-ice/re-pack before gate-in; resolution requires QC report v2 from the inspection source.',
      ownerTenantId: t.qc.id, status: 'OPEN', slaDueAt: at('2026-08-11', 17),
    } })
  }
  await db.exceptionCase.create({ data: {
    caseId: case1.id, category: 'PROVIDER_REJECTION', severity: 'HIGH',
    title: 'Bank simulator rejected the lab-fee instruction (INS-3FT8RJC5WB)',
    detail: 'Provider-native rejection preserved verbatim. No automatic retry or route switching (MVP-07/15): the payer reviews with the provider; SGTX records outcomes only.',
    ownerTenantId: t.buyer.id, status: 'OPEN', slaDueAt: at('2026-08-14', 17),
  } })
  await db.exceptionCase.create({ data: {
    caseId: case1.id, category: 'PAYMENT_UNMATCHED', severity: 'MEDIUM',
    title: 'Account-report line INS-UNKNOWN-99X has no exact instruction match',
    detail: 'Unmatched account-report line quarantined for human review. Fuzzy matching is prohibited (§5.3); ambiguous match equals REVIEW_REQUIRED.',
    ownerTenantId: t.bank.id, status: 'ACKNOWLEDGED', slaDueAt: at('2026-08-13', 17),
  } })

  // ── Governor decisions (gates as data) ───────────────────────────────────
  const gates = [
    { gateId: 'G1U4', decision: 'ALLOW', reason: 'Lab panel locked at request time: Cypermethrin, Chlorpyrifos, Thiabendazole (EU MRL).' },
    { gateId: 'G1U5', decision: 'ALLOW', reason: 'QC scope defined: AQL General Level II, 5 random pallets.' },
    { gateId: 'G2U18', decision: 'ALLOW', reason: 'All mandatory service costs recorded (lab 350 / QC 500 / freight 2,400 USD).' },
    { gateId: 'G3-LOCK', decision: 'ALLOW', reason: 'Atomic lock preconditions complete — USTN SGTX-EG-26-F3A-1 assigned exactly once at lock.' },
    { gateId: 'G5-QC', decision: 'CONDITIONAL', reason: 'QC verdict CONDITIONAL: corrective-action plan required before loading release (≥10-char reason).' },
    { gateId: 'G6-ROUTE', decision: 'ALLOW', reason: 'Mixed route selection recorded per obligation: 3 × BANK_LED, 1 × LICENSED_PSP_LED. No failover authorized (MVP-15).' },
  ]
  for (const g of gates) {
    await db.caseGovernorDecision.create({ data: {
      caseId: case1.id, gateId: g.gateId, decision: g.decision, reason: g.reason,
      actorTenantId: t.adm.id, signatureDigest: `sha-synth-${g.gateId}`, createdAt: at('2026-06-12', 9),
    } })
  }

  // ── Evidence records (chain of custody, milestones) ──────────────────────
  const evidences = [
    { tenant: t.lab, type: 'SAMPLE_RECEIPT', time: at('2026-06-17', 8), payload: { sampleRef: 'SMP-2026-1187', lotBatch: 'LOT-2026-0611-A', receivedBy: 'Dr. Amira Fahmy', sealed: true } },
    { tenant: t.lab, type: 'CUSTODY_EVENT', time: at('2026-06-17', 6), payload: { event: 'Sealed cooler transport from packhouse to lab', custodian: 'Fast Trucking Co', tempC: -19.2 } },
    { tenant: t.lab, type: 'TEST_RESULT', time: at('2026-06-18', 15), payload: { reportRef: 'LAB-RPT-2026-0871', verdict: 'FAIL_ONE_ANALYTE', analyte: 'Thiabendazole' } },
    { tenant: t.qc, type: 'VERDICT', time: at('2026-06-19', 17), payload: { reportRef: 'QC-RPT-2026-0319', verdict: 'CONDITIONAL', defects: 3 } },
    { tenant: t.ship, type: 'MILESTONE', time: at('2026-06-20', 8), payload: { milestone: 'DEPARTED', vessel: 'MSC FIONA', voyage: 'MSF123E', port: 'EGDAM' } },
    { tenant: t.ship, type: 'MILESTONE', time: at('2026-07-08', 9), payload: { milestone: 'DELIVERED', receivedKg: 39880, deviationPct: -0.3, withinTolerance: true } },
  ]
  for (const e of evidences) {
    await db.evidenceRecord.create({ data: {
      caseId: case1.id, sourceTenantId: e.tenant.id, evidenceType: e.type,
      payload: JSON.stringify(e.payload), provenanceClass: 'SYNTHETIC_SOURCE',
      eventTime: e.time, observedAt: e.time, digest: `sha-synth-${e.type}-${e.time.getTime()}`,
    } })
  }

  // ── Audit event history (phase 0 → 6) ────────────────────────────────────
  console.log('── seeding audit history …')
  const audit = [
    { action: 'CASE_CREATED', target: 'TradeCase', at: at('2026-06-04', 14), tenant: t.buyer.id, detail: { requestUuid: case1.requestUuid, note: 'Phase 0 — internal case, no identity or binding contract inferred' } },
    { action: 'PARTIES_INVITED', target: 'TradeParty', at: at('2026-06-04', 15), tenant: t.buyer.id, detail: { roles: ['SELLER', 'LAB', 'QC', 'LSP', 'CARRIER', 'BROKER', 'BANK', 'PSP', 'GOV'] } },
    { action: 'PARTY_ACCEPTED', target: 'TradeParty', at: at('2026-06-05', 9), tenant: t.seller.id, detail: { role: 'SELLER' } },
    { action: 'DOC_VERSION_ISSUED', target: 'DocumentRecord', at: at('2026-06-05', 10), tenant: t.buyer.id, detail: { type: 'PO', version: 1, ref: 'PO-RF-2026-0733' } },
    { action: 'CONTRACT_RECORDED', target: 'DocumentRecord', at: at('2026-06-11', 12), tenant: t.seller.id, detail: { ref: 'DFF-RF-2026-041', note: 'Parties bind themselves — SGTX records references only' } },
    { action: 'ATOMIC_LOCK_EXECUTED', target: 'TradeCase', at: at('2026-06-12', 9), tenant: t.adm.id, detail: { ustn: 'SGTX-EG-26-F3A-1', requestUuid: case1.requestUuid, contractId: 'DFF-RF-2026-041', shipmentId: 'SGTX-EG-26-F3A-1-S1', note: 'USTN generated exactly once at lock' } },
    { action: 'DOC_VERSION_ISSUED', target: 'DocumentRecord', at: at('2026-06-16', 9), tenant: t.seller.id, detail: { type: 'INVOICE', version: 1, ref: 'INV-2026-00417' } },
    { action: 'DOC_VERSION_ISSUED', target: 'DocumentRecord', at: at('2026-06-16', 10), tenant: t.seller.id, detail: { type: 'PACKING_LIST', version: 1, ref: 'PL-2026-00388' } },
    { action: 'SERVICE_ENGAGEMENT_ACCEPTED', target: 'ServiceEngagement', at: at('2026-06-13', 11), tenant: t.lab.id, detail: { serviceType: 'LAB', quote: 350 } },
    { action: 'SERVICE_ENGAGEMENT_ACCEPTED', target: 'ServiceEngagement', at: at('2026-06-13', 12), tenant: t.qc.id, detail: { serviceType: 'QC', quote: 500 } },
    { action: 'SERVICE_ENGAGEMENT_ACCEPTED', target: 'ServiceEngagement', at: at('2026-06-14', 10), tenant: t.lsp.id, detail: { serviceType: 'FREIGHT', quote: 2400 } },
    { action: 'EVIDENCE_RECORDED', target: 'EvidenceRecord', at: at('2026-06-17', 8), tenant: t.lab.id, detail: { type: 'SAMPLE_RECEIPT', sampleRef: 'SMP-2026-1187' } },
    { action: 'DOC_VERSION_ISSUED', target: 'DocumentRecord', at: at('2026-06-18', 15), tenant: t.lab.id, detail: { type: 'LAB_REPORT', version: 1, ref: 'LAB-RPT-2026-0871' } },
    { action: 'DOC_VERSION_ISSUED', target: 'DocumentRecord', at: at('2026-06-19', 17), tenant: t.qc.id, detail: { type: 'QC_REPORT', version: 1, ref: 'QC-RPT-2026-0319' } },
    { action: 'MILESTONE_CONFIRMED', target: 'ShipmentContext', at: at('2026-06-20', 8), tenant: t.ship.id, detail: { milestone: 'DEPARTED' } },
    { action: 'RECON_RUN_COMPLETED', target: 'ReconciliationRun', at: at('2026-08-05', 16), tenant: t.adm.id, detail: { findings: findings.length, rulePack: RULE_PACK, ruleVersion: RULE_VERSION } },
    { action: 'PAYABLE_GROUP_ASSEMBLED', target: 'TradePayableGroup', at: at('2026-08-05', 17), tenant: t.buyer.id, detail: { totals, nonSubmittable: true } },
    { action: 'PROVIDER_HANDOFF_OPENED', target: 'ProviderHandoffReference', at: at('2026-08-06', 9), tenant: t.buyer.id, detail: { routes: ['BANK_LED ×3', 'LICENSED_PSP_LED ×1'] } },
    { action: 'SIMULATOR_CREATED_ORDERS', target: 'ExternalPaymentOrderReference', at: at('2026-08-06', 11), tenant: t.bank.id, detail: { batch: bankBatch, orders: 3 } },
    { action: 'SIMULATOR_CREATED_ORDERS', target: 'ExternalPaymentOrderReference', at: at('2026-08-06', 12), tenant: t.psp.id, detail: { batch: pspBatch, orders: 1 } },
    { action: 'ACCOUNT_REPORT_INGESTED', target: 'EvidenceRecord', at: at('2026-08-07', 15), tenant: t.bank.id, detail: { matched: ['INS-9KM4XTZ6PD'], unmatched: ['INS-UNKNOWN-99X'] } },
  ]
  for (const a of audit) {
    await db.auditEvent.create({ data: {
      caseId: case1.id, actorTenantId: a.tenant, action: a.action,
      targetType: a.target, detail: JSON.stringify(a.detail), createdAt: a.at,
    } })
  }

  // ─────────────────────────────────────────────────────────────────────────
  // TRADE CASE 2 — active execution (frozen mango, IN_TRANSIT, live AIS view)
  // ─────────────────────────────────────────────────────────────────────────
  console.log('── seeding trade case 2 (active corridor) …')
  const case2 = await db.tradeCase.create({ data: {
    requestUuid: 'c3d4e5f6-a7b8-49c0-9d1e-2f3a4b5c6d7e',
    ustn: 'SGTX-EG-26-M4B-2', caseRef: 'TRD-2026-0002',
    buyerTenantId: t.buyer.id, sellerTenantId: t.seller2.id,
    status: 'ACTIVE', phase: 5,
    commodity: 'Frozen mango cubes, IQF', hsCode: '0804.50',
    incoterm: 'CIF Hamburg', originCountry: 'EG', destinationCountry: 'DE',
    portLoad: 'EGALY — Alexandria', portDischarge: 'DEHAM — Hamburg',
    quantityValue: 18000, quantityUnit: 'kg', tolerancePct: 5,
    unitPrice: 2.10, currency: 'USD', totalValue: 37800,
    paymentTerms: 'Documents against payment, 30-day credit',
    deliveryWindow: '2026-12-20 → 2027-01-05', priority: 65, criticality: 'NORMAL',
    temperatureC: -18, jurisdictionPack: 'EG-DE-PERISHABLE-v1', policyVersion: 'rules-v1.0.0',
    canClose: false, lockedAt: at('2026-11-28', 9),
    createdAt: at('2026-11-20', 11), updatedAt: daysAgo(1, 12),
  } })
  for (const [tenant, role] of [[t.buyer, 'BUYER'], [t.seller2, 'SELLER'], [t.lsp, 'LSP'], [t.ship, 'CARRIER'], [t.cbr, 'BROKER']] as Array<[typeof t[keyof typeof t], string]>) {
    await db.tradeParty.create({ data: {
      caseId: case2.id, tenantId: tenant.id, participantRole: role, status: 'ACCEPTED',
      invitedAt: at('2026-11-20', 12), acceptedAt: at('2026-11-21', 9),
    } })
  }
  await db.goodsLine.create({ data: {
    caseId: case2.id, sku: 'NVC-FRZ-MNG-10KG', description: 'Frozen mango cubes IQF, 10 kg cartons',
    grade: 'A', lotBatch: 'LOT-2026-1125-B', quantity: 18000, unit: 'kg',
    netKg: 18000, grossKg: 19300, cartons: 720, pallets: 40,
  } })
  await db.shipmentContext.create({ data: {
    caseId: case2.id, mode: 'OCEAN', shipmentUstn: 'SGTX-EG-26-M4B-2-S1',
    vesselName: 'MSC FIONA', imo: 'IMO9390217', mmsi: '636019825', voyage: 'MSF140W',
    bookingRef: 'BK-ALY-2026-2201', blRef: 'MSCU-ALY-7710883', containerCount: 2,
    containerType: '2 × 40ft reefer (set −18 °C)', reeferSetPointC: -18,
    portLoad: 'EGALY — Alexandria', portDischarge: 'DEHAM — Hamburg',
    etd: at('2026-12-04', 6), eta: daysAgo(-4, 10),
    status: 'IN_TRANSIT', statusDetail: 'In transit — AIS corroborated (provisional, I-15). Carrier ETA distinct from system ETA.',
    events: JSON.stringify([
      { status: 'BOOKED', at: at('2026-12-01', 9), by: t.lsp.id, note: 'Booking confirmed — MSC FIONA, voyage MSF140W' },
      { status: 'CUSTOMS_SUBMITTED', at: at('2026-12-03', 15), by: t.cbr.id, note: 'Export declaration SAD20261203-000921, ACID ACI20261128-0007' },
      { status: 'LOADED', at: at('2026-12-03', 20), by: t.ship.id, note: '2 × 40ft reefer loaded at Alexandria' },
      { status: 'DEPARTED', at: at('2026-12-04', 6), by: t.ship.id, note: 'Vessel departed Alexandria' },
      { status: 'IN_TRANSIT', at: daysAgo(1, 12), by: 'AIS-CORROBORATION', note: 'AIS position observed — provisional IN_TRANSIT_OBSERVED; carrier remains authority' },
    ]),
  } })
  // Minimal consistent documents + one obligation (not yet due — trigger: delivery)
  await db.documentRecord.create({ data: { caseId: case2.id, isSynthetic: true,
    type: 'INVOICE', issuerTenantId: t.seller2.id, version: 1, status: 'SOURCE_CONFIRMED',
    nativeRef: 'INV-2026-01192', issueDate: at('2026-12-02', 10), title: 'Commercial Invoice INV-2026-01192 (synthetic)',
    payload: JSON.stringify({ seller: t.seller2.id, buyer: t.buyer.id, invoiceNo: 'INV-2026-01192', quantityKg: 18000, cartons: 720, netKg: 18000, grossKg: 19300, unitPrice: 2.10, currency: 'USD', totalValue: 37800, incoterm: 'CIF Hamburg' }),
  } })
  const obl2 = await db.obligation.create({ data: {
    caseId: case2.id, ownerTenantId: t.buyer.id, beneficiaryTenantId: t.seller2.id, type: 'GOODS',
    description: 'Goods obligation — contract NVC-RF-2026-0117 + invoice INV-2026-01192',
    dueDate: daysAgo(-40, 9), triggerCondition: 'Delivery + documents against payment (30-day credit)', status: 'OPEN',
  } })
  await db.financialObligation.create({ data: {
    obligationId: obl2.id, caseId: case2.id, payerTenantId: t.buyer.id, payeeTenantId: t.seller2.id,
    amount: 37800, currency: 'USD', dueDate: daysAgo(-40, 9),
    basisRef: 'Contract NVC-RF-2026-0117 §4.1', terms: '30-day credit from POD',
    payeeAccountMask: 'IBAN ****2277', status: 'PAYABLE_DRAFT',
  } })
  await db.auditEvent.create({ data: {
    caseId: case2.id, actorTenantId: t.buyer.id, action: 'CASE_CREATED', targetType: 'TradeCase',
    detail: JSON.stringify({ requestUuid: case2.requestUuid }), createdAt: at('2026-11-20', 11),
  } })

  // ── Synthetic AIS track for MSC FIONA (case-2 voyage) ────────────────────
  const track: Array<[number, number, number, number]> = [
    // [lat, lng, speedKn, hoursAfterDeparture]
    [31.19, 29.87, 12.4, 2], [31.42, 29.61, 14.8, 8], [31.98, 29.02, 16.2, 16],
    [32.85, 28.11, 17.5, 26], [33.90, 26.90, 18.1, 38], [34.90, 25.60, 18.4, 50],
  ]
  for (const [lat, lng, kn, h] of track) {
    const st = new Date(at('2026-12-04', 6).getTime() + h * 3600_000)
    await db.vesselPosition.create({ data: {
      mmsi: '636019825', vesselName: 'MSC FIONA', imo: 'IMO9390217',
      lat, lng, speedKn: kn, headingDeg: 320, destination: 'DEHAM', eta: daysAgo(-4, 10),
      source: 'SYNTHETIC', sourceTime: st,
    } })
  }

  const counts = {
    tenants: await db.tenant.count(), users: await db.user.count(),
    cases: await db.tradeCase.count(), documents: await db.documentRecord.count(),
    obligations: await db.obligation.count(), findings: findings.length,
    exceptions: await db.exceptionCase.count(), auditEvents: await db.auditEvent.count(),
  }
  console.log('── seed complete:', JSON.stringify(counts))
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => db.$disconnect())

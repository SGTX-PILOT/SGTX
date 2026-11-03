// @ts-nocheck
/**
 * ═══════════════════════════════════════════════════════════════════════════════
 * SEED-FINANCIER-DEMO-CASES — demo TradeFinanceCase rows for the two demo
 * financier tenants (fix 5-a, 2026-11-04).
 * ═══════════════════════════════════════════════════════════════════════════════
 *
 * The live BANK/PFI portal screens (BorrowersDirectoryScreen →
 * /api/sgtx/finance/financiers/[id]/financed-companies and
 * CollateralMonitorScreen → /api/sgtx/finance/cases/financier/[financierGtid])
 * read TradeFinanceCase rows. The existing seeds only cover other financier
 * GTIDs (phase6-seed: SGTX-EG-BNK-000001-CB01 / SGTX-XX-BNK-999999-UNAP),
 * so the demo financiers returned empty directories.
 *
 * This seeds a small, realistic case portfolio for:
 *   • SGTX-EG-PFI-000011-3C2E — Sovereign Capital Partners (PFI demo tenant)
 *   • SGTX-EG-BNK-000007-1F8D — Commercial International Bank (BANK demo tenant)
 *
 * Borrowers are REAL existing demo tenants:
 *   • SGTX-EG-TRD-002139-7F3A — Strawberry Export Co. (EG)
 *   • SGTX-DE-TRD-001234-5B6C — European Importer GmbH (DE)
 *
 * One Bank case carries marginCallTriggered=true (status MARGIN_CALL) so the
 * collateral monitor demonstrates the rose TRIGGERED badge + summary count.
 *
 * Idempotent: upserts on the unique `caseId`. Re-runs produce the same rows.
 *
 * Usage:
 *   cd /home/z/my-project && bun run scripts/seed-financier-demo-cases.ts
 * ═══════════════════════════════════════════════════════════════════════════════
 */

import { db as prisma } from "@/lib/db";

const PFI_GTID = "SGTX-EG-PFI-000011-3C2E"; // Sovereign Capital Partners
const BANK_GTID = "SGTX-EG-BNK-000007-1F8D"; // Commercial International Bank
const SELLER = "SGTX-EG-TRD-002139-7F3A"; // Strawberry Export Co.
const BUYER = "SGTX-DE-TRD-001234-5B6C"; // European Importer GmbH

const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000);

const CASES = [
  // ── Sovereign Capital Partners (PFI demo) ─────────────────────────────
  {
    caseId: "TFC-20260901-PFI01",
    ustn: "SGTX-EG-26-PFI-0001",
    borrowerGtid: SELLER,
    financierGtid: PFI_GTID,
    financierType: "APPROVED_FINANCING_ENTITY",
    amountUsd: 120000,
    tenorDays: 120,
    apr: 9.5,
    status: "REPAYMENT",
    collateralType: "GOODS",
    collateralValueUsd: 190000,
    marginCallThreshold: 95000,
    marginCallTriggered: false,
    disbursementAmountUsd: 120000,
    disbursementDate: daysAgo(55),
    relationshipVerified: true,
    notes: "PFI demo — goods-collateralised case in repayment",
    createdAt: daysAgo(62),
  },
  {
    caseId: "TFC-20260920-PFI02",
    ustn: "SGTX-EG-26-PFI-0002",
    borrowerGtid: SELLER,
    financierGtid: PFI_GTID,
    financierType: "APPROVED_FINANCING_ENTITY",
    amountUsd: 85000,
    tenorDays: 90,
    apr: 10.25,
    status: "DISBURSEMENT",
    collateralType: "GOODS",
    collateralValueUsd: 130000,
    marginCallThreshold: 70000,
    marginCallTriggered: false,
    disbursementAmountUsd: 85000,
    disbursementDate: daysAgo(30),
    relationshipVerified: true,
    notes: "PFI demo — second disbursement for the same borrower",
    createdAt: daysAgo(38),
  },
  {
    caseId: "TFC-20260401-PFI03",
    ustn: "SGTX-EG-26-PFI-0003",
    borrowerGtid: SELLER,
    financierGtid: PFI_GTID,
    financierType: "APPROVED_FINANCING_ENTITY",
    amountUsd: 60000,
    tenorDays: 90,
    apr: 9.0,
    status: "CLOSED",
    collateralType: "CASH",
    collateralValueUsd: 66000,
    marginCallTriggered: false,
    disbursementAmountUsd: 60000,
    disbursementDate: daysAgo(220),
    repaymentAmountUsd: 61200,
    repaymentDate: daysAgo(130),
    relationshipVerified: true,
    notes: "PFI demo — repaid + closed (long-relationship history)",
    createdAt: daysAgo(225),
  },
  {
    caseId: "TFC-20261005-PFI04",
    ustn: "SGTX-DE-26-PFI-0004",
    borrowerGtid: BUYER,
    financierGtid: PFI_GTID,
    financierType: "TRADER_ADDED_FINANCIER",
    amountUsd: 45000,
    tenorDays: 60,
    apr: 8.75,
    status: "ACCEPTANCE",
    collateralType: "BANK_GUARANTEE",
    collateralValueUsd: 50000,
    marginCallThreshold: 40000,
    marginCallTriggered: false,
    relationshipVerified: true,
    notes: "PFI demo — bank-guarantee case awaiting disbursement acceptance",
    createdAt: daysAgo(12),
  },

  // ── Commercial International Bank (BANK demo) ─────────────────────────
  {
    caseId: "TFC-20261010-BNK01",
    ustn: "SGTX-EG-26-BNK-0001",
    borrowerGtid: SELLER,
    financierGtid: BANK_GTID,
    financierType: "CONNECTED_BANK",
    amountUsd: 250000,
    tenorDays: 180,
    apr: 7.9,
    status: "DISBURSEMENT",
    collateralType: "GOODS",
    collateralValueUsd: 310000,
    marginCallThreshold: 240000,
    marginCallTriggered: false,
    disbursementAmountUsd: 250000,
    disbursementDate: daysAgo(20),
    relationshipVerified: true,
    notes: "Bank demo — over-collateralised goods case in disbursement",
    createdAt: daysAgo(26),
  },
  {
    caseId: "TFC-20261018-BNK02",
    ustn: "SGTX-EG-26-BNK-0002",
    borrowerGtid: SELLER,
    financierGtid: BANK_GTID,
    financierType: "CONNECTED_BANK",
    amountUsd: 95000,
    tenorDays: 90,
    apr: 8.4,
    status: "MARGIN_CALL",
    collateralType: "GOODS",
    collateralValueUsd: 98000,
    marginCallThreshold: 100000,
    marginCallTriggered: true,
    marginCallDate: daysAgo(3),
    disbursementAmountUsd: 95000,
    disbursementDate: daysAgo(40),
    relationshipVerified: true,
    notes: "Bank demo — collateral value fell below threshold; margin call triggered",
    createdAt: daysAgo(44),
  },
  {
    caseId: "TFC-20260822-BNK03",
    ustn: "SGTX-DE-26-BNK-0003",
    borrowerGtid: BUYER,
    financierGtid: BANK_GTID,
    financierType: "CONNECTED_BANK",
    amountUsd: 180000,
    tenorDays: 120,
    apr: 7.25,
    status: "REPAYMENT",
    collateralType: "CASH",
    collateralValueUsd: 198000,
    marginCallThreshold: 150000,
    marginCallTriggered: false,
    disbursementAmountUsd: 180000,
    disbursementDate: daysAgo(75),
    relationshipVerified: true,
    notes: "Bank demo — cash-collateralised case in repayment",
    createdAt: daysAgo(82),
  },
  {
    caseId: "TFC-20260615-BNK04",
    ustn: "SGTX-DE-26-BNK-0004",
    borrowerGtid: BUYER,
    financierGtid: BANK_GTID,
    financierType: "CONNECTED_BANK",
    amountUsd: 70000,
    tenorDays: 90,
    apr: 7.0,
    status: "CLOSED",
    collateralType: "REAL_ESTATE",
    collateralValueUsd: 140000,
    marginCallTriggered: false,
    disbursementAmountUsd: 70000,
    disbursementDate: daysAgo(160),
    repaymentAmountUsd: 71000,
    repaymentDate: daysAgo(70),
    relationshipVerified: true,
    notes: "Bank demo — repaid + closed real-estate-backed case",
    createdAt: daysAgo(165),
  },
];

async function main() {
  console.log("🌱 Seeding financier demo TradeFinanceCase rows…");
  let upserted = 0;
  for (const c of CASES) {
    try {
      await prisma.tradeFinanceCase.upsert({
        where: { caseId: c.caseId },
        create: { ...c },
        update: { ...c },
      });
      upserted++;
    } catch (e) {
      console.warn(`    ✗ case ${c.caseId}: ${e?.message}`);
    }
  }
  console.log(`    ✓ ${upserted}/${CASES.length} cases upserted`);
  console.log(`      PFI  ${PFI_GTID}: 4 cases (2 borrowers, mixed statuses)`);
  console.log(`      BANK ${BANK_GTID}: 4 cases (2 borrowers, 1 margin call triggered)`);
  console.log("✅ Seed complete.");
}

main()
  .catch((e) => {
    console.error("✗ Seed failed:", e);
    process.exit(1);
  })
  .finally(() => {
    /* shared db client manages its own lifecycle */
  });

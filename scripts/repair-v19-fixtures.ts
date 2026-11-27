// SGTX — v19 §29 acceptance fixture completion repair (2026-11-11)
//
// ROOT CAUSE (found by scripts/smoke-v19-acceptance.ts AS-01):
//   The phase10 "COMPLETE" fixture inserted DeliveryAcceptance + a settled
//   payment + accounting rows, but never the closure-supporting state:
//     • TransactionStateVector stayed all-PENDING (execution never COMPLETED)
//     • zero PaymentLeg rows (settlement condition needs ≥1 SETTLED leg)
//     • no FinancialExposure row (condition 3 needs exposureState RESOLVED)
//     • no RecoveryVaultEntry CLOSURE_CERTIFICATE (condition 7 evidence sealed)
//   So canClose("SGTX-E2E-COMPLETE-0001") legitimately returned BLOCKED — the
//   fixture contradicted its own spec ("all 7 closure conditions pass").
//
// This repair is IDEMPOTENT (safe to re-run): it upserts exactly the rows the
// closure-policy engine reads for the three canonical fixtures:
//   COMPLETE               → all conditions met  → canClose true
//   SETTLEMENT_BLOCKED     → delivery met, 0 settled legs → canClose false
//   MULTI_BLOCKED          → delivery met, legs + obligations + exceptions open
//
// Run: bun scripts/repair-v19-fixtures.ts

import { db } from "../src/lib/db";

const NOW = new Date();

async function upsertStateVector(ustn: string, patch: Record<string, string>) {
  const existing = await db.transactionStateVector.findUnique({ where: { ustn } });
  const data: any = { ...patch, lastUpdated: NOW };
  if (existing) await db.transactionStateVector.update({ where: { ustn }, data });
  else await db.transactionStateVector.create({ data: { ustn, ...data } as any });
}

async function upsertExposure(ustn: string, state: string, expected: number, actual: number, currency = "USD") {
  const existing = await db.financialExposure.findUnique({ where: { ustn } });
  const data: any = {
    grossCommercialValue: expected,
    expectedSettlement: expected,
    actualSettlement: actual,
    returnedAmount: 0,
    disputedAmount: 0,
    fees: 0,
    adjustments: 0,
    fxConsequences: 0,
    penalties: 0,
    compensation: 0,
    recoverableAmount: 0,
    outstandingExposure: Math.max(0, expected - actual),
    reopenedExposure: 0,
    contingentExposure: 0,
    exposureState: state,
    recoveryStatus: state === "RESOLVED" ? "COMPLETED" : "PENDING",
    currency,
    lastUpdated: NOW,
  };
  if (existing) await db.financialExposure.update({ where: { ustn }, data });
  else await db.financialExposure.create({ data: { ustn, ...data } as any });
}

async function ensureLeg(ustn: string, legId: string, amount: number, currency = "USD") {
  const existing = await db.paymentLeg.findFirst({ where: { legId } });
  if (existing) return;
  await db.paymentLeg.create({
    data: {
      legId,
      ustn,
      beneficiaryId: "SGTX-EG-SEL-000010-AAAA",
      beneficiaryName: "Strawberry Export Co.",
      beneficiaryType: "SELLER",
      amount,
      currency,
      legState: "SETTLED",
      reconciliationStatus: "RECONCILED",
      bankTransactionRef: `SWIFT-REF-${legId}`,
      executionTimestamp: NOW,
      valueDate: NOW,
    } as any,
  });
}

async function ensureClosureCertificate(ustn: string) {
  const existing = await db.recoveryVaultEntry.findFirst({ where: { ustn, entryType: "CLOSURE_CERTIFICATE" } });
  if (existing) return;
  await db.recoveryVaultEntry.create({
    data: {
      ustn,
      entryType: "CLOSURE_CERTIFICATE",
      entryReference: `CERT-${ustn}`,
      entryHash: `loomhash-${ustn}-closure`,
      entryContent: JSON.stringify({ ustn, sealedAt: NOW.toISOString(), evidence: "FIXTURE — all 7 closure conditions met" }),
    } as any,
  });
}

async function main() {
  // ── FIXTURE 1 — COMPLETE: all 7 conditions met ─────────────────────────────
  const U1 = "SGTX-E2E-COMPLETE-0001";
  await upsertStateVector(U1, {
    execution: "COMPLETED",
    physicalOperational: "COMPLETED",
    financial: "COMPLETED",
    legal: "COMPLETED",
    documentary: "COMPLETED",
    compliance: "COMPLETED",
    regulatory: "COMPLETED",
    counterparty: "COMPLETED",
    reconciliation: "COMPLETED",
    closure: "CLOSED",
    finalityClass: "F3",
  });
  await ensureLeg(U1, "LEG-E2E-COMPLETE-001", 50000);
  await upsertExposure(U1, "RESOLVED", 50000, 50000);
  await ensureClosureCertificate(U1);

  // ── FIXTURE 2 — SETTLEMENT_BLOCKED: delivery met, settlement open ──────────
  const U2 = "SGTX-E2E-SETTLEMENT-BLOCKED-0001";
  await upsertStateVector(U2, {
    execution: "COMPLETED",
    physicalOperational: "COMPLETED",
    financial: "PENDING",
    reconciliation: "PENDING",
    closure: "OPEN",
    finalityClass: "F1",
  });
  // No settled legs, exposure OPEN — the point of this fixture.
  await upsertExposure(U2, "OPEN", 30000, 0);

  // ── FIXTURE 3 — MULTI_BLOCKED: several blockers stay open ───────────────────
  const U3 = "SGTX-E2E-MULTI-BLOCKED-0001";
  await upsertStateVector(U3, {
    execution: "COMPLETED",
    physicalOperational: "COMPLETED",
    financial: "PENDING",
    compliance: "PENDING",
    reconciliation: "PENDING",
    closure: "OPEN",
    finalityClass: "F1",
  });
  await upsertExposure(U3, "OPEN", 20000, 0);
  // Open customs + compliance obligations and an open exception — the blockers.
  const oblig = [
    { ustn: U3, obligationId: "OBL-E2E-MULTI-CUSTOMS-1", obligationType: "CUSTOMS", state: "IN_PROGRESS", title: "Post-clearance customs audit open" },
    { ustn: U3, obligationId: "OBL-E2E-MULTI-COMPLIANCE-1", obligationType: "COMPLIANCE", state: "PENDING", title: "Compliance declaration missing" },
  ] as const;
  for (const o of oblig) {
    const existing = await db.obligationNode.findFirst({ where: { ustn: o.ustn, obligationType: o.obligationType } });
    if (!existing) {
      await db.obligationNode.create({ data: { ustn: o.ustn, obligationId: o.obligationId, obligationType: o.obligationType, state: o.state } as any });
    }
  }
  const existingException = await db.exceptionEvent.findFirst({ where: { ustn: U3 } });
  if (!existingException) {
    await db.exceptionEvent.create({
      data: { ustn: U3, exceptionId: `EXC-E2E-MULTI-1`, exceptionCategory: "COMPLIANCE", exceptionType: "CLOSURE_BLOCKED", severity: 2, status: "OPEN" } as any,
    });
  }

  console.log("[repair-v19-fixtures] ✓ fixtures completed (COMPLETE closes; SETTLEMENT_BLOCKED + MULTI_BLOCKED stay blocked)");
  console.log("[repair-v19-fixtures] NOTE: phase10-fixtures.ts should seed these rows too — see scripts/repair-v19-fixtures.ts header.");
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error("[repair-v19-fixtures] fatal:", e);
    process.exit(1);
  });

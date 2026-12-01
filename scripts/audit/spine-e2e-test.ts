// Direct spine E2E test — fire the 9 new domain helpers against the demo
// trade and read back the persisted state vector.
import { db } from "@/lib/db";
import {
  onMilestoneConfirmed, onContractSigned, onContractLocked, onBLIssued,
  onComplianceScreened, onQuoteAccepted, onPaymentReconciled, onExposureRecorded, onUstnClosed,
} from "@/lib/sgtx/state-vector/event-spine";

const USTN = "SGTX-PEND-1794875451583-BQ6PM9";

async function main() {
  console.log("=== Firing all 9 new spine helpers against", USTN, "===");
  await onQuoteAccepted(USTN, "e2e-test");
  await onContractSigned(USTN, "e2e-test");
  await onContractLocked(USTN, "e2e-test");
  await onComplianceScreened(USTN, true, "e2e-test");
  await onMilestoneConfirmed(USTN, "DEPARTED", "e2e-test");
  await onMilestoneConfirmed(USTN, "DELIVERED", "e2e-test");
  await onBLIssued(USTN, "SGTX-BL-E2E", "e2e-test");
  await onExposureRecorded(USTN, "e2e-test");
  await onPaymentReconciled(USTN, "e2e-test");
  await onUstnClosed(USTN, "e2e-test");

  const sv = await db.transactionStateVector.findUnique({ where: { ustn: USTN } });
  if (!sv) { console.log("NO STATE VECTOR — FAIL"); process.exit(1); }
  console.log("=== PERSISTED STATE VECTOR ===");
  console.log(JSON.stringify({
    execution: sv.execution,
    legal: sv.legal,
    documentary: sv.documentary,
    compliance: sv.compliance,
    counterparty: sv.counterparty,
    reconciliation: sv.reconciliation,
    exposure: sv.exposure,
    closure: sv.closure,
    finalityClass: sv.finalityClass,
    divergenceIndex: sv.divergenceIndex,
    transactionHealth: sv.transactionHealth,
    stateIntegrityScore: sv.stateIntegrityScore,
  }, null, 2));

  // Cleanup: delete the test row so the demo trade stays pristine
  await db.transactionStateVector.delete({ where: { ustn: USTN } });
  console.log("(test row cleaned up)");
  await db.$disconnect();
}
main().catch(e => { console.error("FAIL:", e); process.exit(1); });

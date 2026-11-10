// SGTX — Part G carry-over mandate seed (PoC demo tenants)
// Gives the two demo trader tenants VERIFIED mandates through the REAL
// bank-mandate API functions (capture → micro-deposit → verify), so the
// reconciliation-#3 payer-mandate gate passes on the demo golden path.
// Idempotent — skips tenants that already hold verified mandates.
// Run: bun scripts/seed-payer-mandates.ts

import { db } from "../src/lib/db";
import {
  captureBuyerBanking,
  verifyMicroDeposit,
  verifyPayerMandate,
} from "../src/lib/sgtx/bank-mandate";

const DEMO_PAYERS = [
  {
    gtid: "SGTX-EG-TRD-002139-7F3A", // demo seller (Strawberry Export Co.)
    egp_iban: "EG380019000500000003210012345",
    egp_bic: "NBEGEGCX",
    usd_iban: "EG490019000500000003210067890",
    usd_bic: "NBEGEGCX",
    signatory: "Demo Seller",
  },
  {
    gtid: "SGTX-DE-TRD-001234-5B6C", // demo buyer (European Importer GmbH)
    egp_iban: "EG120019000500000004210099999",
    egp_bic: "NBEGEGCX",
    usd_iban: "DE89370400440532013000",
    usd_bic: "COBADEFF",
    signatory: "Demo Buyer",
  },
];

async function main() {
  for (const p of DEMO_PAYERS) {
    // Verify-first per currency; capture ONCE (recapturing resets the whole
    // envelope and would un-verify the other currency's micro-deposit).
    const pre: Record<string, ReturnType<typeof verifyPayerMandate> extends Promise<infer R> ? R : never> = {} as any;
    pre.EGP = await verifyPayerMandate(p.gtid, "EGP");
    pre.USD = await verifyPayerMandate(p.gtid, "USD");
    if (!pre.EGP.ok || !pre.USD.ok) {
      await captureBuyerBanking(p.gtid, {
        egp_iban: p.egp_iban,
        egp_bic: p.egp_bic,
        usd_iban: p.usd_iban,
        usd_bic: p.usd_bic,
        authorised_signatories: [{ name: p.signatory }],
      } as any);
    }
    for (const currency of ["EGP", "USD"] as const) {
      if (pre[currency].ok) {
        console.log(`✓ ${p.gtid} ${currency}: mandate already verified`);
        continue;
      }
      // Read the stored micro amounts back and verify against them (the
      // honest PoC equivalent of the tenant reading their bank statement).
      const row = await db.configurationHistory.findFirst({
        where: { configKey: `bank_micro:${p.gtid}:${currency.toLowerCase()}` },
        orderBy: { version: "desc" },
      });
      if (!row?.newValue) {
        console.log(`✗ ${p.gtid} ${currency}: no micro-deposit row after capture`);
        continue;
      }
      const sent = JSON.parse(row.newValue).sent as [number, number];
      const result = await verifyMicroDeposit(p.gtid, currency.toLowerCase() as "egp" | "usd", sent);
      const after = await verifyPayerMandate(p.gtid, currency);
      console.log(
        `${result.verified && after.ok ? "✓" : "✗"} ${p.gtid} ${currency}: seeded mandate (${after.ok ? "verified" : "FAILED"})`,
      );
    }
  }
  console.log("\n— payer-mandate seeding complete (idempotent) —");
  process.exit(0);
}

main().catch((e) => {
  console.error("seed-payer-mandates failed:", e);
  process.exit(1);
});

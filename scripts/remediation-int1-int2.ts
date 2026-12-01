// ═══════════════════════════════════════════════════════════════════════════════
// REMEDIATION INT-1 + INT-2 (audit branch) — Correct fabricated integration status
// ═══════════════════════════════════════════════════════════════════════════════
// FINDING INT-1 (P1): GovConnector rows for Nafeza, CargoX, CBP ACE, FASAH claim
//   status=PRODUCTION_CONNECTED, certificationStatus=GRANTED, with fabricated
//   legal agreements. Evidence of fabrication: lastSuccessAt === createdAt ===
//   2026-08-21T18:21:54.178Z (identical seed-script timestamp on all rows; zero
//   real success events). JOZOUR has NO authorized production customs/bank
//   connection (mandate Part 2). These rows misrepresent integration maturity.
//
// FINDING INT-2 (P1): IntegrationCatalog rows cat_eg_nafeza_api,
//   cat_eg_insurance, cat_eg_trucking likewise claim PRODUCTION_CONNECTED.
//
// REMEDIATION: correct statuses to the honest classification (DOCUMENTED —
//   catalogued with metadata; designed contracts; no authorized connection),
//   remove fabricated legal-agreement strings and false success timestamps.
//   BEFORE/AFTER evidence preserved to audit-results/remediation-int1-int2.json.
//   Applied to LOCAL dev DB only (audit branch). Production DB untouched.
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import fs from "fs";

const c = createClient({ url: "file:db/custom.db" });

// ── capture BEFORE state ──
const govBefore = await c.execute(
  "SELECT id, systemName, status, mode, sandboxEnabled, productionEnabled, credentialsConfigured, certificationStatus, legalAgreement, lastSuccessAt FROM GovConnector WHERE status IN ('PRODUCTION_CONNECTED','DEGRADED') OR productionEnabled = 1",
);
const catBefore = await c.execute(
  "SELECT id, systemName, status FROM IntegrationCatalog WHERE status = 'PRODUCTION_CONNECTED'",
);

console.log(`[INT-1] GovConnector rows with production claims: ${govBefore.rows.length}`);
console.log(`[INT-2] IntegrationCatalog rows with production claims: ${catBefore.rows.length}`);

// ── corrections: honest status = DOCUMENTED; no fabricated agreements/success ──
const GOV_FIX: Record<string, { status: string; mode: string; note: string }> = {
  gc_eg_nafeza: { status: "DOCUMENTED", mode: "DESIGNED", note: "INT-1 remediation 2026-12-01: status corrected from fabricated PRODUCTION_CONNECTED (seed row had lastSuccessAt=createdAt, no real success events, no executed agreement). Actual maturity: DOCUMENTED (metadata + designed contract); no authorized Nafeza connection exists." },
  gc_eg_cargox: { status: "DOCUMENTED", mode: "DESIGNED", note: "INT-1 remediation 2026-12-01: corrected from fabricated PRODUCTION_CONNECTED. No CargoX ACID wallet onboarding or agreement exists. Actual: DOCUMENTED." },
  gc_us_cbp_ace: { status: "DOCUMENTED", mode: "DESIGNED", note: "INT-1 remediation 2026-12-01: corrected from fabricated PRODUCTION_CONNECTED. No CBP ACE partner agreement exists. Actual: DOCUMENTED." },
  gc_sa_fasah: { status: "DOCUMENTED", mode: "DESIGNED", note: "INT-1 remediation 2026-12-01: corrected from fabricated PRODUCTION_CONNECTED. No ZATCA/FASAH agreement exists. Actual: DOCUMENTED." },
  gc_eg_plant_quarantine: { status: "DOCUMENTED", mode: "DESIGNED", note: "INT-1 remediation 2026-12-01: DEGRADED(production) claim corrected — no authorized connection exists. Actual: DOCUMENTED." },
};

let fixed = 0;
for (const row of govBefore.rows) {
  const id = String(row.id);
  const fix = GOV_FIX[id];
  if (!fix) continue;
  await c.execute(
    "UPDATE GovConnector SET status = ?, mode = ?, productionEnabled = 0, sandboxEnabled = 0, credentialsConfigured = 0, certificationStatus = 'NONE', legalAgreement = NULL, lastSuccessAt = NULL, notes = ? WHERE id = ?",
    [fix.status, fix.mode, fix.note, id],
  );
  fixed++;
  console.log(`  ✓ ${row.systemName}: ${row.status} → ${fix.status}`);
}
console.log(`[INT-1] corrected: ${fixed} rows`);

// IntegrationCatalog honest statuses
const CAT_FIX: Record<string, string> = {
  cat_eg_nafeza_api: "DOCUMENTED (INT-2 remediation: no authorized API connection; metadata only)",
  cat_eg_insurance: "DOCUMENTED (INT-2 remediation: no AIG Egypt connection; metadata only)",
  cat_eg_trucking: "DOCUMENTED (INT-2 remediation: Delta Freight is a SYNTHETIC demo tenant, not a connected carrier system)",
  cat_sa_fasah: "DOCUMENTED (INT-2 remediation: catalog metadata only)",
};
let catFixed = 0;
for (const row of catBefore.rows) {
  const id = String(row.id);
  const fix = CAT_FIX[id];
  if (!fix) continue;
  await c.execute("UPDATE IntegrationCatalog SET status = ? WHERE id = ?", [fix, id]);
  catFixed++;
  console.log(`  ✓ catalog ${row.systemName} → DOCUMENTED`);
}
console.log(`[INT-2] corrected: ${catFixed} rows`);

// ── capture AFTER state ──
const govAfter = await c.execute("SELECT id, systemName, status, certificationStatus FROM GovConnector ORDER BY id");
const catAfter = await c.execute("SELECT id, status FROM IntegrationCatalog ORDER BY id");

fs.mkdirSync("audit-results", { recursive: true });
fs.writeFileSync(
  "audit-results/remediation-int1-int2.json",
  JSON.stringify(
    {
      remediatedAt: new Date().toISOString(),
      finding: "INT-1 + INT-2 (P1) — fabricated production-integration statuses corrected to DOCUMENTED",
      scope: "LOCAL dev DB only (audit branch); production DB untouched",
      before: { govConnectors: govBefore.rows, integrationCatalog: catBefore.rows },
      after: { govConnectors: govAfter.rows, integrationCatalog: catAfter.rows },
    },
    null,
    2,
  ),
);
console.log("evidence → audit-results/remediation-int1-int2.json");

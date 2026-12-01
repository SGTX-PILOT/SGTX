// ═══════════════════════════════════════════════════════════════════════════════
// REMEDIATION INT-3 (audit addendum §2) — Invalidate remaining fabricated
// integration, agreement and authorization records
// ═══════════════════════════════════════════════════════════════════════════════
// FOLLOW-ON to INT-1/INT-2 (which corrected PRODUCTION_CONNECTED claims).
// The independent acceptance audit found these residuals:
//
//   R1. IntegrationCatalog still carries fabricated `legalAgreement` strings
//       ("Nafeza Integration Agreement v3.2", "AIG provider agreement",
//       "Delta Freight agreement", "NFSA agreement", "ZATCA agreement") —
//       presenting as executed contracts without any verifiable evidence.
//   R2. IntegrationCatalog `certification=GRANTED` claims (Nafeza, NFSA) —
//       presenting as actual institutional approvals.
//   R3. IntegrationCatalog cat_sa_fasah status=SANDBOX_CONNECTED — presenting
//       an authorized sandbox connection that does not exist.
//   R4. IntegrationCatalog DEGRADED / OUTAGE / (ETA pending-agreement) rows
//       imply live connections that do not exist.
//   R5. GovConnector gc_eg_eta / gc_eu_aes have sandboxEnabled=1 and/or
//       credentialsConfigured=1 — presenting configured connections/credentials.
//       gc_eu_aes additionally claims mode=SANDBOX + CERTIFICATION_PENDING and
//       sits on the literally-named fabricated jurisdiction row "jur-fabric-EU".
//   R6. IntegrationHealth rows present fabricated OPERATIONAL telemetry
//       (latency, error rates, uptime, incidents) for Nafeza, CargoX, ETA,
//       Visa, Mastercard, CBE, AIS — served to portals/dashboards via
//       /api/sgtx/integrations and /api/sgtx/government/health.
//   R7. ProviderValidation rows present "VALIDATED" credentials issuedBy real
//       institutions ("EG Ministry of Transport", "AIG Egypt",
//       "EG Customs Authority") — fabricated institutional approvals.
//
// REMEDIATION: invalidate every claim as operational evidence while preserving
// the row as catalog/telemetry metadata, explicitly labelled SIMULATED /
// DOCUMENTED. BEFORE/AFTER forensic evidence is written to
// audit-results/remediation-int3.json and an IntegrityEvent row records the
// correction in-database. Applied to the LOCAL dev DB only (audit branch).
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import fs from "fs";

const c = createClient({ url: "file:db/custom.db" });
const TS = "2026-12-01";
const NOTE = `INT-3 remediation ${TS}: fabricated claim invalidated (no verifiable evidence of any agreement, approval, sandbox authorization or live connection; platform status: preparation and controlled proof of concept)`;

const evidence: any = { executedAt: new Date().toISOString(), changes: [] as any[] };

async function capture(table: string, where: string) {
  return (await c.execute(`SELECT * FROM ${table} WHERE ${where}`)).rows;
}

// ── R1-R4: IntegrationCatalog ────────────────────────────────────────────────
const CAT_FIX: Record<string, { status?: string; legalAgreement?: null; certification?: string }> = {
  cat_eg_nafeza_api: { legalAgreement: null, certification: "NONE" },
  cat_eg_sps_phyto: { status: "DOCUMENTED", certification: "NONE" },
  cat_eg_eta_portal: { legalAgreement: null },
  cat_eg_insurance: { legalAgreement: null },
  cat_eg_trucking: { legalAgreement: null },
  cat_eg_nfsa_outage: { status: "DOCUMENTED", legalAgreement: null, certification: "NONE" },
  cat_sa_fasah: { status: "DOCUMENTED", legalAgreement: null },
};

const catBefore = await capture(
  "IntegrationCatalog",
  Object.keys(CAT_FIX).map((id) => `id='${id}'`).join(" OR ")
);
evidence.changes.push({ table: "IntegrationCatalog", before: catBefore });

for (const [id, fix] of Object.entries(CAT_FIX)) {
  const sets: string[] = [];
  if (fix.status !== undefined) sets.push(`status='${fix.status}'`);
  if (fix.legalAgreement === null) sets.push("legalAgreement=NULL");
  if (fix.certification !== undefined) sets.push(`certification='${fix.certification}'`);
  sets.push(`notes=COALESCE(notes || ' | ', '') || '${NOTE}'`);
  sets.push(`updatedAt=datetime('now')`);
  await c.execute(`UPDATE IntegrationCatalog SET ${sets.join(", ")} WHERE id='${id}'`);
}
const catAfter = await capture(
  "IntegrationCatalog",
  Object.keys(CAT_FIX).map((id) => `id='${id}'`).join(" OR ")
);
evidence.changes.push({ table: "IntegrationCatalog", after: catAfter });
console.log(`[INT-3] IntegrationCatalog: ${Object.keys(CAT_FIX).length} row(s) corrected`);

// ── R5: GovConnector — no sandbox/production/credentials may be enabled ──────
const govBefore = await c.execute(
  "SELECT id, systemName, status, mode, sandboxEnabled, productionEnabled, credentialsConfigured FROM GovConnector WHERE sandboxEnabled = 1 OR productionEnabled = 1 OR credentialsConfigured = 1"
);
evidence.changes.push({ table: "GovConnector", before: govBefore.rows });
for (const row of govBefore.rows as any[]) {
  await c.execute({
    sql: `UPDATE GovConnector SET sandboxEnabled=0, productionEnabled=0, credentialsConfigured=0,
          mode=CASE WHEN mode IN ('SANDBOX','CONNECTED') THEN 'DESIGNED' ELSE mode END,
          status=CASE WHEN status IN ('CERTIFICATION_PENDING','SANDBOX_CONNECTED','PRODUCTION_CONNECTED') THEN 'DOCUMENTED' ELSE status END,
          notes=COALESCE(notes || ' | ', '') || ?, updatedAt=datetime('now') WHERE id=?`,
    args: [NOTE, row.id],
  });
}
console.log(`[INT-3] GovConnector: ${govBefore.rows.length} row(s) with enabled flags cleared`);

// ── R5b: GovConnector — fabricated legalAgreement strings (e.g. gc_eg_eta
// "ETA e-Invoicing Provider Agreement (pending)") — presenting as agreement
// records without any executed agreement existing.
const govAgreements = await c.execute("SELECT id, systemName, legalAgreement FROM GovConnector WHERE legalAgreement IS NOT NULL");
evidence.changes.push({ table: "GovConnector.legalAgreement", before: govAgreements.rows });
for (const row of govAgreements.rows as any[]) {
  await c.execute({
    sql: `UPDATE GovConnector SET legalAgreement=NULL, notes=COALESCE(notes || ' | ', '') || ? , updatedAt=datetime('now') WHERE id=?`,
    args: [`${NOTE}: fabricated agreement string removed ("${row.legalAgreement}" — no agreement exists)`, row.id],
  });
}
console.log(`[INT-3] GovConnector: ${govAgreements.rows.length} fabricated agreement string(s) removed`);

// ── R6: IntegrationHealth — fabricated live telemetry → explicitly SIMULATED ──
const healthBefore = await c.execute("SELECT * FROM IntegrationHealth");
evidence.changes.push({ table: "IntegrationHealth", before: healthBefore.rows });
await c.execute({
  sql: `UPDATE IntegrationHealth SET
        name='Simulated — ' || name,
        status='SIMULATED',
        lastIncident='Synthetic demo telemetry — no live external connection (INT-3 remediation ${TS})',
        updatedAt=datetime('now')
        WHERE status != 'SIMULATED' OR name NOT LIKE 'Simulated — %'`,
  args: [],
});
const healthAfter = await c.execute("SELECT * FROM IntegrationHealth");
evidence.changes.push({ table: "IntegrationHealth", after: healthAfter.rows });
console.log(`[INT-3] IntegrationHealth: ${healthBefore.rows.length} row(s) relabelled SIMULATED`);

// ── R7: ProviderValidation — fabricated institutional issuance → labelled ────
const pvBefore = await c.execute("SELECT id, providerGtid, validationType, status, issuedBy FROM ProviderValidation");
evidence.changes.push({ table: "ProviderValidation", before: pvBefore.rows });
await c.execute(
  `UPDATE ProviderValidation SET
     issuedBy='SYNTHETIC (no institutional issuance) — ' || issuedBy,
     notes=COALESCE(notes || ' | ', '') || '${NOTE}',
     updatedAt=datetime('now')
   WHERE issuedBy IS NOT NULL AND issuedBy NOT LIKE 'SYNTHETIC (no institutional issuance) — %'`
);
const pvAfter = await c.execute("SELECT id, providerGtid, validationType, status, issuedBy FROM ProviderValidation");
evidence.changes.push({ table: "ProviderValidation", after: pvAfter.rows });
console.log(`[INT-3] ProviderValidation: ${pvBefore.rows.length} row(s) relabelled synthetic`);

// ── IntegrityEvent (in-database audit trail, L-1 pattern) ────────────────────
await c.execute({
  sql: `INSERT OR REPLACE INTO IntegrityEvent (id, eventType, severity, title, description, evidenceRefs, chainHeadBefore, chainHeadAfter, occurredAt, recordedAt)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  args: [
    "int3-2026-12-01-integration-records",
    "DATA_LABELING",
    "HIGH",
    "INT-3: fabricated integration/agreement/authorization records invalidated",
    "Invalidated remaining fabricated claims per acceptance addendum §2: IntegrationCatalog legalAgreements cleared + certifications NONE + non-DOCUMENTED connection statuses corrected (incl. cat_sa_fasah SANDBOX_CONNECTED); GovConnector sandbox/production/credentials flags cleared (gc_eg_eta, gc_eu_aes); IntegrationHealth telemetry relabelled SIMULATED (was fabricated OPERATIONAL for Nafeza/CargoX/ETA/PSPs/CBE/AIS); ProviderValidation institutional issuers relabelled SYNTHETIC. No agreement, approval, sandbox authorization or live connection exists for any external provider. Platform status: preparation and controlled proof of concept.",
    "audit-results/remediation-int3.json; audit-results/remediation-int1-int2.json",
    null,
    null,
    new Date().toISOString(),
    new Date().toISOString(),
  ],
});
console.log("[INT-3] IntegrityEvent recorded");

fs.writeFileSync("audit-results/remediation-int3.json", JSON.stringify(evidence, null, 2));
console.log("[INT-3] forensic evidence: audit-results/remediation-int3.json");
await c.close();

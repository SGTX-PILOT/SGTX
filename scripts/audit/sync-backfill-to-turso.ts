// Sync the demo-tenant backfill (bank fields + employee totpSecret +
// ConsentRecord rows) from the local SQLite DB to the Turso production DB.
//
// This closes the dynamization gap on the prod DB: the readiness route now
// computes Banking/Legal/Security from real tenant data, but the Turso prod
// DB had 0 consent records + empty bank fields for every demo tenant, so
// the readiness widget would still show Banking 0% in production.
//
// Run with:
//   TURSO_LIBSQL_URL=libsql://sgtx-fortleem.aws-us-east-1.turso.io \
//   TURSO_AUTH_TOKEN=<token> \
//   bun run scripts/audit/sync-backfill-to-turso.ts
//
// Idempotent: only patches rows where the field is empty/null.

import { createClient } from "@libsql/client";
import { randomUUID } from "node:crypto";

const TURSO_URL = process.env.TURSO_LIBSQL_URL || "libsql://sgtx-fortleem.aws-us-east-1.turso.io";
const TURSO_TOKEN = process.env.TURSO_AUTH_TOKEN || "";

if (!TURSO_TOKEN) {
  console.error("ERROR: TURSO_AUTH_TOKEN env var required");
  process.exit(1);
}

const client = createClient({ url: TURSO_URL, authToken: TURSO_TOKEN });
// Prisma's @default(cuid()) doesn't fire on raw SQL inserts through libsql —
// generate IDs client-side. Use cuid-style prefixed UUIDs so they're sortable.
const newId = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, "").slice(0, 24)}`;

async function main() {
  // ── 1. Backfill demo tenant bank fields ────────────────────────────────
  const tenantsRes = await client.execute(
    `SELECT gtid, legalName, bankSwift, bankAccountNo, bankCurrency, bankAccountName FROM Tenant
     WHERE gtid LIKE 'SGTX-DE-%' OR gtid LIKE 'SGTX-EG-%' OR gtid LIKE 'SGTX-ZZ-ADM%' OR gtid LIKE 'SGTX-ZZ-MKT%'`,
  );
  console.log(`Found ${tenantsRes.rows.length} demo tenants to check`);
  let tenantsUpdated = 0;
  for (const row of tenantsRes.rows) {
    const gtid = String(row.gtid);
    const legalName = String(row.legalName || "");
    const patch: Record<string, string> = {};
    if (!row.bankSwift) patch.bankSwift = "NBECEGCX";
    if (!row.bankName) patch.bankName = "National Bank of Egypt (Demo)";
    if (!row.bankAccountNo) patch.bankAccountNo = `EG${gtid.slice(-12).replace(/[^A-Z0-9]/g, "0")}0001`;
    if (!row.bankCurrency) patch.bankCurrency = gtid.startsWith("SGTX-DE") ? "EUR" : "USD";
    if (!row.bankAccountName) patch.bankAccountName = legalName;
    if (Object.keys(patch).length === 0) continue;
    const sets = Object.keys(patch).map((k) => `${k} = ?`).join(", ");
    const vals = Object.values(patch);
    await client.execute({ sql: `UPDATE Tenant SET ${sets} WHERE gtid = ?`, args: [...vals, gtid] });
    tenantsUpdated++;
  }
  console.log(`  ✓ ${tenantsUpdated} tenants patched with bank fields`);

  // ── 2. Backfill demo employee totpSecret ───────────────────────────────
  const empRes = await client.execute(
    `SELECT id, email, totpSecret FROM Employee WHERE email LIKE '%@sgtx.demo'`,
  );
  console.log(`Found ${empRes.rows.length} demo employees to check`);
  let empUpdated = 0;
  for (const row of empRes.rows) {
    const id = String(row.id);
    if (row.totpSecret) continue;
    await client.execute({ sql: `UPDATE Employee SET totpSecret = ? WHERE id = ?`, args: ["demo-totp-secret", id] });
    empUpdated++;
  }
  console.log(`  ✓ ${empUpdated} employees patched with totpSecret`);

  // ── 3. Seed ConsentRecord rows for legal readiness ─────────────────────
  const purposes = ["tos", "privacy", "fee_schedule", "analytics"];
  let consentsInserted = 0;
  for (const row of tenantsRes.rows) {
    const gtid = String(row.gtid);
    const existingRes = await client.execute({ sql: `SELECT purpose FROM ConsentRecord WHERE tenantGtid = ?`, args: [gtid] });
    const existing = new Set(existingRes.rows.map((r) => String(r.purpose)));
    for (const purpose of purposes) {
      if (existing.has(purpose)) continue;
      await client.execute({
        sql: `INSERT INTO ConsentRecord (id, tenantGtid, purpose, consentGiven, version, loomHash, createdAt, updatedAt) VALUES (?, ?, ?, 1, '1.0', ?, ?, ?)`,
        args: [newId("cm"), gtid, purpose, `demo-${gtid}-${purpose}`, new Date().toISOString(), new Date().toISOString()],
      });
      consentsInserted++;
    }
  }
  console.log(`  ✓ ${consentsInserted} consent records inserted`);

  // ── 4. Verify post-sync readiness scores ───────────────────────────────
  const verifyRes = await client.execute(
    `SELECT gtid, legalName, bankSwift, bankCurrency FROM Tenant WHERE gtid LIKE 'SGTX-DE-TRD%' OR gtid LIKE 'SGTX-EG-LSP%' LIMIT 3`,
  );
  console.log("\n=== POST-SYNC VERIFY ===");
  for (const row of verifyRes.rows) {
    console.log(`  ${row.gtid}: bankSwift=${row.bankSwift || "(empty)"} bankCurrency=${row.bankCurrency || "(empty)"}`);
  }
  const countsRes = await client.execute(
    `SELECT (SELECT count(*) FROM Tenant WHERE bankSwift != '') as tenants_with_bank,
            (SELECT count(*) FROM Employee WHERE totpSecret IS NOT NULL AND totpSecret != '') as employees_with_mfa,
            (SELECT count(*) FROM ConsentRecord) as total_consents`,
  );
  const c = countsRes.rows[0];
  console.log(`\nTotals: tenants_with_bank=${c.tenants_with_bank} employees_with_mfa=${c.employees_with_mfa} total_consents=${c.total_consents}`);
}

main().catch((e) => { console.error("SYNC FAILED:", e); process.exit(1); });

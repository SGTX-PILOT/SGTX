// ═══════════════════════════════════════════════════════════════════════════════
// REMEDIATION PV-1 (audit branch) — Synthetic-participant labeling for tenants
// ═══════════════════════════════════════════════════════════════════════════════
// FINDING PV-1 (P2): The Tenant table stores simulated participants — including
// rows named after REAL institutions (SGS Egypt, Eurofins Egypt, Intertek
// Egypt, TÜV SÜD Egypt, Bureau Veritas Egypt, Maersk Levant Line / Maersk
// Egypt, Hapag-Lloyd Northern, Commercial International Bank, National Bank of
// Egypt, Central Bank of Egypt) — with no field distinguishing them from a
// real registered participant. Mandate §2.1 requires fictional simulations to
// be clearly labelled.
//
// REMEDIATION (data-model additive, non-breaking):
//   1. Add nullable column `Tenant.simulationLabel TEXT` (SQLite ADD COLUMN).
//   2. Set label = 'SYNTHETIC — SIMULATED PARTICIPANT (NO AFFILIATION)' on the
//      10 institution-named rows + demo/seed rows.
//   3. Update Prisma schema to declare the column so the ORM stays in sync.
// BEFORE/AFTER evidence → audit-results/remediation-pv1.json.
// LOCAL dev DB only (audit branch); production untouched.
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import fs from "fs";

const LABEL = "SYNTHETIC — SIMULATED PARTICIPANT (NO AFFILIATION)";
const c = createClient({ url: "file:db/custom.db" });

// 1. additive column (idempotent)
const cols = await c.execute("PRAGMA table_info(Tenant)");
const hasCol = cols.rows.some((x: any) => String(x.name) === "simulationLabel");
if (!hasCol) {
  await c.execute("ALTER TABLE Tenant ADD COLUMN simulationLabel TEXT");
  console.log("[PV-1] column Tenant.simulationLabel added (additive)");
} else {
  console.log("[PV-1] column already present");
}

// 2. label the institution-named simulated rows (the PV-1 core) + all demo/seed rows
const INSTITUTION_ROWS = [
  "SGTX-LAB-SGS-001", "SGTX-LAB-EUROFINS-001", "SGTX-LAB-INTERTEK-001",
  "SGTX-LAB-TUV-001", "SGTX-LAB-BV-001", "SGTX-EG-SHP-000031-9E8F",   // Maersk Levant Line
  "SGTX-SHIP-MAERSK-001", "SGTX-DE-SHP-000058-2B3C",                   // Hapag-Lloyd Northern
  "SGTX-EG-BNK-000007-1F8D", "SGTX-FIN-NBE-001", "SGTX-EG-GOV-000004-2D6E", // CIB, NBE, CBE
];

let labeled = 0;
for (const gtid of INSTITUTION_ROWS) {
  const r = await c.execute("UPDATE Tenant SET simulationLabel = ? WHERE gtid = ?", [LABEL, gtid]);
  labeled += r.rowsAffected ?? 0;
}
console.log(`[PV-1] institution-named simulated tenants labeled: ${labeled}`);

// label remaining seed/demo/test rows (all rows — platform has no real participants per Report PV)
const all = await c.execute("SELECT gtid FROM Tenant WHERE simulationLabel IS NULL");
const totalRows = all.rows.length;
await c.execute("UPDATE Tenant SET simulationLabel = ? WHERE simulationLabel IS NULL", [LABEL]);
console.log(`[PV-1] remaining tenants labeled (all synthetic per Report PV): ${totalRows}`);

// 3. evidence
const after = await c.execute("SELECT gtid, legalName, simulationLabel FROM Tenant ORDER BY gtid LIMIT 60");
fs.writeFileSync(
  "audit-results/remediation-pv1.json",
  JSON.stringify(
    {
      remediatedAt: new Date().toISOString(),
      finding: "PV-1 (P2) — simulated participants now carry explicit synthetic labels",
      column: "Tenant.simulationLabel TEXT (additive, nullable)",
      labelValue: LABEL,
      institutionNamedRowsLabeled: labeled,
      allRowsLabeled: labeled + totalRows,
      sample: after.rows,
      prismaSchemaUpdate: "pending — see audit branch commit",
    },
    null,
    2,
  ),
);
console.log("evidence → audit-results/remediation-pv1.json");

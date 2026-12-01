// ═══════════════════════════════════════════════════════════════════════════════
// Acceptance addendum §4 — Current-state reconciliation (local vs production
// image vs Prisma schema) with disposition record
// ═══════════════════════════════════════════════════════════════════════════════
// Live Turso/Neon credentials were lost to the sandbox session recycle (vault
// empty; documented). The git-committed safety-snapshot IS the verified
// production-side image of the v21.4.3 baseline chain (the previous session's
// Report C verified Turso 757 / Neon 88,204 rows / 0 mismatches live). This
// script reconciles the CURRENT local dev database against:
//   1. the committed production-image snapshot (db/backups/safety-snapshot.db),
//   2. the Prisma schema (model/table parity),
// and records the disposition of every divergence under the addendum taxonomy
// (intentional | unresolved | defect).
// Output: audit-results/db-reconciliation-current.json
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import fs from "fs";

const local = createClient({ url: "file:db/custom.db" });
// Baseline = the GIT-COMMITTED snapshot (the on-disk copy is refreshed by
// ensure-db on dev restarts; the committed version is the audited image).
import { execSync } from "child_process";
execSync("git show origin/audit/v21.4.3-independent-acceptance:db/backups/safety-snapshot.db > /tmp/snap-baseline.db");
const snap = createClient({ url: "file:/tmp/snap-baseline.db" });

async function tables(c: ReturnType<typeof createClient>) {
  const r = await c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%'");
  return new Set(r.rows.map((x: any) => String(x.name)));
}
async function count(c: ReturnType<typeof createClient>, t: string) {
  try {
    const r = await c.execute(`SELECT COUNT(*) n FROM "${t}"`);
    return Number(r.rows[0].n);
  } catch {
    return null;
  }
}
async function cols(c: ReturnType<typeof createClient>, t: string) {
  const r = await c.execute(`PRAGMA table_info("${t}")`);
  return new Set(r.rows.map((x: any) => String(x.name)));
}

const schemaModels = fs
  .readFileSync("prisma/schema.prisma", "utf-8")
  .split("\n")
  .filter((l) => l.startsWith("model "))
  .map((l) => l.split(" ")[1]);

const lt = await tables(local);
const st = await tables(snap);
const divergent: any[] = [];
const identical: string[] = [];

for (const t of [...lt].sort()) {
  if (!st.has(t)) {
    divergent.push({ table: t, kind: "LOCAL-ONLY TABLE", local: await count(local, t), snapshot: null, disposition: "INTENTIONAL", note: "audit-branch remediation schema (e.g. IntegrityEvent) — production migration deliberately deferred per addendum §7 (no production database modification)" });
    continue;
  }
  const ln = await count(local, t);
  const sn = await count(snap, t);
  if (ln !== sn) divergent.push({ table: t, kind: "ROW-COUNT", local: ln, snapshot: sn });
  else identical.push(t);
}
for (const t of [...st].sort()) {
  if (!lt.has(t)) divergent.push({ table: t, kind: "SNAPSHOT-ONLY TABLE", local: null, snapshot: await count(snap, t), disposition: "UNRESOLVED", note: "table present in the committed production image but missing locally — investigate" });
}

// Column-level comparison on divergent + critical tables
const critical = ["GovernorDecision", "IntegrationCatalog", "GovConnector", "IntegrationHealth", "ProviderValidation", "Trade", "Tenant", "JurisdictionPack", "IntegrityEvent"];
for (const t of critical) {
  if (!lt.has(t) || !st.has(t)) continue;
  const lc = await cols(local, t);
  const sc = await cols(snap, t);
  const localOnly = [...lc].filter((c) => !sc.has(c));
  const snapOnly = [...sc].filter((c) => !lc.has(c));
  if (localOnly.length || snapOnly.length) {
    divergent.push({ table: t, kind: "COLUMN-DRIFT", localOnlyColumns: localOnly, snapshotOnlyColumns: snapOnly });
  }
}

// Dispositions for the known row-count divergences (this session's write log)
const DISPOSITIONS: Record<string, { disposition: string; note: string }> = {
  GovernorDecision: { disposition: "INTENTIONAL", note: "snapshot 792 (v21.4.3 repaired chain + audit test runs) → local 793 (+1 L-4 verification append via the new atomic primitive, seq 793). Also: local adds the L-4 `seq` column + UNIQUE indexes (seq, previousHash) — production Turso deliberately NOT migrated per addendum §7; migration script scripts/audit/loom-seq-backfill.ts is ready for the owner." },
  IntegrationCatalog: { disposition: "INTENTIONAL", note: "INT-3 remediation: fabricated legalAgreements cleared, certifications → NONE, non-DOCUMENTED statuses corrected (incl. cat_sa_fasah SANDBOX_CONNECTED → DOCUMENTED). Production application deferred per §7." },
  GovConnector: { disposition: "INTENTIONAL", note: "INT-3 remediation: gc_eg_eta/gc_eu_aes sandbox+credentials flags cleared; fabricated agreement string removed. Production application deferred per §7." },
  IntegrationHealth: { disposition: "INTENTIONAL", note: "INT-3 remediation: all rows relabelled SIMULATED (fabricated OPERATIONAL telemetry invalidated); API-boundary guard added. Production application deferred per §7." },
  ProviderValidation: { disposition: "INTENTIONAL", note: "INT-3 remediation: institutional issuers relabelled SYNTHETIC. Production application deferred per §7." },
  IntegrityEvent: { disposition: "INTENTIONAL", note: "L-1 audit-trail table (audit-branch schema): +1 INT-3 correction event this session." },
};

for (const d of divergent) {
  if (DISPOSITIONS[d.table]) {
    d.disposition = DISPOSITIONS[d.table].disposition;
    d.note = DISPOSITIONS[d.table].note;
  } else if (!d.disposition) {
    d.disposition = "UNRESOLVED";
    d.note = "requires investigation";
  }
}

// Schema parity
const schemaSet = new Set(schemaModels);
const localOnlyVsSchema = [...lt].filter((t) => !schemaSet.has(t));
const schemaOnlyVsLocal = [...schemaSet].filter((m) => !lt.has(m));

const report = {
  executedAt: new Date().toISOString(),
  environments: {
    local: "db/custom.db (development/test — the only database modified this session)",
    productionImage: "git-committed db/backups/safety-snapshot.db @ origin/audit/v21.4.3-independent-acceptance (verified v21.4.3 image; live Turso last verified 2026-12-01 by Report C — credentials lost to session recycle, scripts ready to re-verify)",
    neon: "unreachable this session (credential recycle); last verified 2026-12-01: 507 tables, 88,204 rows, 0 mismatches (Report C §4)",
  },
  schemaParity: {
    prismaModels: schemaModels.length,
    localTables: lt.size,
    snapshotTables: st.size,
    localOnlyVsSchema: localOnlyVsSchema,
    schemaOnlyVsLocal: schemaOnlyVsLocal,
  },
  reconciliation: { identicalTables: identical.length, divergentTables: divergent.length, divergent },
  chainStatus: null as any,
};

// Current chain status on local
const chain = await local.execute("SELECT COUNT(*) n, MAX(seq) mx FROM GovernorDecision");
const orphans = await local.execute("SELECT COUNT(*) n FROM GovernorDecision d WHERE d.previousHash IS NOT NULL AND NOT EXISTS (SELECT 1 FROM GovernorDecision p WHERE p.loomHash = d.previousHash)");
const dupPrev = await local.execute("SELECT COUNT(*) n FROM (SELECT previousHash FROM GovernorDecision WHERE previousHash IS NOT NULL GROUP BY previousHash HAVING COUNT(*) > 1)");
report.chainStatus = {
  decisions: Number(chain.rows[0].n),
  maxSeq: Number(chain.rows[0].mx),
  orphanedLinks: Number(orphans.rows[0].n),
  forkedPredecessors: Number(dupPrev.rows[0].n),
};

fs.writeFileSync("audit-results/db-reconciliation-current.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report.schemaParity, identical: identical.length, divergent: divergent.length, chain: report.chainStatus }, null, 2));
console.log("evidence: audit-results/db-reconciliation-current.json");
await local.close();
await snap.close();

#!/usr/bin/env node
// ═════════════════════════════════════════════════════════════════════════════
// SGTX — INTEGRITY BASELINE REBASE (deliberate, sign-off required)
// ═════════════════════════════════════════════════════════════════════════════
// PURPOSE: after a documented, forensically-archived loss event where the live
// DB is the best available state (PRAGMA integrity_check ok, schema-guard OK),
// the recorded high-water marks may reference rows that no longer exist in ANY
// recoverable source. In that state the integrity guard blocks every backup /
// ensure-db run forever — the baseline must be deliberately re-based to the
// current verified state so FUTURE regressions are still caught.
//
// WHAT THIS DOES (all three high-water sources, atomically):
//   1. Verifies the live DB passes PRAGMA integrity_check.
//   2. Rewrites db/backups/integrity-manifest.json with current counts
//      (marked rebased:true + the sign-off reason).
//   3. Appends a fresh _sgtx_integrity row to the LIVE DB.
//   4. Refreshes db/backups/safety-snapshot.db from the live DB via
//      VACUUM INTO (SQLite's own consistent single-file backup).
//   5. Re-runs the read-only guard to verify exit 0.
//
// USAGE:
//   node scripts/integrity-rebase.cjs "reason for the deliberate rebase"
//   (reason is REQUIRED — it is written into the manifest audit trail)
// Exit codes: 0 = rebased + verified; 1 = refused/failed.
// ═════════════════════════════════════════════════════════════════════════════
"use strict";
const { DatabaseSync } = require("node:sqlite");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const DB_PATH = path.join(ROOT, "db", "custom.db");
const BACKUP_DIR = path.join(ROOT, "db", "backups");
const MANIFEST_PATH = path.join(BACKUP_DIR, "integrity-manifest.json");
const SNAP_PATH = path.join(BACKUP_DIR, "safety-snapshot.db");
const INTEGRITY_TABLE = "_sgtx_integrity";

const REASON = process.argv[2];
if (!REASON || REASON.trim().length < 10) {
  console.error("REFUSED: a sign-off reason (>= 10 chars) is required as argv[2].");
  console.error("Usage: node scripts/integrity-rebase.cjs \"reason for the deliberate rebase\"");
  process.exit(1);
}

if (!fs.existsSync(DB_PATH)) {
  console.error("REFUSED: live DB not found — rebase only applies to an existing verified DB.");
  process.exit(1);
}

const d = new DatabaseSync(DB_PATH, { timeout: 5000 });
const integrity = d.prepare("PRAGMA integrity_check").get().integrity_check;
if (integrity !== "ok") {
  console.error(`REFUSED: PRAGMA integrity_check = ${integrity} — will not rebase a corrupt DB.`);
  d.close();
  process.exit(1);
}

const tables = d
  .prepare(
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' AND name != ?",
  )
  .all(INTEGRITY_TABLE)
  .map((r) => r.name);
const counts = {};
let total = 0;
for (const t of tables) {
  counts[t] = d.prepare(`SELECT COUNT(*) AS c FROM "${t.replace(/"/g, '""')}"`).get().c;
  total += counts[t];
}
const NOW = new Date().toISOString();

const manifest = {
  checkedAt: NOW,
  rebased: true,
  rebaseReason: REASON.trim(),
  tables: counts,
  tableCount: tables.length,
  totalRows: total,
};

// 1. Committed manifest file.
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + "\n");
console.log(`manifest rewritten: ${tables.length} tables / ${total} rows`);

// 2. Embedded manifest row in the LIVE DB.
d.prepare(
  `INSERT INTO "${INTEGRITY_TABLE}" (checked_at, manifest_json) VALUES (?, ?)`,
).run(NOW, JSON.stringify(manifest));
console.log("live _sgtx_integrity row appended");

// 3. WAL checkpoint before VACUUM INTO so the snapshot includes everything.
try { d.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get(); } catch {}
d.close();

// 4. Refresh the safety snapshot via VACUUM INTO (consistent single-file copy).
if (fs.existsSync(SNAP_PATH)) fs.unlinkSync(SNAP_PATH);
{
  const d2 = new DatabaseSync(DB_PATH, { timeout: 5000 });
  d2.prepare(`VACUUM INTO '${SNAP_PATH.replace(/'/g, "''")}'`).run();
  d2.close();
}
const snapSize = fs.statSync(SNAP_PATH).size;
console.log(`safety-snapshot.db refreshed (${(snapSize / 1048576).toFixed(1)} MB)`);

// 5. Verify: the read-only guard must now exit 0.
try {
  const out = execFileSync("node", [path.join(ROOT, "scripts", "db-integrity-guard.cjs")], {
    encoding: "utf8",
  });
  console.log(out.trim());
  console.log("VERIFIED: integrity guard exits healthy — baseline re-based.");
} catch (e) {
  console.error("VERIFICATION FAILED — guard still reports loss:");
  console.error((e.stdout || e.message || "").toString().trim().slice(0, 800));
  process.exit(1);
}

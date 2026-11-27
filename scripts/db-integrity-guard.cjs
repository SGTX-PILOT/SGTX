#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — DB INTEGRITY GUARD (root-cause fix, 2026-11-11)
// ═══════════════════════════════════════════════════════════════════════════════
// WHY THIS EXISTS (root cause analysis, COO/CTO/PM audit 2026-11-11):
//   The sandbox recycles the working tree at session boundaries. db/custom.db is
//   gitignored → wiped → ensure-db.sh restores from db/backups/safety-snapshot.db.
//   Rows written AFTER the last snapshot refresh were silently lost (observed:
//   the 2026-11-10 session-3 HTTP-audit rows DN-20261110-33039 / RFQ-20261110-78344
//   existed only in the wiped working tree). The restore is not the bug — the bug
//   is that NOTHING bounded or even NOTICED the loss window.
//
// WHAT THIS GUARD DOES (three layers):
//   1. HIGH-WATER MANIFEST — per-table row counts are recorded durably:
//      • inside the DB itself (`_sgtx_integrity` table — survives recycles via
//        the committed safety snapshot), and
//      • in db/backups/integrity-manifest.json (committed with the snapshot by
//        the normal backup flow). High-water counts NEVER decrease.
//   2. LOSS DETECTION — on every run: if a live table is MISSING, or any table's
//      row count is BELOW its recorded high-water, this is data loss. The guard:
//      • writes a forensic loss report to db/backups/loss-reports/LOSS-<ts>.json
//      • archives the shrunken DB copy alongside the report (evidence, never
//        overwritten), and
//      • exits with code 2 so callers CANNOT continue silently.
//   3. BOUNDED WINDOW — when wired into the watchdog loop (every refresh interval)
//      the maximum silent data-loss window is the interval, not "since the last
//      session boundary".
//
// USAGE:
//   node scripts/db-integrity-guard.cjs [--update]   # check (read-only)
//   node scripts/db-integrity-guard.cjs --update     # check + advance high-water
//   Exit codes: 0 = healthy/advanced; 2 = LOSS DETECTED; 3 = guard error.
// ═══════════════════════════════════════════════════════════════════════════════
"use strict";
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const DB_PATH = path.join(ROOT, "db", "custom.db");
const BACKUP_DIR = path.join(ROOT, "db", "backups");
const MANIFEST_PATH = path.join(BACKUP_DIR, "integrity-manifest.json");
const LOSS_DIR = path.join(BACKUP_DIR, "loss-reports");
const INTEGRITY_TABLE = "_sgtx_integrity";

const UPDATE = process.argv.includes("--update");
const NOW = new Date().toISOString();

function openDb(p, readOnly) {
  // timeout = busy-timeout ms; the guard may run while the dev server holds
  // the DB (watchdog loop) — SQLITE_BUSY must not abort the guard.
  try { return new DatabaseSync(p, { timeout: 5000 }); }
  catch { return new DatabaseSync(p); }
}

function stats(dbPath) {
  const d = openDb(dbPath);
  const tables = d
    .prepare(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' AND name != ?",
    )
    .all(INTEGRITY_TABLE)
    .map((r) => r.name);
  const counts = {};
  for (const t of tables) {
    try {
      counts[t] = d.prepare(`SELECT COUNT(*) AS c FROM "${t.replace(/"/g, '""')}"`).get().c;
    } catch {
      counts[t] = -1;
    }
  }
  const integrity = d.prepare("PRAGMA integrity_check").get().integrity_check;
  let embedded = null;
  try {
    const row = d.prepare(`SELECT manifest_json FROM "${INTEGRITY_TABLE}" ORDER BY checked_at DESC LIMIT 1`).get();
    if (row) embedded = JSON.parse(row.manifest_json);
  } catch {}
  d.close();
  return { integrity, tables: counts, embedded };
}

function loadHighWater() {
  const sources = [];
  if (fs.existsSync(MANIFEST_PATH)) {
    try { sources.push(JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"))); } catch {}
  }
  return sources;
}

function main() {
  if (!fs.existsSync(DB_PATH)) {
    // Nothing to check — ensure-db.sh will restore. Not a loss event by itself
    // (a wiped DB leaves no evidence); the watchdog refresh bounds that window.
    console.log("[integrity-guard] db/custom.db absent — nothing to check (restore will follow).");
    return 0;
  }
  const live = stats(DB_PATH);
  if (live.integrity !== "ok") {
    console.log(`[integrity-guard] ✗ PRAGMA integrity_check = ${live.integrity} — DB CORRUPT`);
    return 2;
  }

  const candidates = loadHighWater();
  if (live.embedded) candidates.push(live.embedded);
  // Also accept the committed snapshot as a high-water source (it carries its own
  // embedded manifest after the first --update run post-restore).
  const snapPath = path.join(BACKUP_DIR, "safety-snapshot.db");
  if (fs.existsSync(snapPath)) {
    try { const s = stats(snapPath); if (s.embedded) candidates.push(s.embedded); } catch {}
  }

  // Merge high-water: per-table MAX across candidates.
  const highWater = {};
  let hwTotal = 0;
  for (const c of candidates) {
    for (const [t, n] of Object.entries(c.tables || {})) {
      if (typeof n === "number" && n >= 0) {
        if ((highWater[t] ?? -1) < n) highWater[t] = n;
      }
    }
  }
  for (const n of Object.values(highWater)) hwTotal += n;

  // ── LOSS DETECTION ───────────────────────────────────────────────────────────
  const missingTables = Object.keys(highWater).filter((t) => !(t in live.tables));
  const shrunkTables = Object.keys(highWater).filter(
    (t) => t in live.tables && live.tables[t] >= 0 && live.tables[t] < highWater[t],
  );
  if (missingTables.length || shrunkTables.length) {
    fs.mkdirSync(LOSS_DIR, { recursive: true });
    const stamp = NOW.replace(/[:.]/g, "-");
    const report = {
      detectedAt: NOW,
      db: DB_PATH,
      integrityCheck: live.integrity,
      missingTables: missingTables.map((t) => ({ table: t, highWaterRows: highWater[t] })),
      shrunkTables: shrunkTables.map((t) => ({ table: t, highWaterRows: highWater[t], liveRows: live.tables[t] })),
      highWaterTotal: hwTotal,
      liveTotal: Object.values(live.tables).reduce((a, b) => a + (b > 0 ? b : 0), 0),
      action: "LOSS REPORT + forensic archive written; restore must NOT proceed silently. Investigate loss-reports/ before any restore.",
    };
    const reportPath = path.join(LOSS_DIR, `LOSS-${stamp}.json`);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    const archivePath = path.join(LOSS_DIR, `forensic-${stamp}.db`);
    fs.copyFileSync(DB_PATH, archivePath);
    console.log(`[integrity-guard] ✗✗ DATA LOSS DETECTED — ${missingTables.length} table(s) missing, ${shrunkTables.length} table(s) shrunk below high-water.`);
    console.log(`[integrity-guard]   loss report : ${reportPath}`);
    console.log(`[integrity-guard]   forensic db : ${archivePath}`);
    // ── RETENTION (root-cause fix for disk-flood): keep only the newest 5
    // reports + forensic archives. The recurring sandbox recycle previously
    // generated 100s of forensic-*.db copies (~12-19MB each → 3.9G+) on every
    // dev-server restart, repeatedly filling the 9.9G disk and killing
    // node_modules (MODULE_NOT_FOUND) mid-session. ──────────────────────────
    try {
      const all = fs.readdirSync(LOSS_DIR).filter((f) => f.startsWith("LOSS-") || f.startsWith("forensic-"));
      const stamps = [...new Set(all.map((f) => f.replace(/^(LOSS-|forensic-)/, "").replace(/\.json$|\.db$/, "")))].sort().reverse();
      const keep = new Set(stamps.slice(0, 5));
      for (const f of all) {
        const s = f.replace(/^(LOSS-|forensic-)/, "").replace(/\.json$|\.db$/, "");
        if (!keep.has(s)) { try { fs.unlinkSync(path.join(LOSS_DIR, f)); } catch {} }
      }
    } catch {}
    if (shrunkTables.length) {
      console.log(`[integrity-guard]   shrunk: ${shrunkTables.slice(0, 8).map((t) => `${t} ${highWater[t]}→${live.tables[t]}`).join(", ")}${shrunkTables.length > 8 ? " …" : ""}`);
    }
    return 2;
  }

  // ── HEALTHY — optionally advance the high-water manifest ────────────────────
  const liveTotal = Object.values(live.tables).reduce((a, b) => a + (b > 0 ? b : 0), 0);
  if (UPDATE) {
    // Advance: per-table max (never decreases).
    const nextTables = { ...highWater };
    for (const [t, n] of Object.entries(live.tables)) {
      if (n >= 0 && (nextTables[t] ?? -1) < n) nextTables[t] = n;
    }
    const manifest = { checkedAt: NOW, tables: nextTables, total: Object.values(nextTables).reduce((a, b) => a + b, 0) };
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
    // Embed inside the DB (survives recycle via snapshot restore).
    const d = openDb(DB_PATH);
    d.exec(`CREATE TABLE IF NOT EXISTS "${INTEGRITY_TABLE}" (checked_at TEXT NOT NULL, manifest_json TEXT NOT NULL)`);
    d.prepare(`INSERT INTO "${INTEGRITY_TABLE}" (checked_at, manifest_json) VALUES (?, ?)`).run(NOW, JSON.stringify(manifest));
    // Cap embedded history at the newest 20 rows so the guard's own bookkeeping
    // can never bloat the DB (and never trips ensure-db's grown-check).
    try {
      d.prepare(`DELETE FROM "${INTEGRITY_TABLE}" WHERE checked_at NOT IN (SELECT checked_at FROM "${INTEGRITY_TABLE}" ORDER BY checked_at DESC LIMIT 20)`).run();
    } catch {}
    d.close();
    const grew = liveTotal > hwTotal;
    console.log(`[integrity-guard] ✓ healthy (integrity ok, ${Object.keys(live.tables).length} tables, ${liveTotal} rows${grew ? `, high-water advanced ${hwTotal} → ${manifest.total}` : ""}) — manifest updated${fs.existsSync(snapPath) ? "" : " (no snapshot yet)"}.`);
  } else {
    console.log(`[integrity-guard] ✓ healthy (integrity ok, ${Object.keys(live.tables).length} tables, ${liveTotal} rows; high-water ${hwTotal}).`);
  }
  return 0;
}

try {
  process.exit(main());
} catch (e) {
  console.error(`[integrity-guard] guard error: ${e && e.message}`);
  process.exit(3);
}

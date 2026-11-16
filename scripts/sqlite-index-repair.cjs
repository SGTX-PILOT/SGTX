#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — SQLITE UNIQUE-INDEX REPAIR (session-12, post-rebase snapshot drift)
// ═══════════════════════════════════════════════════════════════════════════════
// ROOT CAUSE: the remote safety-snapshot (restored after the rebase) lost the
// UNIQUE indexes that FKs depend on (observed: Tenant.gtid, CountryData.
// countryCode, CountryRegulatoryProfile.…) — every Prisma FK insert into those
// children failed with "foreign key mismatch" (live-caught by the scenario
// suite: trade-request, distressed/declare, disputes/file 500s).
// FIX: parse prisma/schema.prisma, and for every @unique scalar field and every
// @@unique([...]) compound, ensure the corresponding unique index exists on the
// live SQLite DB (Prisma naming: <Table>_<fields>_key). Missing → CREATE.
// Duplicate values would block a create — reported, never forced.
// ═══════════════════════════════════════════════════════════════════════════════
"use strict";
const { DatabaseSync } = require("node:sqlite");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const SCHEMA = fs.readFileSync(path.join(ROOT, "prisma/schema.prisma"), "utf8");
const DB = path.join(ROOT, "db/custom.db");

// Parse models → unique field sets.
function parseModels(src) {
  const models = {};
  const lines = src.split("\n");
  let cur = null;
  let depth = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (/^model\s+([A-Za-z0-9_]+)\s*\{/.test(line) && cur === null) {
      cur = RegExp.$1 || line.match(/^model\s+([A-Za-z0-9_]+)/)[1];
      models[cur] = { uniques: [], compounds: [] };
      depth = 1;
      continue;
    }
    if (cur !== null) {
      depth += (line.match(/\{/g) || []).length;
      depth -= (line.match(/\}/g) || []).length;
      if (depth <= 0) { cur = null; continue; }
      // @@map("ActualTable") — SQLite table name differs from model name.
      const mapm = line.match(/^@@map\("([^"]+)"\)/);
      if (mapm) models[cur].table = mapm[1];
      // scalar field: name Type @unique
      const fm = line.match(/^([A-Za-z0-9_]+)\s+\w+[\s\S]*@unique/);
      if (fm && !line.startsWith("@@")) models[cur].uniques.push(fm[1]);
      // compound: @@unique([a, b])
      const cm = line.match(/^@@unique\(\[([^\]]+)\]/);
      if (cm) models[cur].compounds.push(cm[1].split(",").map((s) => s.trim()));
    }
  }
  return models;
}

function main() {
  const models = parseModels(SCHEMA);
  const d = new DatabaseSync(DB, { timeout: 5000 });
  const tables = new Set(
    d.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((r) => r.name),
  );
  let created = 0;
  const skipped = [];
  const dupBlocked = [];
  for (const [model, def] of Object.entries(models)) {
    const table = def.table || model;
    if (!tables.has(table)) continue;
    const groups = [
      ...def.uniques.map((f) => [f]),
      ...def.compounds,
    ];
    for (const fields of groups) {
      const idxName = `${table}_${fields.join("_")}_key`;
      const exists = d
        .prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name = ?")
        .get(idxName);
      if (exists) continue;
      // Check for duplicate values that would block the unique index.
      const cols = fields.map((f) => `"${f}"`).join(", ");
      let dup = null;
      try {
        // Row-value tuples misfire on some builds — use plain AND null-checks.
        const notNull = fields.map((f) => `"${f}" IS NOT NULL`).join(" AND ");
        dup = d
          .prepare(
            `SELECT ${cols} FROM "${table}" WHERE ${notNull} GROUP BY ${cols} HAVING COUNT(*) > 1 LIMIT 1`,
          )
          .get();
      } catch (e) {
        skipped.push(`${table}.${fields.join("+")} (column missing: ${e.message})`);
        continue;
      }
      if (dup) {
        dupBlocked.push(`${table}.${fields.join("+")}`);
        continue;
      }
      try {
        d.exec(`CREATE UNIQUE INDEX IF NOT EXISTS "${idxName}" ON "${table}"(${cols})`);
        created++;
      } catch (e) {
        skipped.push(`${table}.${fields.join("+")} (${e.message})`);
      }
    }
  }
  console.log(`[index-repair] models scanned: ${Object.keys(models).length}`);
  console.log(`[index-repair] unique indexes created: ${created}`);
  if (dupBlocked.length) {
    console.log(`[index-repair] BLOCKED by duplicate values (needs dedupe first):`);
    dupBlocked.slice(0, 20).forEach((x) => console.log("  " + x));
  }
  if (skipped.length) {
    console.log(`[index-repair] skipped (column drift): ${skipped.length}`);
    skipped.slice(0, 10).forEach((x) => console.log("  " + x));
  }
  d.close();
}
main();

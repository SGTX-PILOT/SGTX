// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — IN-PROCESS SCHEMA GUARD (root-cause: partial-deletion detection)
// ═══════════════════════════════════════════════════════════════════════════════
// Diffs every Prisma model name against actual SQLite tables. Called at boot
// (instrumentation.ts) and by the HTTP monitoring endpoint. No subprocess
// spawn — pure in-process libsql + fs read, ~50ms cold.
//
// Returns { ok, missing[], extra[], expectedCount, actualCount, integrity }.
// ok=false when any Prisma model lacks a SQLite table (partial deletion).
// ═══════════════════════════════════════════════════════════════════════════════
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@libsql/client";

const SCHEMA_PATH =
  process.env.SGTX_SCHEMA_PATH || "/home/z/my-project/prisma/schema.prisma";
const DB_PATH =
  process.env.DATABASE_URL?.replace(/^file:/, "") ||
  "/home/z/my-project/db/custom.db";

export type SchemaGuardResult = {
  ok: boolean;
  schemaPath: string;
  dbPath: string;
  expectedCount: number;
  actualCount: number;
  missingCount: number;
  extraCount: number;
  missing: string[];
  extra: string[];
  // ── INDEX-DRIFT (2026-11-21 incident hardening) ────────────────────────────
  // Every `field @unique` / `@@unique([...])` in the Prisma schema must exist as
  // a `{Model}_{fields}_key` UNIQUE index in SQLite. A missing unique index breaks
  // FK parent keys (foreign key mismatch) and duplicate-row protection. Detected
  // after the 2026-11-19 snapshot refresh rebuilt the DB table-DDL-only.
  expectedUniqueIndexes: string[];
  missingIndexes: string[];
  actualIndexCount: number;
  integrity: string;
  totalRows: number;
  durationMs: number;
};

function extractExpectedModels(schemaText: string): Set<string> {
  const tables = new Set<string>();
  // Match `model Name {` and capture the block body up to the closing `}`.
  // Handles @@map("tablename") directives where a model maps to a differently-
  // named table. Returns TABLE names (not model names) for direct comparison.
  const blockRe = /^[ \t]*model[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\{([\s\S]*?)\n\}/gm;
  let m;
  while ((m = blockRe.exec(schemaText)) !== null) {
    const modelName = m[1];
    const body = m[2];
    const mapMatch = body.match(/@@map\(\s*["']([^"']+)["']\s*\)/);
    if (mapMatch) {
      tables.add(mapMatch[1]); // model maps to a differently-named table
    } else {
      tables.add(modelName); // default: table name == model name
    }
  }
  return tables;
}

/**
 * Extract expected UNIQUE index names from the Prisma schema.
 * Prisma physical naming: single-field `@unique` → "{Model}_{field}_key";
 * composite `@@unique([a, b])` → "{Model}_a_b_key". Fields with an explicit
 * map ("@unique(map: …)") are skipped — custom physical names can't be derived.
 */
function extractExpectedUniqueIndexes(schemaText: string): Set<string> {
  const names = new Set<string>();
  const blockRe = /^[ \t]*model[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\{([\s\S]*?)\n\}/gm;
  let m;
  while ((m = blockRe.exec(schemaText)) !== null) {
    const model = m[1];
    const body = m[2];
    // Single-field uniques: `  gtid String @unique`
    const fieldRe = /^[ \t]*(\w+)[ \t]+\w+[^\n]*@unique(?![\w(])/gm;
    let fm;
    while ((fm = fieldRe.exec(body)) !== null) {
      // Skip explicit map variants
      const line = fm[0];
      if (/@unique\s*\(\s*map\s*:/i.test(line)) continue;
      names.add(`${model}_${fm[1]}_key`);
    }
    // Composite uniques: `@@unique([a, b])`
    const compRe = /@@unique\(\s*\[([^\]]+)\]/g;
    let cm;
    while ((cm = compRe.exec(body)) !== null) {
      const fields = cm[1]
        .split(",")
        .map((s) => s.trim().split(/\s+/)[0])
        .filter((s) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s));
      if (fields.length > 0) {
        names.add(`${model}_${fields.join("_")}_key`);
      }
    }
  }
  return names;
}

/**
 * Run the schema guard in-process. Never throws — returns ok:false on error.
 * Safe to call at boot (instrumentation) and per-request (HTTP endpoint).
 */
export async function runSchemaGuard(): Promise<SchemaGuardResult> {
  const t0 = Date.now();
  const base: Pick<SchemaGuardResult, "schemaPath" | "dbPath"> = {
    schemaPath: SCHEMA_PATH,
    dbPath: DB_PATH,
  };
  const indexBase = {
    expectedUniqueIndexes: [] as string[],
    missingIndexes: [] as string[],
    actualIndexCount: 0,
  };

  try {
    if (!existsSync(/*turbopackIgnore: true*/ SCHEMA_PATH)) {
      return {
        ...base,
        ...indexBase,
        ok: false,
        expectedCount: 0,
        actualCount: 0,
        missingCount: 0,
        extraCount: 0,
        missing: [],
        extra: [],
        integrity: "schema-file-missing",
        totalRows: 0,
        durationMs: Date.now() - t0,
      };
    }
    if (!existsSync(/*turbopackIgnore: true*/ DB_PATH)) {
      return {
        ...base,
        ...indexBase,
        ok: false,
        expectedCount: 0,
        actualCount: 0,
        missingCount: 0,
        extraCount: 0,
        missing: [],
        extra: [],
        integrity: "db-file-missing",
        totalRows: 0,
        durationMs: Date.now() - t0,
      };
    }

    const schemaText = readFileSync(/*turbopackIgnore: true*/ SCHEMA_PATH, "utf-8");
    const expected = extractExpectedModels(schemaText);
    const expectedUniqueIndexes = extractExpectedUniqueIndexes(schemaText);

    const client = createClient({ url: `file:${DB_PATH}` });
    try {
      const tablesRes = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' ORDER BY name"
      );
      const actual = new Set(tablesRes.rows.map((r) => String(r.name)));

      // ── INDEX-DRIFT CHECK ──────────────────────────────────────────────
      const indexesRes = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='index'"
      );
      const actualIndexNames = new Set(indexesRes.rows.map((r) => String(r.name)));
      const missingIndexes = [...expectedUniqueIndexes]
        .filter((n) => !actualIndexNames.has(n))
        .sort();

      let totalRows = 0;
      for (const r of tablesRes.rows) {
        const t = String(r.name);
        try {
          const c = await client.execute(`SELECT COUNT(*) AS n FROM "${t}"`);
          totalRows += Number(c.rows[0].n);
        } catch {
          // unreadable table — skip
        }
      }

      let integrity = "unknown";
      try {
        const ir = await client.execute("PRAGMA integrity_check");
        integrity = ir.rows.map((r) => String(Object.values(r)[0])).join("");
      } catch {}

      const missing = [...expected].filter((m) => !actual.has(m)).sort();
      const extra = [...actual].filter((t) => !expected.has(t)).sort();

      return {
        ...base,
        ...indexBase,
        expectedUniqueIndexes: [...expectedUniqueIndexes].sort(),
        missingIndexes,
        actualIndexCount: actualIndexNames.size,
        ok:
          missing.length === 0 &&
          missingIndexes.length === 0 &&
          integrity === "ok",
        expectedCount: expected.size,
        actualCount: actual.size,
        missingCount: missing.length,
        extraCount: extra.length,
        missing,
        extra,
        integrity,
        totalRows,
        durationMs: Date.now() - t0,
      };
    } finally {
      client.close();
    }
  } catch (e) {
    return {
      ...base,
      ...indexBase,
      ok: false,
      expectedCount: 0,
      actualCount: 0,
      missingCount: 0,
      extraCount: 0,
      missing: [],
      extra: [],
      integrity: `error: ${(e as Error).message}`,
      totalRows: 0,
      durationMs: Date.now() - t0,
    };
  }
}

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
 * Run the schema guard in-process. Never throws — returns ok:false on error.
 * Safe to call at boot (instrumentation) and per-request (HTTP endpoint).
 */
export async function runSchemaGuard(): Promise<SchemaGuardResult> {
  const t0 = Date.now();
  const base: Pick<SchemaGuardResult, "schemaPath" | "dbPath"> = {
    schemaPath: SCHEMA_PATH,
    dbPath: DB_PATH,
  };

  try {
    if (!existsSync(/*turbopackIgnore: true*/ SCHEMA_PATH)) {
      return {
        ...base,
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

    const client = createClient({ url: `file:${DB_PATH}` });
    try {
      const tablesRes = await client.execute(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' ORDER BY name"
      );
      const actual = new Set(tablesRes.rows.map((r) => String(r.name)));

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
        ok: missing.length === 0 && integrity === "ok",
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

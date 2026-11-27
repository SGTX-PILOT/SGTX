// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — SCHEMA GUARD (root-cause prevention of partial-DB deletion)
// ═══════════════════════════════════════════════════════════════════════════════
// PROBLEM (owner directive 2026-11-11, "be sure nothing has been removed or
//   deleted and fix from root cause never to happen again"):
//   The existing ensure-db.sh + db-hydrate.ts only check that the Tenant
//   sentinel table exists and has rows > 0. They CANNOT detect PARTIAL
//   deletion — e.g. a buggy migration or patrol script that drops
//   `UniversalShipmentTrackingNumber` while leaving every other table intact.
//   The app would keep serving against a silently-truncated schema, exactly
//   the "data appears lost" incident class the owner wants eliminated.
//
// FIX (root-cause): this script is the SINGLE source of truth for schema
//   completeness. It reads the canonical Prisma schema (prisma/schema.prisma),
//   extracts every `model X {` name, queries the live SQLite for actual
//   tables, and FAILS HARD on any diff:
//     - MISSING_TABLE   : a Prisma model with no corresponding SQLite table
//                         → critical, would cause runtime "no such table".
//     - EXTRA_TABLE     : a SQLite table with no corresponding Prisma model
//                         → informational (legacy/orphan), logged not fatal.
//   Exit 0 = schema complete; exit 1 = MISSING_TABLE detected.
//
// USAGE (idempotent, safe to run any time):
//   bun run scripts/schema-guard.mjs                 # check db/custom.db
//   bun run scripts/schema-guard.mjs --db path/to.db # check arbitrary file
//   bun run scripts/schema-guard.mjs --quiet         # suppress OK banner
//   bun run scripts/schema-guard.mjs --json          # machine-readable output
//
// WIRED INTO:
//   - scripts/ensure-db.sh  (runs after every restore, before returning OK)
//   - src/instrumentation.ts (runs at boot via autoHydrateIfEmpty post-check)
//   - recommended: pre-push git hook + nightly patrol
//
// NON-FATAL to the dev server when called from instrumentation (errors are
//   logged loudly but swallowed so the server still boots — the ensure-db.sh
//   path is the hard gate).
// ═══════════════════════════════════════════════════════════════════════════════
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@libsql/client";

const PROJECT_DIR = "/home/z/my-project";
const SCHEMA_PATH = `${PROJECT_DIR}/prisma/schema.prisma`;
const DEFAULT_DB = `${PROJECT_DIR}/db/custom.db`;

// CLI parsing
const args = process.argv.slice(2);
const dbFlagIdx = args.indexOf("--db");
const DB_PATH = dbFlagIdx >= 0 ? args[dbFlagIdx + 1] : DEFAULT_DB;
const QUIET = args.includes("--quiet");
const JSON_OUT = args.includes("--json");

// ── 1. Extract expected model names from prisma/schema.prisma ──────────────────
// Extract expected table names from prisma/schema.prisma. Handles @@map
// directives (a model may map to a differently-named table). Returns a Set
// of TABLE names (not model names) for direct comparison with SQLite tables.
function extractExpectedModels(schemaText) {
  const tables = new Set();
  // Match `model Name {` and capture the model name + the block body up to the
  // closing `}`. Prisma model blocks are brace-delimited.
  const blockRe = /^[ \t]*model[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*\{([\s\S]*?)\n\}/gm;
  let m;
  while ((m = blockRe.exec(schemaText)) !== null) {
    const modelName = m[1];
    const body = m[2];
    // Check for @@map("tablename") directive in the block body
    const mapMatch = body.match(/@@map\(\s*["']([^"']+)["']\s*\)/);
    if (mapMatch) {
      // Model maps to a differently-named table
      tables.add(mapMatch[1]);
    } else {
      // Default: table name == model name
      tables.add(modelName);
    }
  }
  return tables;
}

// ── 2. Query actual SQLite tables ─────────────────────────────────────────────
async function getActualTables(dbPath) {
  const client = createClient({ url: `file:${dbPath}` });
  try {
    const res = await client.execute(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_prisma_%' ORDER BY name"
    );
    const tables = new Set(res.rows.map((r) => String(r.name)));
    // Also fetch row counts for the report (cheap, informative)
    const counts = {};
    for (const r of res.rows) {
      const t = String(r.name);
      try {
        const c = await client.execute(`SELECT COUNT(*) AS n FROM "${t}"`);
        counts[t] = Number(c.rows[0].n);
      } catch {
        counts[t] = -1; // unreadable
      }
    }
    return { tables, counts };
  } finally {
    client.close();
  }
}

// ── 3. Integrity check ────────────────────────────────────────────────────────
async function integrityCheck(dbPath) {
  const client = createClient({ url: `file:${dbPath}` });
  try {
    const r = await client.execute("PRAGMA integrity_check");
    return r.rows.map((x) => String(Object.values(x)[0])).join("");
  } finally {
    client.close();
  }
}

// ── MAIN ──────────────────────────────────────────────────────────────────────
async function main() {
  const errors = [];
  const warnings = [];

  // Schema file must exist
  if (!existsSync(SCHEMA_PATH)) {
    errors.push(`SCHEMA_MISSING: ${SCHEMA_PATH} not found`);
    return finish(errors, warnings);
  }

  // DB file must exist
  if (!existsSync(DB_PATH)) {
    errors.push(`DB_MISSING: ${DB_PATH} not found — run scripts/ensure-db.sh first`);
    return finish(errors, warnings);
  }

  // Parse expected models
  const schemaText = readFileSync(SCHEMA_PATH, "utf-8");
  const expected = extractExpectedModels(schemaText);
  if (expected.size === 0) {
    errors.push("SCHEMA_PARSE_FAILED: 0 models extracted from prisma/schema.prisma");
    return finish(errors, warnings);
  }

  // Query actual tables
  let actual, counts;
  try {
    ({ tables: actual, counts } = await getActualTables(DB_PATH));
  } catch (e) {
    errors.push(`DB_UNREADABLE: ${(e).message}`);
    return finish(errors, warnings);
  }

  // Integrity check
  let integrity = "unknown";
  try {
    integrity = await integrityCheck(DB_PATH);
  } catch (e) {
    warnings.push(`integrity_check failed: ${(e).message}`);
  }

  // Diff
  const missing = [...expected].filter((m) => !actual.has(m)).sort();
  const extra = [...actual].filter((t) => !expected.has(t)).sort();

  if (missing.length > 0) {
    errors.push(
      `MISSING_TABLE: ${missing.length} Prisma model(s) have no SQLite table → ${missing.join(", ")}`
    );
  }
  if (extra.length > 0) {
    warnings.push(
      `EXTRA_TABLE: ${extra.length} SQLite table(s) have no Prisma model (legacy/orphan, non-fatal) → ${extra.join(", ")}`
    );
  }

  // Build report
  const report = {
    schemaPath: SCHEMA_PATH,
    dbPath: DB_PATH,
    expectedCount: expected.size,
    actualCount: actual.size,
    missingCount: missing.length,
    extraCount: extra.length,
    missing,
    extra,
    integrity,
    totalRows: Object.values(counts).reduce((a, b) => a + (b > 0 ? b : 0), 0),
    emptyTables: Object.entries(counts).filter(([, n]) => n === 0).map(([t]) => t),
    timestamp: new Date().toISOString(),
  };

  if (JSON_OUT) {
    console.log(JSON.stringify(report, null, 2));
  } else if (!QUIET || errors.length > 0) {
    const status = errors.length === 0 ? "OK" : "FAIL";
    console.warn(
      `[schema-guard] ${status}: expected=${report.expectedCount} actual=${report.actualCount} ` +
        `missing=${report.missingCount} extra=${report.extraCount} integrity=${report.integrity} ` +
        `totalRows=${report.totalRows} emptyTables=${report.emptyTables.length}`
    );
    if (missing.length > 0) {
      console.warn(`[schema-guard] MISSING TABLES (critical): ${missing.join(", ")}`);
    }
    if (extra.length > 0) {
      console.warn(`[schema-guard] EXTRA TABLES (informational): ${extra.join(", ")}`);
    }
  }

  return finish(errors, warnings, report);
}

function finish(errors, warnings, report) {
  const code = errors.length === 0 ? 0 : 1;
  if (errors.length > 0) {
    for (const e of errors) console.error(`[schema-guard] ERROR: ${e}`);
  }
  if (warnings.length > 0) {
    for (const w of warnings) console.warn(`[schema-guard] WARN: ${w}`);
  }
  process.exit(code);
}

main().catch((e) => {
  console.error(`[schema-guard] FATAL: ${e.message}`);
  process.exit(1);
});

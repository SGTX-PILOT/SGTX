/**
 * SGTX — Turso cloud schema sync (ADDITIVE ONLY, guarded).
 * ===========================================================================
 * Purpose: bring the production Turso DB (libsql://sgtx-fortleem...) up to
 * the current Prisma schema by applying ONLY the CREATE TABLE / CREATE INDEX
 * statements for tables that are MISSING in Turso. Existing tables, their
 * data, and extra tables are NEVER touched — no DROP, no ALTER, no data
 * writes. This is the cloud-side analogue of scripts/db-push-guard.sh's
 * "adding models is always allowed" policy.
 *
 * Usage:
 *   TURSO_AUTH_TOKEN=<token> bun run scripts/turso-sync-schema.ts [--dry-run]
 *
 * Method:
 *   1. Generate the full from-empty DDL via `prisma migrate diff --from-empty
 *      --to-schema prisma/schema.prisma --script` (Prisma 7 has no
 *      --from-url diff, so we derive the additive delta ourselves).
 *   2. Introspect Turso sqlite_master (read-only) for existing table names.
 *   3. Emit only CREATE statements whose table is missing in Turso.
 *   4. Apply via executeBatch in chunks; verify final counts.
 * ===========================================================================
 */
import { createClient } from "@libsql/client";
import { execSync } from "node:child_process";

const TOKEN = process.env.TURSO_AUTH_TOKEN;
const HOST = process.env.TURSO_HOST || "sgtx-fortleem.aws-us-east-1.turso.io";
const DRY = process.argv.includes("--dry-run");

if (!TOKEN) {
  console.error("TURSO_AUTH_TOKEN env var required");
  process.exit(2);
}

// ── 1. Generate from-empty DDL from the current schema ──
const ddl = execSync(
  "bunx prisma migrate diff --from-empty --to-schema prisma/schema.prisma --script",
  { cwd: process.cwd(), encoding: "utf-8", stdio: ["ignore", "pipe", "pipe"] },
);

// ── 2. Parse CREATE TABLE + CREATE INDEX statements ──
const tableStmts = new Map<string, string>(); // tableName -> full statement
const indexStmts: Array<{ index: string; table: string; stmt: string }> = [];

const tableRe = /^CREATE TABLE "([^"]+)" \(([\s\S]*?)\);$/gm;
let m: RegExpExecArray | null;
while ((m = tableRe.exec(ddl)) !== null) {
  tableStmts.set(m[1], m[0]);
}
const indexRe = /^(CREATE (?:UNIQUE )?INDEX) "([^"]+)" ON "([^"]+)".*;$/gm;
while ((m = indexRe.exec(ddl)) !== null) {
  indexStmts.push({ index: m[2], table: m[3], stmt: m[0] });
}

console.log(`DDL parsed: ${tableStmts.size} CREATE TABLE, ${indexStmts.length} CREATE INDEX statements`);

// ── 3. Introspect Turso (read-only) ──
const turso = createClient({ url: `libsql://${HOST}`, authToken: TOKEN });
const existing = new Set<string>();
const existingIdx = new Set<string>();
{
  const res = await turso.execute(
    "SELECT name, type FROM sqlite_master WHERE type IN ('table','index') AND name NOT LIKE 'sqlite_%'",
  );
  for (const row of res.rows) {
    const name = String(row.name);
    if (row.type === "table") existing.add(name);
    else existingIdx.add(name);
  }
}
console.log(`Turso existing: ${existing.size} tables, ${existingIdx.size} indexes`);

// ── 4. Compute the additive delta ──
const missingTables = [...tableStmts.keys()].filter((t) => !existing.has(t));
const missingIndexes = indexStmts.filter(
  (i) => missingTables.includes(i.table) && !existingIdx.has(i.index),
);
console.log(`Additive delta: ${missingTables.length} tables, ${missingIndexes.length} indexes`);
if (missingTables.length > 0) {
  console.log("  + " + missingTables.join(", "));
}

// GUARD: this script NEVER emits DROP/ALTER — assert the parsed statements
// contain none (defense-in-depth against parser drift).
const forbidden = (ddl.match(/^DROP|^ALTER/gm) || []).length;
if (forbidden > 0) {
  console.error("GUARD: parsed DDL unexpectedly contains DROP/ALTER — aborting");
  process.exit(1);
}

if (DRY) {
  console.log("DRY RUN — no statements applied.");
  process.exit(0);
}

// ── 5. Apply in chunks (executeBatch) ──
const stmts: string[] = [];
for (const t of missingTables) stmts.push(tableStmts.get(t)!);
for (const i of missingIndexes) stmts.push(i.stmt);

let applied = 0;
for (let i = 0; i < stmts.length; i += 20) {
  const chunk = stmts.slice(i, i + 20).map((sql) => ({ sql, args: [] }));
  await turso.batch(chunk, "write");
  applied += chunk.length;
  console.log(`  applied ${applied}/${stmts.length}`);
}

// ── 6. Verify ──
const after = await turso.execute(
  "SELECT COUNT(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",
);
console.log(`DONE — Turso tables now: ${after.rows[0].n} (was ${existing.size})`);
const expected = existing.size + missingTables.length;
if (Number(after.rows[0].n) !== expected) {
  console.error(`VERIFICATION MISMATCH: expected ${expected}`);
  process.exit(1);
}
console.log("VERIFIED: additive sync complete, zero destructive statements.");

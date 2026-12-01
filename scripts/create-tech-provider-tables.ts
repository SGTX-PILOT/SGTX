/**
 * CREATE-TECH-PROVIDER-TABLES
 * ---------------------------
 * Creates the TechProviderPocRun table for the SGTX Technology Provider
 * Integration Framework (v21.4). Follows the project convention of raw-SQL
 * table creation (see create-jurisdiction-tables.ts) because the legacy local
 * snapshot has pre-existing column drift that blocks a full `prisma db push`.
 *
 * Idempotent: CREATE TABLE IF NOT EXISTS + CREATE INDEX IF NOT EXISTS.
 *
 * Usage: bun run scripts/create-tech-provider-tables.ts
 */
import { createClient } from "@libsql/client";

const DB = process.env.DATABASE_URL || "file:/home/z/my-project/db/custom.db";
const c = createClient({ url: DB });

const DDL = [
  `CREATE TABLE IF NOT EXISTS "TechProviderPocRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "runId" TEXT NOT NULL,
    "scenarioKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "originCountry" TEXT NOT NULL,
    "destCountry" TEXT NOT NULL,
    "viewerRole" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "plan" TEXT,
    "timeline" TEXT,
    "artifacts" TEXT,
    "summary" TEXT,
    "durationMs" INTEGER,
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" DATETIME
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "TechProviderPocRun_runId_key" ON "TechProviderPocRun"("runId")`,
  `CREATE INDEX IF NOT EXISTS "TechProviderPocRun_scenarioKey_idx" ON "TechProviderPocRun"("scenarioKey")`,
  `CREATE INDEX IF NOT EXISTS "TechProviderPocRun_startedAt_idx" ON "TechProviderPocRun"("startedAt")`,
];

async function main() {
  for (const sql of DDL) await c.execute(sql);
  const r = await c.execute(
    `SELECT name FROM sqlite_master WHERE type='table' AND name='TechProviderPocRun'`,
  );
  console.log(
    r.rows.length > 0
      ? "[create-tech-provider-tables] TechProviderPocRun present ✓"
      : "[create-tech-provider-tables] FAILED",
  );
}

main().catch((e) => {
  console.error("[create-tech-provider-tables] FATAL", e);
  process.exit(1);
});

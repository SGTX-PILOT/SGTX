// One-off targeted restore: create the 3 missing Simple* tables and the
// 5 missing unique indexes flagged by schema-guard (2026-12-01 session).
// Safe to re-run (IF NOT EXISTS everywhere). No destructive operations.
import { createClient } from '@libsql/client'

const DB = process.env.DATABASE_URL || 'file:/home/z/my-project/db/custom.db'
const c = createClient({ url: DB })

const STATEMENTS = [
  // ── SimpleWorkflow ──────────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS "SimpleWorkflow" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ustn" TEXT NOT NULL,
    "tradeId" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'MANUAL',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "currentStepSeq" INTEGER NOT NULL DEFAULT 1,
    "exporterGtid" TEXT,
    "importerGtid" TEXT,
    "brokerGtid" TEXT,
    "logisticsGtid" TEXT,
    "truckingGtid" TEXT,
    "completedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SimpleWorkflow_ustn_key" ON "SimpleWorkflow"("ustn")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflow_tradeId_idx" ON "SimpleWorkflow"("tradeId")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflow_brokerGtid_idx" ON "SimpleWorkflow"("brokerGtid")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflow_logisticsGtid_idx" ON "SimpleWorkflow"("logisticsGtid")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflow_truckingGtid_idx" ON "SimpleWorkflow"("truckingGtid")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflow_status_idx" ON "SimpleWorkflow"("status")`,
  // ── SimpleWorkflowStep ──────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS "SimpleWorkflowStep" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workflowId" TEXT NOT NULL,
    "seq" INTEGER NOT NULL,
    "stepKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "responsibleRole" TEXT NOT NULL,
    "requiredDocTypes" TEXT,
    "optionalDocTypes" TEXT,
    "confirmationOnly" BOOLEAN NOT NULL DEFAULT false,
    "autoComplete" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "completedAt" DATETIME,
    "completedByGtid" TEXT,
    "completedVia" TEXT,
    "startedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SimpleWorkflowStep_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "SimpleWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "SimpleWorkflowStep_workflowId_stepKey_key" ON "SimpleWorkflowStep"("workflowId", "stepKey")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflowStep_workflowId_seq_idx" ON "SimpleWorkflowStep"("workflowId", "seq")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflowStep_status_idx" ON "SimpleWorkflowStep"("status")`,
  // ── SimpleWorkflowEvent ─────────────────────────────────────────────────────
  `CREATE TABLE IF NOT EXISTS "SimpleWorkflowEvent" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workflowId" TEXT NOT NULL,
    "stepKey" TEXT,
    "seq" INTEGER,
    "action" TEXT NOT NULL,
    "actorGtid" TEXT,
    "actorRole" TEXT,
    "docType" TEXT,
    "documentNumber" TEXT,
    "fileName" TEXT,
    "fileSizeKb" INTEGER,
    "fileSha256" TEXT,
    "fileMime" TEXT,
    "fileBase64" TEXT,
    "note" TEXT,
    "payload" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SimpleWorkflowEvent_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "SimpleWorkflow"("id") ON DELETE CASCADE ON UPDATE CASCADE
  )`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflowEvent_workflowId_createdAt_idx" ON "SimpleWorkflowEvent"("workflowId", "createdAt")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflowEvent_stepKey_idx" ON "SimpleWorkflowEvent"("stepKey")`,
  `CREATE INDEX IF NOT EXISTS "SimpleWorkflowEvent_action_idx" ON "SimpleWorkflowEvent"("action")`,
  // ── 4 remaining missing unique indexes (schema-guard) ──────────────────────
  `CREATE UNIQUE INDEX IF NOT EXISTS "EmployeePortalAccess_employeeId_portalId_key" ON "EmployeePortalAccess"("employeeId", "portalId")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "HsCode_hs_key" ON "HsCode"("hs")`,
  `CREATE UNIQUE INDEX IF NOT EXISTS "PackConfiguration_configId_key" ON "PackConfiguration"("configId")`,
]

async function main() {
  let applied = 0
  for (const sql of STATEMENTS) {
    try {
      await c.execute(sql)
      applied++
    } catch (e: any) {
      // Table-missing FK target is impossible here (SimpleWorkflow created
      // before its children), but a missing parent TABLE for the 3 index
      // statements means the table itself is absent — report and continue.
      console.log(`[restore-indexes] SKIP: ${e.message?.slice(0, 120)}`)
    }
  }
  console.log(`[restore-indexes] applied ${applied}/${STATEMENTS.length} statements`)
  const tables = await c.execute(
    `SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'SimpleWorkflow%' ORDER BY name`
  )
  console.log('[restore-indexes] Simple tables now present:', tables.rows.map((r) => r.name).join(', '))
  const idx = await c.execute(`SELECT count(*) as n FROM sqlite_master WHERE type='unique index'` as any).catch(async () => c.execute(`SELECT count(*) as n FROM sqlite_master WHERE type='index' AND sql IS NOT NULL`))
  console.log('[restore-indexes] total indexes:', idx.rows[0]?.n)
}

main().catch((e) => {
  console.error('[restore-indexes] FATAL', e)
  process.exit(1)
})

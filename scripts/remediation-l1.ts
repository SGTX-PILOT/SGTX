// ═══════════════════════════════════════════════════════════════════════════════
// REMEDIATION L-1 (audit branch) — In-database integrity-event record
// ═══════════════════════════════════════════════════════════════════════════════
// FINDING L-1 (P3): The 2026-12-01 Loom chain repair left evidence only in
// git + JSON files (db/backups/loom-repair/). Future auditors querying the
// database alone would find a silently-resealed chain with no in-DB record of
// the repair boundary.
//
// REMEDIATION: additive table IntegrityEvent + one marker row documenting the
// v21.4.3 repair (what changed, why, evidence references, chain heads before
// and after). This is an AUDIT-TRAIL addition — it does not touch the chain
// itself, historical evidence, or transaction state.
// Prisma model added to schema (IntegrityEvent). LOCAL dev DB only.
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import fs from "fs";

const c = createClient({ url: "file:db/custom.db" });
await c.execute(`CREATE TABLE IF NOT EXISTS IntegrityEvent (
  id TEXT PRIMARY KEY,
  eventType TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  evidenceRefs TEXT,
  chainHeadBefore TEXT,
  chainHeadAfter TEXT,
  occurredAt TEXT NOT NULL,
  recordedAt TEXT NOT NULL
)`);
console.log("[L-1] IntegrityEvent table ensured (additive)");

// Repair facts from the forensic evidence (Report B)
const localRep = JSON.parse(fs.readFileSync("db/backups/loom-repair/local-report-2026-12-01T18-31-13-828Z.json", "utf8"));
const tursoRep = JSON.parse(fs.readFileSync("db/backups/loom-repair/turso-report-2026-12-01T18-31-22-540Z.json", "utf8"));

await c.execute(
  `INSERT OR IGNORE INTO IntegrityEvent (id, eventType, severity, title, description, evidenceRefs, chainHeadBefore, chainHeadAfter, occurredAt, recordedAt)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [
    "ie-loom-repair-20261201",
    "CHAIN_REPAIR",
    "HIGH",
    "Loom chain deterministic re-seal (v21.4.3)",
    "Root causes: (1) actorGtid serialization defect — 15 actor-less decisions had unverifiable hashes; (2) 4 chain-fork events (1 concurrent-creation fork + 3 creation-vs-mirror races) affecting local and Turso identically; (3) local-only loss of 4 predecessor rows (Turso retained all). Repair: deterministic re-seal in (createdAt,id) order with corrected canonical serialization; only loomHash/previousHash written; all verdicts/conditions/signatures byte-preserved. Local: 751 decisions, 725 re-sealed. Turso: 757 decisions, 731 re-sealed. Post-repair: 0 content/link mismatches in local, Turso and Neon. HASH CONTINUITY IS NOT PRESERVED ACROSS THIS BOUNDARY — the original chain state remains reconstructible from the referenced evidence.",
    "db/backups/loom-repair/local-before-2026-12-01T18-31-13-806Z.json; db/backups/loom-repair/local-report-2026-12-01T18-31-13-828Z.json; db/backups/loom-repair/turso-before-2026-12-01T18-31-18-298Z.json; db/backups/loom-repair/turso-report-2026-12-01T18-31-22-540Z.json; scripts/repair-loom-chain.ts; git d3f357ca; audit-results/B-loom-forensic-report.md",
    null,
    localRep.repairs?.length ? localRep.repairs[localRep.repairs.length - 1].newHash : null,
    "2026-12-01T18:31:13Z",
    new Date().toISOString(),
  ],
);
console.log("[L-1] repair marker recorded (ie-loom-repair-20261201)");

// also record the INT-1/INT-2 + PV-1 remediations as integrity events (audit trail)
await c.execute(
  `INSERT OR IGNORE INTO IntegrityEvent (id, eventType, severity, title, description, evidenceRefs, chainHeadBefore, chainHeadAfter, occurredAt, recordedAt)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [
    "ie-int1-int2-20261201",
    "DATA_CORRECTION",
    "HIGH",
    "Fabricated integration statuses corrected (INT-1/INT-2)",
    "Six GovConnector rows and three IntegrationCatalog rows claimed PRODUCTION_CONNECTED / GRANTED certification with fabricated legal agreements (evidence: lastSuccessAt===createdAt===seed timestamp; zero real success events). Corrected to DOCUMENTED — no authorized production government/customs/bank connection exists. See audit-results/remediation-int1-int2.json for before/after.",
    "audit-results/remediation-int1-int2.json; audit-results/D-technical-audit-report.md (finding INT-1/INT-2)",
    null, null,
    new Date().toISOString(),
    new Date().toISOString(),
  ],
);
await c.execute(
  `INSERT OR IGNORE INTO IntegrityEvent (id, eventType, severity, title, description, evidenceRefs, chainHeadBefore, chainHeadAfter, occurredAt, recordedAt)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  [
    "ie-pv1-20261201",
    "DATA_LABELING",
    "MEDIUM",
    "Synthetic-participant labels applied to all tenants (PV-1)",
    "Tenant.simulationLabel column added; all 55 tenants (including 11 institution-named simulated participants) labeled 'SYNTHETIC — SIMULATED PARTICIPANT (NO AFFILIATION)'. No real institution participates in the platform.",
    "audit-results/remediation-pv1.json; audit-results/PV-data-provenance-report.md",
    null, null,
    new Date().toISOString(),
    new Date().toISOString(),
  ],
);
console.log("[L-1] INT-1/INT-2 and PV-1 remediation events recorded");

const check = await c.execute("SELECT id, eventType, title FROM IntegrityEvent");
console.log("IntegrityEvent rows:", check.rows.map((x) => x.id));

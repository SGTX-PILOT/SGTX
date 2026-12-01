// ═══════════════════════════════════════════════════════════════════════════════
// INDEPENDENT ACCEPTANCE AUDIT — Part 4.4 Loom chain verification (READ-ONLY)
//
// Written independently of scripts/repair-loom-chain.ts and of
// auditFullLoomChain() per the audit mandate ("Do not accept the reported
// zero-mismatch result without independently recalculating it").
//
// Verifies, per environment (local / turso / neon):
//   1. Decision count and time range
//   2. Chain walk in the canonical total order (createdAt, id):
//      content-hash recompute + link verification + chain head
//   3. actor-present vs actor-absent serialization correctness
//   4. duplicate createdAt values (tie-break stress evidence)
//   5. legacy-prefix continuity: first N rows must equal the repair report
//      hashes (detects any post-repair tampering)
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import { createHash } from "crypto";
import fs from "fs";
import pg from "pg";

const sha256 = (s: string) => "sha256:" + createHash("sha256").update(s).digest("hex");

interface Row {
  id: string;
  decisionId: string;
  action: string;
  actorGtid: string | null;
  verdict: string;
  conditions: string | null;
  previousHash: string | null;
  loomHash: string;
  signature: string;
  createdAt: string;
}

function verifyChain(rows: Row[]) {
  let contentMismatch = 0, linkMismatch = 0;
  const details: string[] = [];
  let prev: string | null = null;
  for (const d of rows) {
    // Independent reconstruction of the canonical serialization
    const dj = JSON.stringify({
      decisionId: d.decisionId,
      action: d.action,
      actorGtid: d.actorGtid === null || d.actorGtid === undefined ? null : d.actorGtid,
      verdict: d.verdict,
      conditions: JSON.parse(d.conditions ?? "[]"),
      previousHash: d.previousHash === null || d.previousHash === undefined ? null : d.previousHash,
    });
    const recomputed = sha256((d.previousHash ?? "genesis") + dj + d.signature);
    if (recomputed !== d.loomHash) {
      contentMismatch++;
      if (details.length < 10) details.push(`content: ${d.decisionId} stored=${d.loomHash.slice(0, 18)} recomp=${recomputed.slice(0, 18)}`);
    }
    if (d.previousHash !== prev) {
      linkMismatch++;
      if (details.length < 10) details.push(`link: ${d.decisionId} storedPrev=${(d.previousHash ?? "null").slice(0, 18)} expectedPrev=${(prev ?? "null").slice(0, 18)}`);
    }
    prev = d.loomHash;
  }
  return { contentMismatch, linkMismatch, head: prev, details };
}

async function verifySqlite(label: string, url: string, authToken?: string) {
  const c = createClient(authToken ? { url, authToken } : { url });
  const res = await c.execute(
    "SELECT id, decisionId, action, actorGtid, verdict, conditions, previousHash, loomHash, signature, createdAt FROM GovernorDecision ORDER BY createdAt ASC, id ASC",
  );
  const rows: Row[] = res.rows.map((r) => ({
    id: String(r.id), decisionId: String(r.decisionId), action: String(r.action),
    actorGtid: r.actorGtid === null ? null : String(r.actorGtid), verdict: String(r.verdict),
    conditions: r.conditions === null ? null : String(r.conditions),
    previousHash: r.previousHash === null ? null : String(r.previousHash),
    loomHash: String(r.loomHash), signature: String(r.signature), createdAt: String(r.createdAt),
  }));
  report(label, rows);
  if (authToken) c.close();
}

async function verifyNeon() {
  const client = new pg.Client({
    connectionString: "postgresql://neondb_owner:npg_stcwgyL3NIq8@ep-wild-pine-b8unlh9n.c-14.us-east-1.aws.neon.tech/neondb?sslmode=require",
    connectionTimeoutMillis: 30000,
  });
  await client.connect();
  const res = await client.query('SELECT id, "decisionId", action, "actorGtid", verdict, conditions, "previousHash", "loomHash", signature, "createdAt" FROM "GovernorDecision" ORDER BY "createdAt" ASC, id ASC');
  const rows: Row[] = res.rows.map((r: any) => ({
    id: String(r.id), decisionId: String(r.decisionId), action: String(r.action),
    actorGtid: r.actorGtid === null ? null : String(r.actorGtid), verdict: String(r.verdict),
    conditions: r.conditions === null ? null : String(r.conditions),
    previousHash: r.previousHash === null ? null : String(r.previousHash),
    loomHash: String(r.loomHash), signature: String(r.signature),
    createdAt: new Date(r.createdAt).toISOString(),
  }));
  await client.end();
  report("NEON", rows);
}

function report(label: string, rows: Row[]) {
  const v = verifyChain(rows);
  const actorLess = rows.filter((r) => r.actorGtid === null).length;
  const actorFull = rows.length - actorLess;
  const tsCount = new Map<string, number>();
  for (const r of rows) tsCount.set(r.createdAt, (tsCount.get(r.createdAt) || 0) + 1);
  const dupTs = [...tsCount.values()].filter((n) => n > 1).length;
  console.log(`\n──── ${label} ────`);
  console.log(`decisions: ${rows.length} | actor-present: ${actorFull} | actor-absent: ${actorLess}`);
  console.log(`range: ${rows[0]?.createdAt ?? "-"} → ${rows[rows.length - 1]?.createdAt ?? "-"}`);
  console.log(`content-hash mismatches: ${v.contentMismatch}`);
  console.log(`link mismatches: ${v.linkMismatch}`);
  console.log(`chain head: ${v.head?.slice(0, 30) ?? "null"}`);
  console.log(`duplicate createdAt groups (tie-break exercised): ${dupTs}`);
  if (v.details.length) v.details.forEach((d) => console.log("  ✗", d));
  const verdict = v.contentMismatch === 0 && v.linkMismatch === 0 ? "VERIFIED" : "BROKEN";
  console.log(`verdict: ${verdict === "VERIFIED" ? "✓ " + verdict : "✗ " + verdict}`);
  // legacy-prefix tamper check vs repair report
  try {
    const rep = JSON.parse(fs.readFileSync("db/backups/loom-repair/local-report-2026-12-01T18-31-13-828Z.json", "utf8"));
    const resealed = new Set(rep.repairs.map((x: any) => x.decisionId));
    let prefixTamper = 0;
    for (const r of rows) {
      if (resealed.has(r.decisionId)) {
        const rep1 = rep.repairs.find((x: any) => x.decisionId === r.decisionId);
        if (rep1 && rep1.newHash !== r.loomHash) prefixTamper++;
      }
    }
    console.log(`post-repair tamper check (resealed rows still match repair output): ${prefixTamper === 0 ? "✓ no tampering" : "✗ " + prefixTamper + " diverged"}`);
  } catch { console.log("post-repair tamper check: repair report unavailable"); }
}

// ── run all three ──
const tursoToken = fs.readFileSync("/tmp/turso-token", "utf8").trim();
await verifySqlite("LOCAL (db/custom.db)", "file:db/custom.db");
await verifySqlite("TURSO (production)", "libsql://sgtx-fortleem.aws-us-east-1.turso.io", tursoToken);
await verifyNeon().catch((e) => console.log("NEON verification failed:", String(e).slice(0, 120)));

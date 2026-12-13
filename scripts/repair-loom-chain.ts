// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — One-time Loom Chain Repair (v21.4.2 → v21.4.3)
// ═══════════════════════════════════════════════════════════════════════════════
// ROOT CAUSE (two defects, both now fixed in src/lib/sgtx/governor/index.ts):
//
//  1. SERIALIZATION BUG — governorDecide() built decisionJson with a raw
//     `actorGtid` param. When undefined, JSON.stringify OMITS the key, but the
//     audit-time recompute serialises the stored NULL as {"actorGtid":null} —
//     a different byte string, so every decision created without an actor had
//     an unverifiable content hash.
//
//  2. LOST PREDECESSORS — 4 decisions reference previousHash values that no
//     longer exist in the table (rows lost to the 2026-11-30 data-loss event
//     and later restore-from-snapshot, or deleted). Their successors were
//     orphaned, breaking chain linkage.
//
// REPAIR STRATEGY (deterministic re-seal):
//  • Walk all decisions in the canonical total order (createdAt, id) — the
//    same order now used by getPreviousLoomHash() and auditFullLoomChain().
//  • Re-link each decision's previousHash to the prior decision's NEW hash.
//  • Recompute loomHash with the FIXED serialization (actorGtid ?? null),
//    keeping each row's stored signature (it is hash salt, not independently
//    verified).
//  • Update only rows whose values actually change. Cascade is inherent:
//    every successor of a repaired row gets a new previousHash → new loomHash.
//
// The repair is logged with before/after evidence. Run for BOTH targets:
//   bun scripts/repair-loom-chain.ts local   # file:db/custom.db
//   bun scripts/repair-loom-chain.ts turso   # production cloud DB
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient, type Client } from "@libsql/client";
import { createHash } from "crypto";
import fs from "fs";

function sha256(data: string): string {
  return "sha256:" + createHash("sha256").update(data).digest("hex");
}

function buildDecisionJson(d: {
  decisionId: string;
  action: string;
  actorGtid: string | null;
  verdict: string;
  conditions: string | null;
  previousHash: string | null;
}): string {
  // FIXED serialization — byte-identical to the patched governorDecide().
  return JSON.stringify({
    decisionId: d.decisionId,
    action: d.action,
    actorGtid: d.actorGtid ?? null,
    verdict: d.verdict,
    conditions: JSON.parse(d.conditions || "[]"),
    previousHash: d.previousHash,
  });
}

async function getClient(target: string): Promise<Client> {
  if (target === "local") return createClient({ url: "file:db/custom.db" });
  if (target === "turso") {
    const token = fs.readFileSync("/tmp/turso-token", "utf8").trim();
    return createClient({
      url: "libsql://sgtx-fortleem.aws-us-east-1.turso.io",
      authToken: token,
    });
  }
  throw new Error(`unknown target "${target}" — use "local" or "turso"`);
}

async function main() {
  const target = process.argv[2] || "local";
  const client = await getClient(target);

  // Canonical order — MUST match auditFullLoomChain(): (createdAt, id)
  const res = await client.execute(
    "SELECT id, decisionId, action, actorGtid, verdict, conditions, previousHash, loomHash, signature, createdAt FROM GovernorDecision ORDER BY createdAt ASC, id ASC",
  );
  const rows = res.rows.map((r) => ({
    id: String(r.id),
    decisionId: String(r.decisionId),
    action: String(r.action),
    actorGtid: r.actorGtid ? String(r.actorGtid) : null,
    verdict: String(r.verdict),
    conditions: r.conditions ? String(r.conditions) : null,
    previousHash: r.previousHash ? String(r.previousHash) : null,
    loomHash: String(r.loomHash),
    signature: String(r.signature),
    createdAt: String(r.createdAt),
  }));

  console.log(`[${target}] decisions loaded: ${rows.length}`);

  // Pre-repair verification snapshot (evidence for the repair report)
  let preMismatches = 0;
  for (const d of rows) {
    const dj = buildDecisionJson(d);
    const recomputed = sha256((d.previousHash || "genesis") + dj + d.signature);
    if (recomputed !== d.loomHash) preMismatches++;
  }
  console.log(`[${target}] pre-repair content-hash mismatches: ${preMismatches}`);

  // ── Deterministic re-seal ──
  let prevHash: string | null = null;
  const updates: { id: string; loomHash: string; previousHash: string | null }[] = [];
  const repairLog: { decisionId: string; oldHash: string; newHash: string; oldPrev: string | null; newPrev: string | null }[] = [];

  for (const d of rows) {
    const dj = buildDecisionJson({ ...d, previousHash: prevHash });
    const newHash = sha256((prevHash || "genesis") + dj + d.signature);
    if (newHash !== d.loomHash || prevHash !== d.previousHash) {
      updates.push({ id: d.id, loomHash: newHash, previousHash: prevHash });
      repairLog.push({
        decisionId: d.decisionId,
        oldHash: d.loomHash,
        newHash,
        oldPrev: d.previousHash,
        newPrev: prevHash,
      });
    }
    prevHash = newHash;
  }

  console.log(`[${target}] rows to re-seal: ${updates.length} (of ${rows.length})`);

  // Backup affected rows BEFORE writing (forensic evidence)
  if (updates.length > 0) {
    const updateIds = new Set(updates.map((u) => u.id));
    const affected = rows.filter((r) => updateIds.has(r.id));
    fs.mkdirSync("db/backups/loom-repair", { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    fs.writeFileSync(
      `db/backups/loom-repair/${target}-before-${stamp}.json`,
      JSON.stringify({ repairedAt: new Date().toISOString(), target, preMismatches, affectedRows: affected }, null, 2),
    );
  }

  // Apply updates in batches (transactional per batch)
  let applied = 0;
  for (let i = 0; i < updates.length; i += 50) {
    const batch = updates.slice(i, i + 50);
    const stmts = batch.map(
      (u) =>
        ({
          sql: "UPDATE GovernorDecision SET loomHash = ?, previousHash = ? WHERE id = ?",
          args: [u.loomHash, u.previousHash, u.id],
        }) as never,
    );
    await client.batch(stmts as never, "write");
    applied += batch.length;
  }
  console.log(`[${target}] re-sealed rows: ${applied}`);

  // ── Post-repair verification (re-run the exact audit algorithm) ──
  const res2 = await client.execute(
    "SELECT id, decisionId, action, actorGtid, verdict, conditions, previousHash, loomHash, signature FROM GovernorDecision ORDER BY createdAt ASC, id ASC",
  );
  let expected: string | null = null;
  let postMismatches = 0;
  for (const r of res2.rows) {
    const d = {
      decisionId: String(r.decisionId),
      action: String(r.action),
      actorGtid: r.actorGtid ? String(r.actorGtid) : null,
      verdict: String(r.verdict),
      conditions: r.conditions ? String(r.conditions) : null,
      previousHash: r.previousHash ? String(r.previousHash) : null,
      loomHash: String(r.loomHash),
      signature: String(r.signature),
    };
    const dj = buildDecisionJson(d);
    const recomputed = sha256((d.previousHash || "genesis") + dj + d.signature);
    if (recomputed !== d.loomHash || d.previousHash !== expected) postMismatches++;
    expected = d.loomHash;
  }
  console.log(`[${target}] post-repair mismatches: ${postMismatches}`);
  console.log(`[${target}] ${postMismatches === 0 ? "✓ CHAIN VERIFIED" : "✗ STILL BROKEN"}`);

  // Persist repair report
  fs.writeFileSync(
    `db/backups/loom-repair/${target}-report-${new Date().toISOString().replace(/[:.]/g, "-")}.json`,
    JSON.stringify(
      {
        repairedAt: new Date().toISOString(),
        target,
        totalDecisions: rows.length,
        preMismatches,
        reSealed: updates.length,
        postMismatches,
        verified: postMismatches === 0,
        repairs: repairLog.slice(0, 50),
      },
      null,
      2,
    ),
  );

  client.close();
}

main().catch((e) => {
  console.error("repair failed:", e);
  process.exit(1);
});

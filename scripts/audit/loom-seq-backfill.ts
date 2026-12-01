// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — L-4 Migration: GovernorDecision seq backfill (audit 2026-12-01)
// ═══════════════════════════════════════════════════════════════════════════════
// Adds the `seq` chain-sequence column + unique indexes (seq, previousHash)
// to GovernorDecision and backfills seq for legacy rows by walking the
// canonical (createdAt, id) order — the same order the v21.4.3 repair used
// to re-seal the chain, so seq order == verified linkage order.
//
// IDEMPOTENT + ADDITIVE: safe to re-run; never rewrites hashes or linkage;
// refuses to create the unique index if duplicate non-NULL previousHash
// values exist (chain fork) — that state needs the repair script first.
//
// USAGE:
//   bun scripts/audit/loom-seq-backfill.ts <db-file>     # e.g. db/custom.db
//   bun scripts/audit/loom-seq-backfill.ts /tmp/x.db
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";

async function main() {
  const dbFile = process.argv[2];
  if (!dbFile) {
    console.error("usage: bun scripts/audit/loom-seq-backfill.ts <db-file>");
    process.exit(64);
  }
  const c = createClient({ url: `file:${dbFile}` });

  // ── 1. Ensure the seq column exists (additive) ──────────────────────────────
  const cols = await c.execute("PRAGMA table_info(GovernorDecision)");
  const hasSeq = cols.rows.some((r: any) => r.name === "seq");
  if (!hasSeq) {
    console.log("[backfill] adding column GovernorDecision.seq ...");
    await c.execute("ALTER TABLE GovernorDecision ADD COLUMN seq INTEGER");
  } else {
    console.log("[backfill] column GovernorDecision.seq already present");
  }

  // ── 2. Pre-flight: duplicate non-NULL previousHash would break the unique index ──
  const dups = await c.execute(
    "SELECT previousHash, COUNT(*) c FROM GovernorDecision WHERE previousHash IS NOT NULL GROUP BY previousHash HAVING c > 1"
  );
  if (dups.rows.length > 0) {
    console.error(`[backfill] ✗ REFUSING: ${dups.rows.length} duplicate previousHash group(s) — chain fork present.`);
    console.error("[backfill]   Run scripts/repair-loom-chain.ts first, then re-run this backfill.");
    process.exit(1);
  }

  // ── 3. Create unique indexes (idempotent) ───────────────────────────────────
  const idx = await c.execute(
    "SELECT name FROM sqlite_master WHERE type='index' AND tbl_name='GovernorDecision'"
  );
  const idxNames = new Set(idx.rows.map((r: any) => r.name));
  if (!idxNames.has("GovernorDecision_previousHash_key")) {
    console.log("[backfill] creating UNIQUE index on previousHash ...");
    await c.execute('CREATE UNIQUE INDEX "GovernorDecision_previousHash_key" ON "GovernorDecision"("previousHash")');
  } else {
    console.log("[backfill] unique index on previousHash already present");
  }
  if (!idxNames.has("GovernorDecision_seq_key")) {
    console.log("[backfill] creating UNIQUE index on seq ...");
    await c.execute('CREATE UNIQUE INDEX "GovernorDecision_seq_key" ON "GovernorDecision"("seq")');
  } else {
    console.log("[backfill] unique index on seq already present");
  }

  // ── 4. Backfill seq by (createdAt, id) — the canonical verified order ───────
  const rows = await c.execute(
    "SELECT id FROM GovernorDecision WHERE seq IS NULL ORDER BY createdAt ASC, id ASC"
  );
  if (rows.rows.length === 0) {
    console.log("[backfill] no legacy rows to backfill (all have seq)");
  } else {
    console.log(`[backfill] assigning seq 1..${rows.rows.length} to ${rows.rows.length} legacy row(s) ...`);
    // Highest existing seq (if some rows already have one) — continue after it.
    const maxSeq = await c.execute("SELECT MAX(seq) m FROM GovernorDecision");
    const base = Number(maxSeq.rows[0].m ?? 0);
    let n = 0;
    for (const r of rows.rows) {
      await c.execute({ sql: "UPDATE GovernorDecision SET seq = ? WHERE id = ?", args: [base + ++n, r.id] });
    }
    console.log(`[backfill] ✓ assigned seq ${base + 1}..${base + n}`);
  }

  // ── 5. Post-verify: contiguity from 1 ───────────────────────────────────────
  const total = await c.execute("SELECT COUNT(*) n FROM GovernorDecision");
  const nulls = await c.execute("SELECT COUNT(*) n FROM GovernorDecision WHERE seq IS NULL");
  const gaps = await c.execute(`
    SELECT COUNT(*) n FROM (
      SELECT seq, ROW_NUMBER() OVER (ORDER BY seq) rn
      FROM GovernorDecision WHERE seq IS NOT NULL
    ) WHERE seq != rn
  `);
  const dupSeq = await c.execute("SELECT COUNT(*) n FROM (SELECT seq FROM GovernorDecision WHERE seq IS NOT NULL GROUP BY seq HAVING COUNT(*) > 1)");
  const ok =
    Number(nulls.rows[0].n) === 0 &&
    Number(gaps.rows[0].n) === 0 &&
    Number(dupSeq.rows[0].n) === 0;
  console.log(
    `[backfill] post-verify: total=${total.rows[0].n} nullSeq=${nulls.rows[0].n} gaps=${gaps.rows[0].n} dupSeq=${dupSeq.rows[0].n} → ${ok ? "✓ CONTIGUOUS" : "✗ FAILED"}`
  );
  process.exit(ok ? 0 : 1);
}

main().catch((e) => {
  console.error("[backfill] fatal:", e);
  process.exit(1);
});

// ═══════════════════════════════════════════════════════════════════════════════
// AUDIT Part 4.2 — Orphaned-record investigation (READ-ONLY)
//
// The repaired chain contains 4 decisions whose ORIGINAL previousHash pointed
// to rows that no longer exist. This script searches every available backup
// source for those lost predecessor hashes, and reconstructs the data-loss
// timeline:
//   - git history of db/backups/safety-snapshot.db (extract to /tmp, open)
//   - db/backups/custom-20261114-234517.db
//   - current live DBs (local/Turso) for reference counts
// ═══════════════════════════════════════════════════════════════════════════════
import { createClient } from "@libsql/client";
import { execSync } from "child_process";
import fs from "fs";

const LOST_PREDS = [
  "sha256:8b1ea1087e7b2721a1307a1", // pred of dec-mw0tce9yvf4ofl (Nov 3 14:58)
  "sha256:9114bb0e357cac0e0d57a27", // pred of dec-mw113kbr28tf3o (Nov 3 18:35)
  "sha256:6e866c644a90751dcafd6cf", // pred of dec-mwi4jm5meqe6ix (Nov 15 17:44)
  "sha256:48a4f3e4973a692224e1b95", // pred of dec-mwj5xu3skkpgyy (Nov 16 11:11)
];

const SNAP_COMMITS: [string, string][] = [
  ["1b2d1d58", "2026-11-18"],
  ["f40c4515", "2026-11-24"],
  ["49d475c8", "2026-11-24"],
  ["a97d0596", "2026-11-27"],
  ["7a8cbbb4", "2026-11-27"],
  ["5f3da580", "2026-11-28"],
  ["ac7430d1", "2026-11-30"],
  ["578a6f0c", "2026-11-30"],
  ["2e80f9ef", "2026-11-30"],
];

async function scanSource(label: string, path: string) {
  const c = createClient({ url: `file:${path}` });
  try {
    const total = await c.execute("SELECT COUNT(*) n FROM GovernorDecision");
    const range = await c.execute("SELECT MIN(createdAt) a, MAX(createdAt) b FROM GovernorDecision");
    console.log(`\n[${label}] decisions=${total.rows[0].n} range=${range.rows[0].a} → ${range.rows[0].b}`);
    for (const p of LOST_PREDS) {
      const r = await c.execute("SELECT decisionId, action, actorGtid, createdAt, loomHash FROM GovernorDecision WHERE loomHash LIKE ?", [p + "%"]);
      if (r.rows.length > 0) {
        const x = r.rows[0];
        console.log(`  ✓ FOUND pred ${p.slice(7, 25)}… → ${x.decisionId} | ${x.action} | actor=${x.actorGtid ?? "null"} | ${x.createdAt}`);
      } else {
        console.log(`  ✗ absent  ${p.slice(7, 25)}…`);
      }
    }
    // also check the successor rows are present (pre-loss state)
    const succ = await c.execute("SELECT COUNT(*) n FROM GovernorDecision WHERE decisionId IN ('dec-mw0tce9yvf4ofl','dec-mw113kbr28tf3o','dec-mwi4jm5meqe6ix','dec-mwj5xu3skkpgyy')");
    console.log(`  successors present: ${succ.rows[0].n}/4`);
  } catch (e) {
    console.log(`[${label}] scan failed: ${(e as Error).message.slice(0, 90)}`);
  }
}

// 1. Old manual backup
await scanSource("backup custom-20261114-234517.db", "db/backups/custom-20261114-234517.db");

// 2. Git history snapshots (extract each to /tmp)
for (const [sha, date] of SNAP_COMMITS) {
  const out = `/tmp/snap-${sha}.db`;
  try {
    execSync(`git show ${sha}:db/backups/safety-snapshot.db > ${out}`, { stdio: "pipe" });
    await scanSource(`git ${sha} (${date})`, out);
  } catch (e) {
    console.log(`[git ${sha}] extract failed: ${String(e).slice(0, 80)}`);
  }
}

// 3. Live reference
await scanSource("LIVE local (post-repair)", "db/custom.db");

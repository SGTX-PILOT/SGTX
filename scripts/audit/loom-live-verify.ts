// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — L-4 Live Chain Verification (audit 2026-12-01)
// ═══════════════════════════════════════════════════════════════════════════════
// Runs the REAL auditFullLoomChain() (the same code the audit cron uses)
// against the database resolved by DATABASE_URL, and records the result to
// audit-results/loom-live-verification.json.
//
// USAGE:
//   bun scripts/audit/loom-live-verify.ts [label]   # default label: "local"
//   DATABASE_URL=file:/path/to/copy.db bun scripts/audit/loom-live-verify.ts isolated-copy
// ═══════════════════════════════════════════════════════════════════════════════
import { auditFullLoomChain } from "@/lib/sgtx/governor/index";
import { db } from "@/lib/db";
import fs from "fs";

const label = process.argv[2] || "local";
const r = await auditFullLoomChain();
await db.$disconnect();

const out = {
  target: label,
  databaseUrl: String(process.env.DATABASE_URL || "").replace(/\/\/[^@]*@/, "//***@"),
  executedAt: new Date().toISOString(),
  chainVerified: r.chainVerified,
  decisionCount: r.decisionCount,
  orderingMode: r.orderingMode,
  seqContiguous: r.seqContiguous,
  uniquePredecessors: r.uniquePredecessors,
  forkedLinks: r.forkedLinks,
  mismatches: r.mismatches.length,
  mismatchSample: r.mismatches.slice(0, 5),
  latestHash: r.latestHash,
};
fs.writeFileSync("audit-results/loom-live-verification.json", JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
process.exit(r.chainVerified ? 0 : 1);

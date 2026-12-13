// ═════════════════════════════════════════════════════════════════════════════════
// SGTX — GTID integrity audit (task 4-c)
//
// Standalone, REPORT-ONLY script: reads every Tenant row, validates each GTID
// against the canonical identity-lib rules, and prints a summary table:
//   * canonical   — structurally valid + CRC32 checksum matches
//   * legacy      — structurally valid, checksum does NOT match (tenants
//                   minted before the canonical CRC32 path landed; tolerated
//                   by /api/v1/gtid/resolve's tolerant mode — flagged, not broken)
//   * invalid     — GTID does not even parse (wrong shape / type segment)
//
// NO MUTATIONS: no writes, no updates, no schema changes. Read-only queries.
//
// Run via: `bun run audit:gtid` (package.json) or
//          `bun scripts/audit-gtid-integrity.ts`
// ═════════════════════════════════════════════════════════════════════════════════

// Import style replicates the existing script pattern (scripts/seed-hs-codes.ts
// etc. import "@/lib/db" — Bun resolves the tsconfig "@/*" path alias natively).
import { db } from "@/lib/db";
import { parseGtid, calculateChecksum } from "@/lib/sgtx/identity/gtid";

async function main() {
  const tenants = await db.tenant.findMany({
    select: { gtid: true, type: true, country: true, legalName: true },
    orderBy: { gtid: "asc" },
  });

  let canonical = 0;
  let legacy = 0;
  let invalid = 0;
  let missing = 0;
  const invalidList: { gtid: string; type: string; legalName: string }[] = [];
  const legacyList: { gtid: string; type: string; expected: string }[] = [];

  for (const t of tenants) {
    const gtid = t.gtid || "";
    if (!gtid) {
      missing++;
      continue;
    }
    const parsed = parseGtid(gtid);
    if (!parsed) {
      invalid++;
      invalidList.push({ gtid, type: t.type, legalName: t.legalName || "" });
      continue;
    }
    const expected = calculateChecksum(parsed.countryCode, parsed.entityType, parsed.sequence);
    if (expected === parsed.checksum) {
      canonical++;
    } else {
      legacy++;
      legacyList.push({ gtid, type: t.type, expected });
    }
  }

  // Context: current GtidSequence counters (read-only).
  let sequenceRows: { entityType: string; country: string; lastSequence: number }[] = [];
  try {
    sequenceRows = await db.gtidSequence.findMany({
      select: { entityType: true, country: true, lastSequence: true },
    });
  } catch {
    // Table may not exist yet — informational only.
  }

  const total = tenants.length;
  const pad = (label: string) => label.padEnd(38, ".");
  const pct = (n: number) => (total > 0 ? `${((n / total) * 100).toFixed(1)}%` : "0%");

  console.log("════════════════════════════════════════════════════");
  console.log(" SGTX GTID integrity audit (report-only, no mutations)");
  console.log("════════════════════════════════════════════════════");
  console.log(`${pad("Total tenants")} ${total}`);
  console.log(`${pad("Canonical (checksum valid)")} ${canonical}  (${pct(canonical)})`);
  console.log(`${pad("Legacy (struct ok, checksum mismatch)")} ${legacy}  (${pct(legacy)})`);
  console.log(`${pad("Invalid structure (GTID_REGEX fail)")} ${invalid}  (${pct(invalid)})`);
  if (missing) console.log(`${pad("Missing/empty GTID")} ${missing}`);

  if (sequenceRows.length) {
    console.log(`\nGtidSequence counters: ${sequenceRows.map((r) => `${r.country}/${r.entityType}=${r.lastSequence}`).join(", ")}`);
  } else {
    console.log("\nGtidSequence counters: (none yet — canonical minting seeds them on first use)");
  }

  if (invalidList.length) {
    console.log("\n── Invalid-structure GTIDs (" + invalidList.length + ") ──");
    invalidList.forEach((r, i) => {
      console.log(`  ${String(i + 1).padStart(2)}. ${r.gtid}   [type=${r.type}] ${r.legalName}`);
    });
  }

  if (legacyList.length) {
    console.log(`\n── Legacy-checksum GTIDs (first ${Math.min(legacyList.length, 10)} of ${legacyList.length}) ──`);
    legacyList.slice(0, 10).forEach((r, i) => {
      console.log(`  ${String(i + 1).padStart(2)}. ${r.gtid}   [type=${r.type}] canonical checksum would be ${r.expected}`);
    });
    if (legacyList.length > 10) console.log(`  … and ${legacyList.length - 10} more`);
  }

  console.log("\nNo mutations performed — report-only audit.");
  console.log("Remediation guidance: legacy tenants are tolerated by /api/v1/gtid/resolve");
  console.log("(checksumValid:false, legacy:true) and flagged here; invalid-structure GTIDs");
  console.log("require manual data fixes before they can resolve at all.");
}

main()
  .catch((e) => {
    console.error("[audit-gtid-integrity] FATAL:", e);
    process.exit(1);
  })
  .finally(() => {
    db.$disconnect().catch(() => {});
  });

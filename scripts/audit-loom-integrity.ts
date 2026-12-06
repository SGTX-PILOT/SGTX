// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — LOOM INTEGRITY AUDIT (PHASE 1 P0 CONTAINMENT — READ-ONLY)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Purpose:
//   Enumerate GovernorDecision (Loom) records affected by the two PHASE 0
//   findings, WITHOUT modifying any record:
//     F1 — direct writes outside the governance-controlled path (verdict
//          "APPROVED" outside the canonical enum, previousHash linkage breaks,
//          fabricated `sig-`/`pqc-` signature strings).
//     F2 — SHA-256 keyed digests mislabelled with an "ed25519:" prefix
//          (historical decisions; provable by failed real-signature
//          verification against the platform public key).
//
// Output:
//   docs/evidence/phase1/loom-integrity-audit-<date>.json  (machine-readable)
//   docs/evidence/phase1/loom-integrity-audit-<date>.md    (human-readable)
//
// Historical records are PRESERVED. This script never updates, deletes or
// rewrites evidence. New decisions (post-fix) are signed with real Ed25519.
//
// Usage: bun run scripts/audit-loom-integrity.ts

import { db } from "@/lib/db";
import { createHash } from "crypto";
import * as ed from "@noble/ed25519";
import { writeFileSync, mkdirSync } from "fs";
import { resolve } from "path";

const CANONICAL_VERDICTS = new Set(["ALLOW", "DENY", "CONDITIONAL", "ESCALATE", "PENDING"]);

// Dev fallback key mirrors src/lib/sgtx/crypto/platform-key.ts (dev DB only).
const DEV_PRIVATE_KEY_HEX = "9d2d2f2e2b3a4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e";
function getPrivateKey(): Uint8Array {
  const hex = process.env.SGTX_PLATFORM_KEY || DEV_PRIVATE_KEY_HEX;
  let keyHex = hex;
  if (keyHex.length !== 64) keyHex = createHash("sha256").update(keyHex).digest("hex");
  return new Uint8Array(Buffer.from(keyHex, "hex"));
}

function sha256(data: string): string {
  return "sha256:" + createHash("sha256").update(data).digest("hex");
}

interface Finding {
  decisionId: string;
  action: string;
  createdAt: string;
  issues: string[];
  detail: Record<string, unknown>;
}

async function main() {
  const decisions = await db.governorDecision.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  const privKey = getPrivateKey();
  const pubKey = await ed.getPublicKeyAsync(privKey);

  const findings: Finding[] = [];
  let expectedPrevious: string | null = null;
  const verdictCensus: Record<string, number> = {};
  const signatureCensus = { realEd25519: 0, mislabelledSha256: 0, fabricated: 0, other: 0, none: 0 };

  for (const d of decisions) {
    verdictCensus[d.verdict] = (verdictCensus[d.verdict] || 0) + 1;
    const issues: string[] = [];

    // F1a — verdict outside the canonical enum
    if (!CANONICAL_VERDICTS.has(d.verdict)) issues.push("verdict_outside_canonical_enum");

    // F1b — chain linkage break
    if (d.previousHash !== expectedPrevious) issues.push("previous_hash_linkage_break");

    // F1c / F2 — signature classification
    const sig = d.signature || "";
    let sigClass = "none";
    if (sig.startsWith("sig-") || sig.startsWith("pqc-")) {
      sigClass = "fabricated";
      issues.push("fabricated_signature_string");
    } else if (sig.startsWith("ed25519:")) {
      const sigHex = sig.slice("ed25519:".length);
      // An Ed25519 signature is 64 bytes (128 hex chars). The legacy sync
      // signer stored "ed25519:" + sha256-hex.slice(0,128) — but sha256 hex is
      // only 64 chars, so every legacy value is 32 bytes: definitively NOT an
      // Ed25519 signature. Classify by length first, then attempt real
      // verification for correctly-sized values.
      if (sigHex.length !== 128) {
        sigClass = "mislabelledSha256";
        issues.push("sha256_digest_mislabelled_ed25519");
      } else {
        const decisionJson = JSON.stringify({
          decisionId: d.decisionId, action: d.action, actorGtid: d.actorGtid,
          verdict: d.verdict, conditions: JSON.parse(d.conditions || "[]"), previousHash: d.previousHash,
        });
        try {
          const sigBytes = new Uint8Array(Buffer.from(sigHex, "hex"));
          const ok = await ed.verifyAsync(sigBytes, new TextEncoder().encode(decisionJson), pubKey);
          if (ok) {
            sigClass = "realEd25519";
          } else {
            sigClass = "mislabelledSha256";
            issues.push("sha256_digest_mislabelled_ed25519");
          }
        } catch {
          sigClass = "other";
          issues.push("signature_unparseable");
        }
      }
    } else if (sig.length > 0) {
      sigClass = "other";
    }
    signatureCensus[sigClass as keyof typeof signatureCensus] += 1;

    // F1d — fabricated pqc signature
    if (d.pqcSignature && String(d.pqcSignature).startsWith("pqc-")) issues.push("fabricated_pqc_signature");

    if (issues.length > 0) {
      findings.push({
        decisionId: d.decisionId,
        action: d.action,
        createdAt: d.createdAt.toISOString(),
        issues,
        detail: {
          verdict: d.verdict,
          storedPreviousHash: d.previousHash,
          expectedPreviousHash: expectedPrevious,
          loomHash: d.loomHash,
          signatureClass: sigClass,
          pqcSignature: d.pqcSignature,
        },
      });
    }
    expectedPrevious = d.loomHash;
  }

  const report = {
    generatedAt: new Date().toISOString(),
    mode: "READ-ONLY AUDIT — no records modified",
    findingF1: "Direct writes outside governance-controlled path (verdict/chain/signature fabrication)",
    findingF2: 'SHA-256 keyed digests mislabelled with "ed25519:" prefix (historical)',
    totalDecisions: decisions.length,
    affectedRecords: findings.length,
    verdictCensus,
    signatureCensus,
    findings,
  };

  const outDir = resolve(process.cwd(), "docs/evidence/phase1");
  mkdirSync(outDir, { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  writeFileSync(resolve(outDir, `loom-integrity-audit-${date}.json`), JSON.stringify(report, null, 2));

  const md = [
    `# Loom Integrity Audit — ${date}`,
    "",
    "**Mode:** READ-ONLY. No records were modified, deleted or rewritten.",
    "**Scope:** All GovernorDecision (Loom) records in the connected database.",
    "",
    "## Summary",
    "",
    `| Metric | Value |`,
    `|---|---|`,
    `| Total decisions audited | ${report.totalDecisions} |`,
    `| Affected records (F1/F2) | ${report.affectedRecords} |`,
    `| Verdicts outside canonical enum | ${findings.filter((f) => f.issues.includes("verdict_outside_canonical_enum")).length} |`,
    `| Chain linkage breaks | ${findings.filter((f) => f.issues.includes("previous_hash_linkage_break")).length} |`,
    `| Fabricated signature strings | ${findings.filter((f) => f.issues.includes("fabricated_signature_string")).length} |`,
    `| SHA-256 digests mislabelled ed25519 | ${findings.filter((f) => f.issues.includes("sha256_digest_mislabelled_ed25519")).length} |`,
    `| Real Ed25519 signatures (post-fix) | ${signatureCensus.realEd25519} |`,
    "",
    "## Verdict census",
    "",
    ...Object.entries(verdictCensus).map(([v, n]) => `- \`${v}\`: ${n}`),
    "",
    "## Signature census",
    "",
    ...Object.entries(signatureCensus).map(([c, n]) => `- \`${c}\`: ${n}`),
    "",
    "## Affected records (historical — preserved as evidence, not rewritten)",
    "",
    ...(findings.length === 0
      ? ["_None._"]
      : [
          "| Decision ID | Action | Created | Issues |",
          "|---|---|---|---|",
          ...findings.map((f) => `| ${f.decisionId} | ${f.action} | ${f.createdAt} | ${f.issues.join(", ")} |`),
        ]),
    "",
    "## Disposition",
    "",
    "- Historical affected records are **preserved immutably** per the evidence rules (corrections are linked events, never rewrites).",
    "- New decisions are created only via `governorDecide()` with real Ed25519 signatures (see PHASE-01 report).",
    "- Consolidation of the remaining legacy direct-writer modules into the Governor path is scheduled for PHASE 5 (see LOOM_REMEDIATION.md).",
  ].join("\n");
  writeFileSync(resolve(outDir, `loom-integrity-audit-${date}.md`), md);

  console.log(`[loom-audit] decisions=${decisions.length} affected=${findings.length}`);
  console.log(`[loom-audit] verdictCensus=${JSON.stringify(verdictCensus)}`);
  console.log(`[loom-audit] signatureCensus=${JSON.stringify(signatureCensus)}`);
  console.log(`[loom-audit] report: docs/evidence/phase1/loom-integrity-audit-${date}.{json,md}`);
}

main()
  .catch((err) => { console.error("[loom-audit] FAILED:", err); process.exit(1); })
  .finally(() => process.exit(0));

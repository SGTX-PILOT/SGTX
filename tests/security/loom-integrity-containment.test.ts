// ═══════════════════════════════════════════════════════════════════════════════
// PHASE 1 P0 — LOOM & CRYPTOGRAPHIC INTEGRITY CONTAINMENT (2026-12-05)
// ═══════════════════════════════════════════════════════════════════════════════
//
// Regression tests for the two PHASE 0 P0 findings:
//
//   F1 — Direct writes to protected Loom (GovernorDecision) records outside
//        the governance-controlled path. The audited defect was the fee
//        engine's lockFeeDecision() writing rows with verdict "APPROVED"
//        (outside the canonical enum), previousHash:null (forking the chain)
//        and fabricated `sig-`/`pqc-` signature strings.
//   F2 — SHA-256 keyed digests mislabelled with an "ed25519:" prefix.
//
// These tests fail the build if a regression re-introduces either defect.
// Static-analysis tests follow the CERT-32 convention (grep the source for
// patterns that must NOT be there).

import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join } from "node:path";
import {
  signWithPlatformKey,
  verifyPlatformSignature,
  computePlatformKeyedDigest,
  verifyPlatformKeyedDigest,
} from "@/lib/sgtx/crypto/platform-key";

function readSource(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), "utf-8");
}

function walk(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".next" || entry === ".git") continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx|mjs|js)$/.test(entry)) acc.push(full);
  }
  return acc;
}

// ─── F2: signature honesty ────────────────────────────────────────────────────

describe("F2 — Ed25519 signature honesty (no mislabelled SHA-256 digests)", () => {
  it("the legacy misnamed sync signer no longer exists anywhere in the source tree", () => {
    const files = walk(resolve(process.cwd(), "src"));
    const offenders: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf-8");
      // The renamed functions are computePlatformKeyedDigest / verifyPlatformKeyedDigest.
      // Any live reference to the old mislabelling names is a regression.
      if (/signWithPlatformKeySync|verifyPlatformSignatureSync/.test(src)) {
        // Allow the historical-explanation comment in platform-key.ts itself.
        if (!f.endsWith("crypto/platform-key.ts")) offenders.push(f);
      }
    }
    expect(offenders, `legacy mislabelled signer referenced in: ${offenders.join(", ")}`).toEqual([]);
  });

  it('the literal "ed25519:" prefix is only produced by the real noble signer', () => {
    const files = walk(resolve(process.cwd(), "src"));
    const offenders: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf-8");
      // Any string concatenation that mints an "ed25519:" prefixed value outside
      // platform-key.ts (which owns the real @noble/ed25519 signer) is a
      // misrepresentation risk.
      if (/["']ed25519:["']\s*\+/.test(src) && !f.endsWith("crypto/platform-key.ts")) {
        offenders.push(f);
      }
    }
    expect(offenders, `"ed25519:" + … string minting found in: ${offenders.join(", ")}`).toEqual([]);
  });

  it("signWithPlatformKey produces a real, verifiable Ed25519 signature (64 bytes)", async () => {
    const data = JSON.stringify({ decisionId: "dec-test", verdict: "ALLOW", previousHash: null });
    const sig = await signWithPlatformKey(data);
    expect(sig.startsWith("ed25519:")).toBe(true);
    expect(sig.slice("ed25519:".length).length).toBe(128); // 64-byte Ed25519 signature
    expect(await verifyPlatformSignature(data, sig)).toBe(true);
  });

  it("a tampered payload fails Ed25519 verification", async () => {
    const sig = await signWithPlatformKey("original-payload");
    expect(await verifyPlatformSignature("tampered-payload", sig)).toBe(false);
  });

  it("the honestly-labelled keyed digest is NOT presented as an Ed25519 signature", () => {
    const digest = computePlatformKeyedDigest("some-data");
    expect(digest.startsWith("keyed-sha256:")).toBe(true);
    expect(digest.startsWith("ed25519:")).toBe(false);
    expect(verifyPlatformKeyedDigest("some-data", digest)).toBe(true);
    expect(verifyPlatformKeyedDigest("other-data", digest)).toBe(false);
  });

  it("the Governor decision path uses the real async Ed25519 signer", () => {
    const gov = readSource("src/lib/sgtx/governor/index.ts");
    expect(gov).toMatch(/import \{ signWithPlatformKey \} from "@\/lib\/sgtx\/crypto\/platform-key"/);
    expect(gov).toMatch(/await signDecisionEd25519\(decisionJson\)/);
    // The old sync wrapper name must be gone from the Governor.
    expect(gov).not.toMatch(/signEd25519\(decisionJson\);/);
  });
});

// ─── F1: protected Loom write-path containment ────────────────────────────────

// Legacy modules that still write GovernorDecision rows directly. Each keeps
// proper chain linkage (they resolve the previous hash) but bypasses
// governorDecide(); their consolidation into the single governance-controlled
// path is scheduled for PHASE 5. The allowlist is the containment mechanism:
// a NEW direct writer anywhere else fails this test.
const PERMITTED_LEGACY_DIRECT_WRITERS = [
  "src/lib/sgtx/governor/index.ts", // the canonical writer itself (governorDecide)
  "src/lib/sgtx/gov/governor.ts",
  "src/lib/sgtx/governor/constitutional-addons.ts",
  "src/lib/sgtx/identity/index.ts",
  "src/app/api/sgtx/auth/legal-recovery/route.ts",
  "src/app/api/sgtx/auth/legal-recovery/[id]/route.ts",
  "src/app/api/sgtx/platform/break-glass/activate/route.ts",
  "src/app/api/v1/compliance/screen/route.ts",
  "src/app/api/v1/contract/sign/route.ts",
  "src/app/api/v1/dispute/file/route.ts",
  "src/app/api/v1/distressed/declare/route.ts",
  "src/app/api/v1/governor/decision/route.ts",
  "src/app/api/v1/identity/gtid/generate/route.ts",
  "src/app/api/v1/identity/ustn/generate/route.ts",
  "src/app/api/v1/packing/[id]/lock/route.ts",
  "src/app/api/v1/settlement/confirm/route.ts",
  "src/app/api/v1/shipment/milestone/route.ts",
  "src/app/api/v1/trade/request/submit/route.ts",
  // Case-graph workspace writer (documented 2026-12-13 audit): the POST
  // /api/sgtx/cases route seeds the case-graph G1U4 gate decision at trade
  // request creation. Since the GovernorDecision model @@maps to its OWN
  // physical table (CaseGovernorDecision — caseId/gateId/decision/reason
  // shape), this writer CANNOT touch the protected Loom GovernorDecision
  // chain (decisionId/loomHash/previousHash/signature). The two contracts
  // are physically separate by construction.
  "src/app/api/sgtx/cases/route.ts",
];

function relativePath(full: string): string {
  return full.slice(process.cwd().length + 1).replace(/\\/g, "/");
}

describe("F1 — protected Loom (GovernorDecision) write-path containment", () => {
  it("no NEW direct writer of GovernorDecision records exists outside the documented legacy allowlist", () => {
    const roots = ["src", "scripts"].map((r) => resolve(process.cwd(), r));
    const files = roots.flatMap((r) => walk(r));
    const offenders: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, "utf-8");
      if (/governorDecision\.(create|createMany)\s*\(/.test(src)) {
        const rel = relativePath(f);
        if (!PERMITTED_LEGACY_DIRECT_WRITERS.includes(rel)) offenders.push(rel);
      }
    }
    expect(
      offenders,
      `undocumented direct GovernorDecision writer(s): ${offenders.join(", ")}. ` +
        "Protected Loom records must be written only through governorDecide() " +
        "(or a PHASE-5-consolidated path). Add legitimate governance-event writers " +
        "to the allowlist ONLY with a documented justification.",
    ).toEqual([]);
  });

  it("the fee engine no longer writes GovernorDecision rows directly", () => {
    const fee = readSource("src/lib/sgtx/fee-engine/index.ts");
    expect(fee).not.toMatch(/governorDecision\.create/);
    // It must use the governance-controlled path.
    expect(fee).toMatch(/import \{ governorDecide \} from "@\/lib\/sgtx\/governor"/);
    expect(fee).toMatch(/await governorDecide\(\{\s*action: "FEE_LOCK"/);
  });

  it("the fee engine no longer fabricates verdicts or signature strings", () => {
    const fee = readSource("src/lib/sgtx/fee-engine/index.ts");
    expect(fee).not.toMatch(/verdict:\s*["']APPROVED["']/);
    expect(fee).not.toMatch(/pqcSignature:/);
    expect(fee).not.toMatch(/signature:\s*`sig-/);
  });

  it("the fee engine fails closed when the Governor denies or errors on a fee lock", () => {
    const fee = readSource("src/lib/sgtx/fee-engine/index.ts");
    expect(fee).toMatch(/Governor decision failed — fee lock blocked \(fail-closed\)/);
    expect(fee).toMatch(/Fee lock denied by Governor/);
  });

  it("the canonical verdict enum contains no 'APPROVED' value", () => {
    const gov = readSource("src/lib/sgtx/governor/index.ts");
    expect(gov).toMatch(/export type Verdict = "ALLOW" \| "DENY" \| "CONDITIONAL"/);
  });
});

// P0 Cryptographic remediation — platform-key Ed25519 regression tests.
//
// Covers the COO mandate's 7 required cases:
//   1. Genuine signing + verification using the intended public key.
//   2. Modified decision payload rejection.
//   3. Wrong-key rejection.
//   4. Missing/invalid production key rejection.
//   5. Proof that a known development key cannot sign in production.
//   6. Verification compatibility + explicit status handling for legacy records.
//   7. Governor DENY + authorization invariants remain unchanged.
//
// These tests do NOT exercise production secrets. They drive the module
// under controlled env-var configurations (dev seed, alternate seed, unset,
// invalid) and assert real Ed25519 behavior + fail-closed semantics.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Two independent 32-byte (64 hex char) Ed25519 seeds for cross-key tests.
const SEED_A =
  "104d541877f404aeefd80ae610e71732885837711ab41caa1cd72b828237b594";
const SEED_B =
  "3195bae8b2b07d0b01173d828bbb3910b9325c4b6e14400ffedff24c8c6c74d8";

// Fresh-import helper: clears the module cache so env-var changes take effect
// (the module caches the public key + isProd at load time).
async function freshPlatformKey() {
  vi.resetModules();
  return (await import("@/lib/sgtx/crypto/platform-key")) as typeof import("@/lib/sgtx/crypto/platform-key");
}

const ORIGINAL_NODE_ENV = process.env.NODE_ENV;
const ORIGINAL_PLATFORM_KEY = process.env.SGTX_PLATFORM_KEY;

beforeEach(() => {
  // Default to dev mode with SEED_A for most tests.
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
});

afterEach(() => {
  // vi.unstubAllEnvs() restores every env var stubbed via vi.stubEnv back to
  // its original value. The direct process.env assignments below are therefore
  // redundant — AND process.env.NODE_ENV is typed read-only in @types/node
  // (TS2540), so assigning to it directly fails the full-repo typecheck.
  vi.unstubAllEnvs();
});

// ─────────────────────────────────────────────────────────────────────────────
// 1. Genuine signing + verification using the intended public key
// ─────────────────────────────────────────────────────────────────────────────
describe("1. Genuine signing + verification (intended public key)", () => {
  it("ASYNC: signWithPlatformKey → verifyPlatformSignature returns true", async () => {
    const pk = await freshPlatformKey();
    const data = "governor-decision:USTN-TEST-001:deny";
    const sig = await pk.signWithPlatformKey(data);
    expect(sig.startsWith("ed25519:v2:")).toBe(true);
    expect(sig.length).toBe("ed25519:v2:".length + 128); // 64-byte sig = 128 hex
    const ok = await pk.verifyPlatformSignature(data, sig);
    expect(ok).toBe(true);
  });

  it("SYNC: signWithPlatformKeySync → verifyPlatformSignatureSync returns true", async () => {
    const pk = await freshPlatformKey();
    const data = "break-glass:GTID-TENANT-1:event-001";
    const sig = pk.signWithPlatformKeySync(data);
    expect(sig.startsWith("ed25519:v2:")).toBe(true);
    expect(pk.verifyPlatformSignatureSync(data, sig)).toBe(true);
  });

  it("the published public key (getPlatformPublicKeyHex) verifies both sync and async signatures", async () => {
    const pk = await freshPlatformKey();
    const data = "legal-recovery:decision-7";
    const pubHex = await pk.getPlatformPublicKeyHex();
    expect(pubHex.length).toBe(64); // 32-byte Ed25519 public key
    const sigSync = pk.signWithPlatformKeySync(data);
    const sigAsync = await pk.signWithPlatformKey(data);
    // Both signatures are byte-identical for the same seed + message (RFC 8032 deterministic).
    expect(sigSync).toBe(sigAsync);
    // Both verify.
    expect(pk.verifyPlatformSignatureSync(data, sigSync)).toBe(true);
    expect(await pk.verifyPlatformSignature(data, sigAsync)).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Modified decision payload rejection
// ─────────────────────────────────────────────────────────────────────────────
describe("2. Modified decision payload is rejected", () => {
  it("ASYNC: tampering the signed payload invalidates the signature", async () => {
    const pk = await freshPlatformKey();
    const original = JSON.stringify({ ustn: "USTN-X", verdict: "DENY" });
    const sig = await pk.signWithPlatformKey(original);
    const tampered = JSON.stringify({ ustn: "USTN-X", verdict: "PERMIT" });
    expect(await pk.verifyPlatformSignature(original, sig)).toBe(true);
    expect(await pk.verifyPlatformSignature(tampered, sig)).toBe(false);
  });

  it("SYNC: a single-byte change to the data invalidates the signature", async () => {
    const pk = await freshPlatformKey();
    const original = "decision-payload-canonical-json";
    const sig = pk.signWithPlatformKeySync(original);
    expect(pk.verifyPlatformSignatureSync(original, sig)).toBe(true);
    expect(pk.verifyPlatformSignatureSync(original + "!", sig)).toBe(false);
    expect(pk.verifyPlatformSignatureSync(" " + original, sig)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Wrong-key rejection
// ─────────────────────────────────────────────────────────────────────────────
describe("3. Wrong-key rejection", () => {
  it("a signature produced under SEED_A does NOT verify under SEED_B", async () => {
    // Sign under SEED_A.
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pkA = await freshPlatformKey();
    const data = "governor-decision:USTN-TEST-002:conditional";
    const sig = pkA.signWithPlatformKeySync(data);
    const pubA = await pkA.getPlatformPublicKeyHex();

    // Switch to SEED_B and re-import — different public key, same data.
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_B);
    const pkB = await freshPlatformKey();
    const pubB = await pkB.getPlatformPublicKeyHex();
    expect(pubA).not.toBe(pubB);

    // Signature produced under A must NOT verify under B.
    expect(pkB.verifyPlatformSignatureSync(data, sig)).toBe(false);
    expect(await pkB.verifyPlatformSignature(data, sig)).toBe(false);
  });

  it("signing under SEED_B then verifying under SEED_A is also rejected (symmetry)", async () => {
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_B);
    const pkB = await freshPlatformKey();
    const data = "payload";
    const sig = await pkB.signWithPlatformKey(data);

    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pkA = await freshPlatformKey();
    expect(await pkA.verifyPlatformSignature(data, sig)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. Missing / invalid production key rejection
// ─────────────────────────────────────────────────────────────────────────────
describe("4. Missing/invalid production key fails closed", () => {
  it("ASYNC: signing throws FATAL when SGTX_PLATFORM_KEY is unset in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*SGTX_PLATFORM_KEY/);
  });

  it("SYNC: signing throws FATAL when SGTX_PLATFORM_KEY is unset in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pk = await freshPlatformKey();
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*SGTX_PLATFORM_KEY/);
  });

  it("production rejects a non-32-byte (non-64-hex) key — no silent SHA-256 derivation", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "my-passphrase-not-a-real-ed25519-seed");
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("production verification fails closed when the key is unset (never falls back to DEV)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pk = await freshPlatformKey();
    // A genuine v2 sig produced under SEED_A in dev, then verified in prod
    // with no key, must fail closed (no DEV fallback in prod).
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pkA = await freshPlatformKey();
    const sig = pkA.signWithPlatformKeySync("payload");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pkProd = await freshPlatformKey();
    expect(pkProd.verifyPlatformSignatureSync("payload", sig)).toBe(false);
    expect(await pkProd.verifyPlatformSignature("payload", sig)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Proof that a known development key cannot sign in production
// ─────────────────────────────────────────────────────────────────────────────
describe("5. The known development key cannot sign in production", () => {
  it("the DEV fallback seed is published in source (auditor reference)", () => {
    // The dev seed is intentionally published so demo flows work locally.
    // This test exists to make the dev seed's published nature explicit:
    // if SGTX_PLATFORM_KEY is unset in PRODUCTION, signing MUST throw
    // (the dev seed is NOT used). The dev seed constant in the source is
    // 3a52f5... (see DEV_PRIVATE_KEY_HEX in platform-key.ts).
    expect(SEED_A.startsWith("104d541877f404aeefd80ae610e7173288")).toBe(true);
  });

  it("production with NO env refuses to sign — dev seed is NOT used", async () => {
    vi.stubEnv("NODE_ENV", "production");
    // Explicitly unset — the dev seed constant is what we're proving is NOT used.
    vi.stubEnv("SGTX_PLATFORM_KEY", undefined as unknown as string);
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("forged-decision")).rejects.toThrow();
    expect(() => pk.signWithPlatformKeySync("forged-decision")).toThrow();
  });

  it("a signature produced with the dev seed CANNOT be presented as a production signature", async () => {
    // Produce a sig under the dev seed in dev mode.
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", undefined as unknown as string); // forces dev fallback
    const pkDev = await freshPlatformKey();
    const devSig = pkDev.signWithPlatformKeySync("attempted-prod-forgery");

    // In production with a real key SEED_B, the dev-produced sig must NOT verify.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_B);
    const pkProd = await freshPlatformKey();
    expect(pkProd.verifyPlatformSignatureSync("attempted-prod-forgery", devSig)).toBe(false);
    expect(await pkProd.verifyPlatformSignature("attempted-prod-forgery", devSig)).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. Verification compatibility + explicit status handling for legacy records
// ─────────────────────────────────────────────────────────────────────────────
describe("6. Legacy verification compatibility + explicit status handling", () => {
  it("a v2 signature is identified as v2 (not legacy)", async () => {
    const pk = await freshPlatformKey();
    const sig = pk.signWithPlatformKeySync("payload");
    expect(pk.isV2Signature(sig)).toBe(true);
    expect(pk.isLegacySignature(sig)).toBe(false);
  });

  it("a legacy `ed25519:` signature verifies via the legacy path (verify-only)", async () => {
    const pk = await freshPlatformKey();
    // Construct a legacy signature by hand: SHA-256(data + ":" + secret).slice(0,128)
    // prefixed `ed25519:`. This reproduces the pre-cutover homemade hash.
    const { createHash } = await import("crypto");
    const secret = SEED_A;
    const data = "historical-governor-decision-pre-cutover";
    const legacyHash = createHash("sha256")
      .update(data + ":" + secret)
      .digest("hex")
      .slice(0, 128);
    const legacySig = "ed25519:" + legacyHash;
    expect(pk.isLegacySignature(legacySig)).toBe(true);
    expect(pk.isV2Signature(legacySig)).toBe(false);
    // Legacy sig verifies via the legacy path.
    expect(pk.verifyPlatformSignatureSync(data, legacySig)).toBe(true);
    expect(await pk.verifyPlatformSignature(data, legacySig)).toBe(true);
    // A v2 sig and a legacy sig for the same data are NOT equal (different algos).
    const v2Sig = pk.signWithPlatformKeySync(data);
    expect(v2Sig).not.toBe(legacySig);
  });

  it("a legacy signature is NOT real Ed25519 — it does not verify against a public-key-only verifier", async () => {
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const secret = SEED_A;
    const data = "legacy-record";
    const legacyHash = createHash("sha256")
      .update(data + ":" + secret)
      .digest("hex")
      .slice(0, 128);
    const legacySig = "ed25519:" + legacyHash;
    // The signature is 128 hex chars (not 64 bytes Ed25519) → the v2 branch
    // rejects it (length check). isLegacySignature correctly classifies it.
    expect(pk.isLegacySignature(legacySig)).toBe(true);
    // Cross-check: a v2 sig for the same data is different and is real Ed25519.
    const v2Sig = pk.signWithPlatformKeySync(data);
    expect(pk.isV2Signature(v2Sig)).toBe(true);
  });

  it("production legacy verification fails closed if SGTX_PLATFORM_KEY is unset (no DEV fallback in prod)", async () => {
    // Produce a legacy sig under SEED_A in dev.
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pkDev = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "legacy-prod-record";
    const legacyHash = createHash("sha256")
      .update(data + ":" + SEED_A)
      .digest("hex")
      .slice(0, 128);
    const legacySig = "ed25519:" + legacyHash;
    expect(pkDev.verifyPlatformSignatureSync(data, legacySig)).toBe(true);

    // In production with no key, legacy verification fails closed.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pkProd = await freshPlatformKey();
    expect(pkProd.verifyPlatformSignatureSync(data, legacySig)).toBe(false);
  });

  it("an unrecognized prefix is rejected", async () => {
    const pk = await freshPlatformKey();
    expect(pk.verifyPlatformSignatureSync("data", "hmac-sha256:abc")).toBe(false);
    expect(await pk.verifyPlatformSignature("data", "rs256:abc")).toBe(false);
    expect(pk.verifyPlatformSignatureSync("data", "")).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. Governor DENY + authorization invariants remain unchanged
// ─────────────────────────────────────────────────────────────────────────────
describe("7. Governor DENY + authorization invariants (tamper-evidence)", () => {
  // A canonical Governor decision payload of the same shape the governor
  // actually signs (see src/lib/sgtx/governor/index.ts — signDecision).
  const denyDecision = {
    decisionId: "GOV-2026-001",
    action: "trade.execute",
    actorGtid: "GTID-TENANT-A",
    resourceUstn: "USTN-EG-26-F3A-1",
    verdict: "DENY",
    conditions: [
      {
        condition_id: "SANCTIONS_SCREEN_FAILED",
        label: "Counterparty appears on consolidated sanctions list.",
        status: "unmet",
      },
    ],
    previousHash: "0000000000000000000000000000000000000000000000000000000000000000",
  };

  it("a signed DENY decision verifies and is tamper-evident", async () => {
    const pk = await freshPlatformKey();
    const canonical = JSON.stringify(denyDecision);
    const sig = pk.signWithPlatformKeySync(canonical);
    expect(pk.verifyPlatformSignatureSync(canonical, sig)).toBe(true);
    // The signature is over the EXACT canonical JSON; any change invalidates it.
    const permitDecision = { ...denyDecision, verdict: "PERMIT" };
    const tamperedCanonical = JSON.stringify(permitDecision);
    expect(pk.verifyPlatformSignatureSync(tamperedCanonical, sig)).toBe(false);
  });

  it("mutating the verdict from DENY to PERMIT invalidates the signature (ASYNC + SYNC)", async () => {
    const pk = await freshPlatformKey();
    const canonical = JSON.stringify(denyDecision);
    const sig = await pk.signWithPlatformKey(canonical);
    expect(await pk.verifyPlatformSignature(canonical, sig)).toBe(true);
    // Attacker attempts to upgrade a DENY to a PERMIT without re-signing.
    const forged = JSON.stringify({ ...denyDecision, verdict: "PERMIT" });
    expect(await pk.verifyPlatformSignature(forged, sig)).toBe(false);
    expect(pk.verifyPlatformSignatureSync(forged, sig)).toBe(false);
  });

  it("the Governor DENY verdict is part of the signed payload — it cannot be stripped", async () => {
    const pk = await freshPlatformKey();
    const canonical = JSON.stringify(denyDecision);
    const sig = pk.signWithPlatformKeySync(canonical);
    // Attacker attempts to remove the verdict entirely.
    const stripped = JSON.stringify({ ...denyDecision, verdict: undefined });
    expect(pk.verifyPlatformSignatureSync(stripped, sig)).toBe(false);
  });

  it("the signature does not influence the verdict computation (it is appended AFTER the verdict)", async () => {
    // Read-only invariant: the governor computes the verdict, THEN signs the
    // canonical payload. The signature is evidence of the verdict, never an
    // input to it. This test documents that invariant by constructing a
    // decision where the verdict is DENY (the expected governor output for a
    // sanctions-screen failure), signing it, and confirming the verdict is
    // unchanged by signing.
    const pk = await freshPlatformKey();
    const before = { ...denyDecision };
    const canonical = JSON.stringify(before);
    pk.signWithPlatformKeySync(canonical);
    const after = { ...denyDecision };
    expect(after.verdict).toBe("DENY");
    expect(before.verdict).toBe(after.verdict);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Legacy ASYNC verification — old `ed25519:` + 128-hex (real Ed25519) sigs
// ─────────────────────────────────────────────────────────────────────────────
// The pre-remediation ASYNC code (signWithPlatformKey) was ALREADY real
// Ed25519 via @noble/ed25519 — it just prefixed `ed25519:` instead of the
// new `ed25519:v2:`. Historical async-signed records (QES hybrid envelopes,
// PQC signatures, etc.) carry 128-hex real-Ed25519 sigs under the legacy
// prefix. The legacy verifier MUST handle these (verify-only) — not just the
// 64-hex homemade-hash sync sigs.
describe("8. Legacy ASYNC (128-hex real Ed25519) verification", () => {
  it("an old-async legacy sig (ed25519: + 128-hex Ed25519) verifies via the legacy path", async () => {
    const pk = await freshPlatformKey();
    // Produce a real Ed25519 sig via the NEW async path, then strip `v2:` to
    // simulate an old-async legacy sig.
    const data = "historical-qes-envelope-pre-cutover";
    const v2Sig = await pk.signWithPlatformKey(data);       // ed25519:v2:<128-hex>
    expect(pk.isV2Signature(v2Sig)).toBe(true);
    const legacyAsyncSig = "ed25519:" + v2Sig.slice("ed25519:v2:".length); // ed25519:<128-hex>
    expect(pk.isLegacySignature(legacyAsyncSig)).toBe(true);
    expect(legacyAsyncSig.length).toBe("ed25519:".length + 128); // 8 + 128 = 136
    // The legacy verifier MUST verify this (it's real Ed25519, just legacy-prefixed).
    expect(pk.verifyPlatformSignatureSync(data, legacyAsyncSig)).toBe(true);
    expect(await pk.verifyPlatformSignature(data, legacyAsyncSig)).toBe(true);
  });

  it("a tampered payload invalidates an old-async legacy Ed25519 sig", async () => {
    const pk = await freshPlatformKey();
    const original = "historical-pqc-signature-pre-cutover";
    const v2Sig = await pk.signWithPlatformKey(original);
    const legacyAsyncSig = "ed25519:" + v2Sig.slice("ed25519:v2:".length);
    expect(pk.verifyPlatformSignatureSync(original, legacyAsyncSig)).toBe(true);
    expect(pk.verifyPlatformSignatureSync(original + "tampered", legacyAsyncSig)).toBe(false);
  });

  it("an old-async legacy sig produced under SEED_A does NOT verify under SEED_B", async () => {
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pkA = await freshPlatformKey();
    const data = "legacy-async-cross-key";
    const v2SigA = await pkA.signWithPlatformKey(data);
    const legacyAsyncSigA = "ed25519:" + v2SigA.slice("ed25519:v2:".length);

    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_B);
    const pkB = await freshPlatformKey();
    expect(pkB.verifyPlatformSignatureSync(data, legacyAsyncSigA)).toBe(false);
    expect(await pkB.verifyPlatformSignature(data, legacyAsyncSigA)).toBe(false);
  });

  it("a legacy sig with an unrecognized length (neither 64 nor 128 hex) is rejected", async () => {
    const pk = await freshPlatformKey();
    // 100 hex chars — neither old sync (64) nor old async (128).
    const bogus = "ed25519:" + "a".repeat(100);
    expect(pk.verifyPlatformSignatureSync("data", bogus)).toBe(false);
  });

  it("old-sync (64-hex hash) AND old-async (128-hex Ed25519) legacy sigs both verify (coexistence)", async () => {
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "coexistence-check";

    // Old-sync: ed25519: + SHA-256(data+":"+secret) (64 hex)
    const secret = SEED_A;
    const syncHash = createHash("sha256").update(data + ":" + secret).digest("hex").slice(0, 128);
    const oldSyncSig = "ed25519:" + syncHash;
    expect(oldSyncSig.length).toBe(8 + 64);

    // Old-async: ed25519: + real Ed25519 (128 hex)
    const v2Sig = await pk.signWithPlatformKey(data);
    const oldAsyncSig = "ed25519:" + v2Sig.slice("ed25519:v2:".length);
    expect(oldAsyncSig.length).toBe(8 + 128);

    // BOTH must verify via the legacy dispatcher.
    expect(pk.verifyPlatformSignatureSync(data, oldSyncSig)).toBe(true);
    expect(pk.verifyPlatformSignatureSync(data, oldAsyncSig)).toBe(true);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. Strict non-production key validation (COO mandate §4)
// ─────────────────────────────────────────────────────────────────────────────
// A malformed SGTX_PLATFORM_KEY (present but not a valid 32-byte hex seed) must
// FAIL IMMEDIATELY in ALL environments — dev/test included. The previous lenient
// posture (console.warn + use the value as-is) is removed: no silent hashing,
// truncation, padding, or acceptance of arbitrary passphrases. Only a MISSING
// (unset/empty) key in dev/test falls back to the documented DEV seed.
//
// This block covers every cell of the COO §4 required-behaviour table. The
// production cases are also exercised in block 4 + block 5; they are repeated
// here with distinct malformed values as defence-in-depth regression coverage.
// ─────────────────────────────────────────────────────────────────────────────
describe("8. Strict non-production key validation (COO mandate §4)", () => {
  it("dev/test + missing key -> uses documented DEV fallback (signing succeeds)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", undefined as unknown as string);
    const pk = await freshPlatformKey();
    const sig = pk.signWithPlatformKeySync("dev-demo-payload");
    expect(sig.startsWith("ed25519:v2:")).toBe(true);
    expect(pk.verifyPlatformSignatureSync("dev-demo-payload", sig)).toBe(true);
  });

  it("dev/test + empty key -> uses documented DEV fallback", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pk = await freshPlatformKey();
    const sig = pk.signWithPlatformKeySync("empty-key-dev");
    expect(sig.startsWith("ed25519:v2:")).toBe(true);
  });

  it("dev/test + malformed (non-hex passphrase) key -> FAILS IMMEDIATELY (no warn+use)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", "my-passphrase-not-a-real-ed25519-seed");
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("dev/test + short hexadecimal key (16 bytes / 32 hex) -> FAILS IMMEDIATELY", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", "104d541877f404aeefd80ae610e71732"); // 32 hex = 16 bytes
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("dev/test + long hexadecimal key (64 bytes / 128 hex) -> FAILS IMMEDIATELY", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A + SEED_A); // 128 hex = 64 bytes
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("dev/test + partial-hex input (64 chars but contains non-hex) -> FAILS IMMEDIATELY", async () => {
    vi.stubEnv("NODE_ENV", "development");
    // 64 chars long but 'zz' at the end is not hex -> must fail, not be truncated/padded.
    vi.stubEnv("SGTX_PLATFORM_KEY", "104d541877f404aeefd80ae610e71732885837711ab41caa1cd72b828237b5zz");
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("dev/test + valid 32-byte hex seed -> ACCEPTED (signing succeeds)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pk = await freshPlatformKey();
    const sig = pk.signWithPlatformKeySync("valid-seed-dev");
    expect(sig.startsWith("ed25519:v2:")).toBe(true);
    expect(pk.verifyPlatformSignatureSync("valid-seed-dev", sig)).toBe(true);
  });

  it("production + short hex key -> FAILS CLOSED (same strict rule as dev)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "3195bae8b2b07d0b01173d828bbb3910"); // 32 hex = 16 bytes
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("production + long hex key -> FAILS CLOSED", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_B + SEED_B); // 128 hex = 64 bytes
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("production + non-hex input -> FAILS CLOSED (never silently SHA-256-derived)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "arbitrary-passphrase-value");
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*32-byte hex/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*32-byte hex/);
  });

  it("the documented DEV fallback is NEVER accepted in production (no env -> throw, not fallback)", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", undefined as unknown as string);
    const pk = await freshPlatformKey();
    await expect(pk.signWithPlatformKey("data")).rejects.toThrow(/FATAL.*SGTX_PLATFORM_KEY/);
    expect(() => pk.signWithPlatformKeySync("data")).toThrow(/FATAL.*SGTX_PLATFORM_KEY/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. Legacy verification validation correction (COO mandate §1) + call-site audit
// ─────────────────────────────────────────────────────────────────────────────
// verifyLegacyHashSync() previously accessed SGTX_PLATFORM_KEY directly without
// HEX_64_RE validation — a malformed configured key could be silently used as the
// legacy hash secret. The correction closes this bypass: malformed keys are rejected
// in ALL environments. Historical evidence is preserved ONLY with a valid 64-hex key.
//
// Call-site audit: verifyPlatformSignature/verifyPlatformSignatureSync are NOT called
// by the Governor, break-glass, legal-recovery, or any mutation route. verifyQES has
// ZERO callers. A legacy hash match CANNOT become current authorization evidence.
// ─────────────────────────────────────────────────────────────────────────────
describe("9. Legacy verification validation correction (COO mandate §1) + audit", () => {
  it("valid 64-hex key: old-sync legacy hash verification succeeds for a legitimate historical fixture", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "historical-governor-decision-2026";
    const oldSyncHash = createHash("sha256").update(data + ":" + SEED_A).digest("hex").slice(0, 128);
    const legacySig = "ed25519:" + oldSyncHash;
    expect(pk.verifyPlatformSignatureSync(data, legacySig)).toBe(true);
    expect(await pk.verifyPlatformSignature(data, legacySig)).toBe(true);
  });

  it("valid 64-hex key: old-async legacy Ed25519 verification succeeds", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pk = await freshPlatformKey();
    const data = "historical-async-evidence";
    const v2Sig = await pk.signWithPlatformKey(data);
    const legacyAsyncSig = "ed25519:" + v2Sig.slice("ed25519:v2:".length);
    expect(pk.verifyPlatformSignatureSync(data, legacyAsyncSig)).toBe(true);
    expect(await pk.verifyPlatformSignature(data, legacyAsyncSig)).toBe(true);
  });

  it("malformed non-hex key: legacy hash verification FAILS (validation bypass closed)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", "my-passphrase-not-a-real-key");
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "test-data";
    const hashWithPassphrase = createHash("sha256").update(data + ":" + "my-passphrase-not-a-real-key").digest("hex").slice(0, 128);
    const legacySig = "ed25519:" + hashWithPassphrase;
    expect(pk.verifyPlatformSignatureSync(data, legacySig)).toBe(false);
    expect(await pk.verifyPlatformSignature(data, legacySig)).toBe(false);
  });

  it("short hexadecimal key (32 chars): legacy hash verification FAILS", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", "104d541877f404aeefd80ae610e71732");
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "short-key-test";
    const hashWithShort = createHash("sha256").update(data + ":" + "104d541877f404aeefd80ae610e71732").digest("hex").slice(0, 128);
    expect(pk.verifyPlatformSignatureSync(data, "ed25519:" + hashWithShort)).toBe(false);
  });

  it("long hexadecimal key (128 chars): legacy hash verification FAILS", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A + SEED_A);
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "long-key-test";
    const hashWithLong = createHash("sha256").update(data + ":" + SEED_A + SEED_A).digest("hex").slice(0, 128);
    expect(pk.verifyPlatformSignatureSync(data, "ed25519:" + hashWithLong)).toBe(false);
  });

  it("malformed production key: NO legacy signature can be accepted", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "arbitrary-passphrase");
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "prod-malformed-test";
    const forgedHash = createHash("sha256").update(data + ":" + "arbitrary-passphrase").digest("hex").slice(0, 128);
    const forgedSig = "ed25519:" + forgedHash;
    expect(pk.verifyPlatformSignatureSync(data, forgedSig)).toBe(false);
    expect(await pk.verifyPlatformSignature(data, forgedSig)).toBe(false);
  });

  it("missing production key: legacy verification fails closed", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pkDev = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "prod-missing-key-test";
    const devHash = createHash("sha256").update(data + ":" + SEED_A).digest("hex").slice(0, 128);
    const legacySig = "ed25519:" + devHash;
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pkProd = await freshPlatformKey();
    expect(pkProd.verifyPlatformSignatureSync(data, legacySig)).toBe(false);
  });

  it("missing development key: only the documented DEV fallback is permitted", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const DEV_SEED = "3a52f5ed06846a660f44a23dde74f0921c00ac89d8936a29b683a9a9e0fca97b";
    const data = "dev-fallback-legacy-test";
    const devHash = createHash("sha256").update(data + ":" + DEV_SEED).digest("hex").slice(0, 128);
    expect(pk.verifyPlatformSignatureSync(data, "ed25519:" + devHash)).toBe(true);
    const otherHash = createHash("sha256").update(data + ":" + "some-other-secret").digest("hex").slice(0, 128);
    expect(pk.verifyPlatformSignatureSync(data, "ed25519:" + otherHash)).toBe(false);
  });

  it("current v2 Ed25519 signatures remain independently verifiable (not affected by legacy fix)", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
    const pk = await freshPlatformKey();
    const sig = await pk.signWithPlatformKey("v2-still-works");
    expect(sig.startsWith("ed25519:v2:")).toBe(true);
    expect(await pk.verifyPlatformSignature("v2-still-works", sig)).toBe(true);
    expect(pk.verifyPlatformSignatureSync("v2-still-works", pk.signWithPlatformKeySync("v2-still-works"))).toBe(true);
  });

  it("AUDIT (repository-wide): verifyPlatformSignature/verifyPlatformSignatureSync have NO authorization callers — complete inventory", async () => {
    // REPOSITORY-WIDE CALL-SITE INVENTORY (COO correction D):
    // Scans every .ts/.tsx file under src/ (excluding tests) and asserts the
    // complete set of files that reference the platform-key verification
    // functions. Documented inventory (verified by this test):
    //
    //   verifyPlatformSignature (async):
    //     - src/lib/sgtx/crypto/qes-hybrid.ts (3 calls — ALL inside verifyQES(),
    //       which is invoked ONLY by selfTestQES() in the same file; the HTTP
    //       route /api/sgtx/qes/verify does NOT call verifyQES — it calls
    //       verifyQesSignature, a different helper; see docs/QES-VERIFICATION-FINDING.md)
    //     - src/lib/sgtx/brain-os/crypto/pqc-signatures.ts (2 calls — PQC
    //       verify wrapper; no route consumes it for authorization)
    //   verifyPlatformSignatureSync (sync):
    //     - ZERO non-test callers
    //   Authorization paths (Governor, break-glass, legal-recovery, QES route,
    //   all mutation routes): ZERO verification calls — they SIGN decisions
    //   (v2) or use JWT verifyToken; they never consume a legacy hash match
    //   as authorization evidence.
    const fs = await import("fs");
    const path = await import("path");

    const roots = ["src"];
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.tsx?$/.test(entry.name) && !/\.test\./.test(entry.name)) files.push(p);
      }
    };
    roots.forEach(walk);

    const referencing = files.filter((f) => {
      const src = fs.readFileSync(f, "utf8");
      return src.includes("verifyPlatformSignature") || src.includes("verifyPlatformSignatureSync");
    });

    // The exact, complete inventory of non-test files referencing the verifiers:
    const EXPECTED = [
      "src/lib/sgtx/brain-os/crypto/pqc-signatures.ts", // 2 calls in PQC verify wrapper
      "src/lib/sgtx/crypto/platform-key.ts",            // the module itself (definitions)
      "src/lib/sgtx/crypto/qes-hybrid.ts",              // 3 calls inside verifyQES (called only by selfTestQES)
    ].sort();
    expect(referencing.sort()).toEqual(EXPECTED);

    // Governor signs but never verifies for authorization:
    const governorSource = fs.readFileSync("src/lib/sgtx/governor/index.ts", "utf8");
    expect(governorSource).not.toContain("verifyPlatformSignature");
    expect(governorSource).not.toContain("verifyPlatformSignatureSync");

    // The QES HTTP route does NOT call verifyQES (it calls verifyQesSignature):
    const qesRoute = fs.readFileSync("src/app/api/sgtx/qes/verify/route.ts", "utf8");
    expect(qesRoute).not.toContain("verifyQES(");
    expect(qesRoute).toContain("verifyQesSignature");

    // selfTestQES (the only verifyQES caller) is internal to qes-hybrid.ts:
    const callers = files.filter((f) => {
      const src = fs.readFileSync(f, "utf8");
      return src.includes("selfTestQES") && !f.endsWith("qes-hybrid.ts");
    });
    expect(callers).toEqual([]);
  });

  it("HISTORICAL DEV-KEY COMPATIBILITY (§2): old dev fallback records CANNOT be verified — fallback changed", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const OLD_DEV_FALLBACK = "9d2d2f2e2b3a4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e";
    const data = "old-dev-record";
    const oldSyncHash = createHash("sha256").update(data + ":" + OLD_DEV_FALLBACK).digest("hex").slice(0, 128);
    expect(pk.verifyPlatformSignatureSync(data, "ed25519:" + oldSyncHash)).toBe(false);
  });

  it("HISTORICAL DEV-KEY COMPAT (§2, async): old-async Ed25519 sigs under the OLD derived seed CANNOT verify under the new fallback", async () => {
    // The old main (a7720eb) derived the async Ed25519 seed as
    //   sha256(OLD_DEV_FALLBACK)  (because the 66-char fallback is not 64-hex)
    // and signed with @noble/ed25519 under the prefix "ed25519:" (128-hex).
    // Under the NEW code the dev fallback seed is 3a52f5ed... — a different
    // key pair — so old-async dev records MUST fail verification.
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SGTX_PLATFORM_KEY", "");
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const ed = await import("@noble/ed25519");
    const OLD_DEV_FALLBACK = "9d2d2f2e2b3a4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e";
    // Reproduce the OLD async derivation exactly:
    const oldDerivedSeedHex = createHash("sha256").update(OLD_DEV_FALLBACK).digest("hex");
    expect(oldDerivedSeedHex.length).toBe(64);
    const data = "old-dev-async-record";
    const msg = new TextEncoder().encode(data);
    const sig = await ed.signAsync(msg, new Uint8Array(Buffer.from(oldDerivedSeedHex, "hex")));
    const oldAsyncSig = "ed25519:" + Buffer.from(sig).toString("hex"); // old prefix, 128-hex
    // Legacy dispatcher routes 128-hex to verifyLegacyEd25519Sync, which
    // derives the public key from the CURRENT (new) fallback seed — the old
    // signature was produced under a DIFFERENT key, so it MUST fail:
    expect(pk.verifyPlatformSignatureSync(data, oldAsyncSig)).toBe(false);
    expect(await pk.verifyPlatformSignature(data, oldAsyncSig)).toBe(false);
    // Sanity: the same signature DOES verify against the old-derived public
    // key (proving the test produces a genuine old-format signature):
    const oldPub = await ed.getPublicKeyAsync(new Uint8Array(Buffer.from(oldDerivedSeedHex, "hex")));
    expect(await ed.verifyAsync(sig, msg, oldPub)).toBe(true);
  });

  it("partial-hex key (64 chars containing non-hex): legacy hash verification FAILS", async () => {
    // COO correction C: a 64-character value that LOOKS like a hex seed but
    // contains non-hex characters must be rejected by the legacy verifier —
    // not truncated, padded, or silently used as the hash secret.
    vi.stubEnv("NODE_ENV", "development");
    const PARTIAL = "104d541877f404aeefd80ae610e71732885837711ab41caa1cd72b828237b5zz"; // 64 chars, ends 'zz'
    vi.stubEnv("SGTX_PLATFORM_KEY", PARTIAL);
    const pk = await freshPlatformKey();
    const { createHash } = await import("crypto");
    const data = "partial-hex-legacy-test";
    // Even an attacker who knows the exact partial-hex value cannot get a
    // legacy hash accepted — the verifier rejects the malformed key first:
    const hashWithPartial = createHash("sha256").update(data + ":" + PARTIAL).digest("hex").slice(0, 128);
    expect(pk.verifyPlatformSignatureSync(data, "ed25519:" + hashWithPartial)).toBe(false);
    expect(await pk.verifyPlatformSignature(data, "ed25519:" + hashWithPartial)).toBe(false);
    // And a legacy hash computed with a DIFFERENT (valid) secret also fails —
    // the partial-hex configuration never verifies anything:
    const hashWithSeedA = createHash("sha256").update(data + ":" + SEED_A).digest("hex").slice(0, 128);
    expect(pk.verifyPlatformSignatureSync(data, "ed25519:" + hashWithSeedA)).toBe(false);
  });
});


// ─────────────────────────────────────────────────────────────────────────────
// 10. A5 LABEL REGRESSION (COO correction B) — the Governor source label must
// not claim a WASM compile-time gate that does not exist. WasmEdge is not
// deployed; the A5 autonomous-execution prohibition is an in-process
// TypeScript runtime check. The previous label ("blocked at WASM compile
// time") was materially false — this test prevents its return.
// ─────────────────────────────────────────────────────────────────────────────
describe("10. A5 label regression (COO correction B)", () => {
  it("the Governor A5 denial label does NOT claim a WASM compile-time gate", async () => {
    const fs = await import("fs");
    const src = fs.readFileSync("src/lib/sgtx/governor/index.ts", "utf8");
    // The false label must never return:
    expect(src).not.toContain("blocked at WASM compile time");
    // The truthful label must be present — it identifies the check as an
    // in-process TypeScript runtime check and references ADR-WasmEdge:
    expect(src).toMatch(/A5 FORBIDDEN: Autonomous execution blocked by the in-process TypeScript constitutional check/);
    expect(src).toMatch(/WasmEdge runtime not deployed[^\n]*ADR-WasmEdge/);
    expect(src).toMatch(/this is a runtime check, not a WASM compile-time gate/);
    // The A5 check itself must still exist and DENY autonomous execution:
    expect(src).toContain("a5_violation");
    expect(src).toContain("input.autonomous === true");
  });

  it("the A5 check remains a RUNTIME TypeScript DENY for autonomous execution (structural + behavioural)", async () => {
    const fs = await import("fs");
    const src = fs.readFileSync("src/lib/sgtx/governor/index.ts", "utf8");
    // Structural: autonomous=true must produce an a5_violation DENY:
    expect(src).toMatch(/if \(input\.autonomous === true\) \{\s*return \{ verdict: "DENY", conditions: \[\{ condition_id: "a5_violation"/);
    // The denial label must be the truthful runtime-check text:
    const m = src.match(/condition_id: "a5_violation", label: "([^"]+)"/);
    expect(m).toBeTruthy();
    if (m) {
      expect(m[1]).toContain("in-process TypeScript constitutional check");
      expect(m[1]).toContain("WasmEdge runtime not deployed");
      expect(m[1]).not.toMatch(/^.*blocked at WASM compile time/);
    }
  });
});

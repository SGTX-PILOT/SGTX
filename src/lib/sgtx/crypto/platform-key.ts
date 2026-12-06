// SGTX Platform Ed25519 Signing Module — REAL Ed25519 (v2) + legacy verify-only.
//
// ════════════════════════════════════════════════════════════════════════════
// P0 CRYPTOGRAPHIC REMEDIATION (COO mandate).
// ════════════════════════════════════════════════════════════════════════════
//
// PREVIOUS DEFECT (v1, "ed25519:" prefix):
//   The synchronous helpers `signWithPlatformKeySync` / `verifyPlatformSignatureSync`
//   computed `SHA-256(data + ":" + secret).slice(0, 128)` and prefixed the output
//   with `ed25519:`. This is NOT Ed25519 — it is a MAC-style hash that requires
//   the SECRET to verify, defeating public-key verification. The published public
//   key (at /api/sgtx/trust-passport/public-key) could NOT verify any sync-signed
//   Governor decision, break-glass activation, legal-recovery record, or identity
//   credential. The sync path also fell back to a hard-coded DEV key in production
//   when SGTX_PLATFORM_KEY was unset (no fail-closed), and the async path silently
//   SHA-256-derived a non-32-byte key (accepting misconfiguration as a key).
//
// REMEDIATION (v2, "ed25519:v2:" prefix):
//   • BOTH sync and async helpers now produce REAL Ed25519 (RFC 8032) signatures,
//     verifiable against the published platform public key with @noble/ed25519
//     (or any standard Ed25519 verifier — Node `crypto.verify(null, ...)`, etc.).
//   • Sync path uses Node's `crypto.sign(null, ...)` (Ed25519 is pure — algorithm
//     is `null`). The async path continues to use @noble/ed25519 v3. Both produce
//     byte-identical, deterministic signatures for the same seed + message.
//   • Production FAILS CLOSED if SGTX_PLATFORM_KEY is missing, empty, or not a
//     valid 32-byte hex seed (64 hex chars). Signing throws FATAL; verification
//     returns false. The hard-coded DEV key is NEVER used in production.
//   • Non-production (dev/CI/preview) keeps a documented DEV fallback seed so the
//     demo flow works without env config.
//   • Truthful algorithm/version identification: new signatures carry the prefix
//     `ed25519:v2:<sig-hex>`. Historical v1 signatures (`ed25519:<hash-hex>`) are
//     preserved as immutable historical evidence and remain verifiable via the
//     LEGACY path below (verify-only — NEVER produced again).
//
// LEGACY VERIFICATION POLICY (verify-only):
//   Pre-cutover Governor decisions, Loom records, identity credentials, break-glass
//   activations and legal-recovery records carry `ed25519:<hash>` signatures
//   produced by the old homemade hash. These records are IMMUTABLE historical
//   evidence — they are NEVER re-signed and NEVER retroactively labelled as
//   genuine Ed25519. The legacy verifier reproduces the original hash and
//   compares with `timingSafeEqual`. In production it uses SGTX_PLATFORM_KEY
//   (fail-closed if unset — no DEV fallback in prod); in non-production it uses
//   the env var or the DEV fallback for local historical-evidence continuity.
//
// DEPLOYMENT PRECONDITION (operator must verify before merging this branch):
//   The production SGTX_PLATFORM_KEY env var MUST be a 32-byte hex seed
//   (64 hex chars, lowercase or uppercase). If the current production value is
//   an arbitrary passphrase that the previous code silently SHA-256-derived,
//   this strict implementation will REJECT it (FATAL on signing, false on
//   verifying v2 sigs). The operator must rotate SGTX_PLATFORM_KEY to a proper
//   Ed25519 seed before deploying. Historical v1 signatures produced under the
//   old key will no longer verify (documented — see LEGACY VERIFICATION POLICY);
//   this is the cost of moving from a MAC to genuine public-key signatures.
// ════════════════════════════════════════════════════════════════════════════

import * as ed from "@noble/ed25519";
import {
  createHash,
  createPrivateKey,
  createPublicKey,
  sign as cryptoSign,
  verify as cryptoVerify,
  timingSafeEqual,
  type KeyObject,
} from "crypto";

const isProd = process.env.NODE_ENV === "production";

// Dev-only fallback seed (DO NOT USE IN PRODUCTION). Published in source so
// that local demo flows work without env config — it MUST NEVER be honoured in
// production. The fail-closed gate below enforces this.
// A proper 32-byte (64 hex char) Ed25519 dev seed. Published in source so
// local demo flows work without env config — MUST NEVER be honoured in prod.
const DEV_PRIVATE_KEY_HEX =
  "3a52f5ed06846a660f44a23dde74f0921c00ac89d8936a29b683a9a9e0fca97b";

// Signature prefixes — truthful algorithm/version identification.
//   `ed25519:v2:<hex>` — REAL Ed25519 (RFC 8032), public-key verifiable.
//   `ed25519:<hex>`    — LEGACY homemade hash (verify-only, never produced).
export const SIGNATURE_PREFIX_V2 = "ed25519:v2:";
export const SIGNATURE_PREFIX_LEGACY = "ed25519:";

// PKCS8 DER envelope prefix for an Ed25519 private key (16 bytes), followed by
// the 32-byte seed. Used to construct a Node KeyObject for sync signing.
const ED25519_PKCS8_PREFIX_HEX = "302e020100300506032b657004220420";

const HEX_64_RE = /^[0-9a-fA-F]{64}$/;

/**
 * Resolve the platform private-key SEED as a 32-byte hex string.
 *
 * Production: SGTX_PLATFORM_KEY MUST be present and a valid 32-byte hex seed.
 *   Missing, empty, or non-64-hex → throws FATAL (server refuses to start).
 *   No DEV fallback in production.
 *
 * Non-production: SGTX_PLATFORM_KEY if present + valid 64-hex; otherwise the
 *   documented DEV fallback seed (for local demo + CI flows). A present but
 *   malformed (non-64-hex) value FAILS IMMEDIATELY with a clear configuration
 *   error — it is never silently hashed, truncated, padded, or accepted as a
 *   key (COO mandate §4: removes the ambiguity where a malformed configured
 *   value proceeded with a warning before downstream key construction failed).
 */
export function getPrivateKeySeedHex(): string {
  const envKey = process.env.SGTX_PLATFORM_KEY;
  if (isProd) {
    if (!envKey || envKey.length === 0) {
      throw new Error(
        "FATAL: SGTX_PLATFORM_KEY environment variable is required in production. Platform signing refuses to start.",
      );
    }
    if (!HEX_64_RE.test(envKey)) {
      throw new Error(
        `FATAL: SGTX_PLATFORM_KEY must be a 32-byte hex string (64 hex chars) for Ed25519 in production. Received ${envKey.length} chars. Refusing to start.`,
      );
    }
    return envKey.toLowerCase();
  }
  // Non-production: env var if set + valid, else dev fallback.
  //   - Present + valid 64-hex  -> accept (lowercased).
  //   - Present + malformed     -> FAIL IMMEDIATELY with a clear configuration
  //     error. We do NOT silently hash, truncate, pad, or accept arbitrary
  //     passphrases as a key (COO mandate §4: remove the ambiguity where a
  //     malformed configured value proceeds with a warning before downstream key
  //     construction fails). The historical lenient posture is removed — a
  //     misconfigured dev/CI key surfaces as an explicit, actionable error.
  //   - Missing/empty            -> use the documented DEV fallback seed
  //     (dev/CI only — NEVER honoured in production, enforced above).
  if (envKey && envKey.length > 0) {
    if (!HEX_64_RE.test(envKey)) {
      throw new Error(
        `FATAL: SGTX_PLATFORM_KEY must be a 32-byte hex string (64 hex chars) for Ed25519. Received ${envKey.length} chars in non-production. Refusing to start — set a valid 64-hex seed or unset SGTX_PLATFORM_KEY to use the documented development fallback. Silent hashing, truncation, or padding of malformed values is not permitted.`,
      );
    }
    return envKey.toLowerCase();
  }
  return DEV_PRIVATE_KEY_HEX;
}

/**
 * Construct a Node KeyObject for the Ed25519 private key. Used by the sync
 * signing/verifying helpers. Throws on any misconfiguration (fail-closed).
 */
function getPrivateKeyObject(): KeyObject {
  const hex = getPrivateKeySeedHex();
  const seed = Buffer.from(hex, "hex");
  if (seed.length !== 32) {
    // Belt-and-suspenders — getPrivateKeySeedHex() already validates this, but
    // a non-hex env var in dev could reach here. Fail closed.
    throw new Error(
      `FATAL: platform key seed must be 32 bytes for Ed25519, got ${seed.length} bytes.`,
    );
  }
  const pkcs8Der = Buffer.concat([Buffer.from(ED25519_PKCS8_PREFIX_HEX, "hex"), seed]);
  return createPrivateKey({ format: "der", type: "pkcs8", key: pkcs8Der });
}

// Cached public key (32 bytes). Derived once per process via @noble/ed25519
// (the async path) so the published public key matches the async signing path
// exactly. The sync path derives the same public key via Node's crypto.
let cachedPublicKey: Uint8Array | null = null;

/**
 * Derive the platform Ed25519 PUBLIC key (32 bytes) via @noble/ed25519.
 * Async because @noble/ed25519 v3 is async-only. The same public key is
 * published at /api/sgtx/trust-passport/public-key for offline verification.
 */
export async function getPlatformPublicKey(): Promise<Uint8Array> {
  if (cachedPublicKey) return cachedPublicKey;
  const hex = getPrivateKeySeedHex();
  const seed = new Uint8Array(Buffer.from(hex, "hex"));
  cachedPublicKey = await ed.getPublicKeyAsync(seed);
  return cachedPublicKey;
}

/**
 * Hex-encoded platform public key. Exposed by the trust-passport public-key
 * route for offline verification by external verifiers.
 *
 * Format: RAW 32-byte Ed25519 public key, lowercase hex (64 chars). NOT PEM,
 * NOT DER — the bare public-key bytes as consumed by @noble/ed25519
 * `verifyAsync(signature, message, publicKey)` and equivalent RFC 8032
 * verifiers.
 */
export async function getPlatformPublicKeyHex(): Promise<string> {
  const pub = await getPlatformPublicKey();
  return Buffer.from(pub).toString("hex");
}

/**
 * Genuine Ed25519 SubjectPublicKeyInfo (SPKI) PEM representation of the
 * platform public key, produced by Node's standard `crypto` library
 * (`createPublicKey(...).export({ type: "spki", format: "pem" })`).
 *
 * This is a REAL PEM: base64-encoded DER (44 bytes: 12-byte Ed25519 SPKI
 * prefix `302a300506032b6570032100` + 32-byte raw public key), wrapped in
 * `-----BEGIN PUBLIC KEY-----` / `-----END PUBLIC KEY-----` envelope.
 * Parseable by any standard library: OpenSSL, Node
 * `crypto.createPublicKey({ key: pem, format: "pem" })`, WebCrypto
 * `importKey("spki", ...)`, Python `cryptography`, Go `crypto/x509`, etc.
 *
 * (COO acceptance correction §2: the previous route placed RAW HEXADECIMAL
 * key material between PEM headers — that is not valid standard PEM. This
 * function provides the genuine SPKI serialization; the published
 * `public_key_hex` field remains a separately-documented raw-key format.)
 */
export function getPlatformPublicKeyPem(): string {
  const pubKeyObject = createPublicKey(getPrivateKeyObject());
  return pubKeyObject.export({ type: "spki", format: "pem" }).toString();
}

// ─── ASYNC signing/verification (real Ed25519 via @noble/ed25519) ────────────

/**
 * Sign `data` with the platform Ed25519 private key. Returns a string of the
 * form `ed25519:v2:<sig-hex>` (64-byte signature = 128 hex chars).
 *
 * Production fails closed: throws if SGTX_PLATFORM_KEY is missing/invalid.
 * Dev falls back to the documented DEV seed.
 */
export async function signWithPlatformKey(data: string): Promise<string> {
  const hex = getPrivateKeySeedHex();
  const seed = new Uint8Array(Buffer.from(hex, "hex"));
  const msg = new TextEncoder().encode(data);
  const sig = await ed.signAsync(msg, seed);
  return SIGNATURE_PREFIX_V2 + Buffer.from(sig).toString("hex");
}

/**
 * Verify a platform signature against the platform public key.
 *
 * Accepts:
 *   • `ed25519:v2:<hex>` — real Ed25519 (verified via @noble/ed25519).
 *   • `ed25519:<hex>`   — legacy homemade hash (verified via the legacy path,
 *                         verify-only — see LEGACY VERIFICATION POLICY).
 *
 * Returns false on any unrecognized prefix, malformed signature, missing
 * production key, or verification failure. Never throws.
 */
export async function verifyPlatformSignature(
  data: string,
  signature: string,
): Promise<boolean> {
  try {
    if (signature.startsWith(SIGNATURE_PREFIX_V2)) {
      const sigHex = signature.slice(SIGNATURE_PREFIX_V2.length);
      const sig = new Uint8Array(Buffer.from(sigHex, "hex"));
      if (sig.length !== 64) return false; // Ed25519 signatures are 64 bytes
      const msg = new TextEncoder().encode(data);
      const pub = await getPlatformPublicKey();
      return await ed.verifyAsync(sig, msg, pub);
    }
    if (signature.startsWith(SIGNATURE_PREFIX_LEGACY)) {
      return verifyLegacySync(data, signature);
    }
    return false;
  } catch {
    return false;
  }
}

// ─── SYNC signing/verification (real Ed25519 via Node crypto) ────────────────

/**
 * Synchronous real Ed25519 signing via Node's `crypto.sign(null, ...)`.
 *
 * Ed25519 is "pure" (no prehash) — the algorithm parameter is `null`. The
 * resulting 64-byte signature is byte-identical to the @noble/ed25519 async
 * path for the same seed + message (RFC 8032 deterministic signing).
 *
 * Returns `ed25519:v2:<sig-hex>`. Production fails closed (throws) if the key
 * is missing/invalid. The DEV fallback is NEVER honoured in production.
 */
export function signWithPlatformKeySync(data: string): string {
  const privKey = getPrivateKeyObject();
  const msg = Buffer.from(data, "utf8");
  const sig = cryptoSign(null, msg, privKey); // pure Ed25519
  return SIGNATURE_PREFIX_V2 + sig.toString("hex");
}

/**
 * Synchronous real Ed25519 verification via Node's `crypto.verify(null, ...)`.
 *
 * Accepts `ed25519:v2:` (real Ed25519) and `ed25519:` (legacy). Returns false
 * on any failure or unrecognized prefix. Never throws.
 */
export function verifyPlatformSignatureSync(
  data: string,
  signature: string,
): boolean {
  try {
    if (signature.startsWith(SIGNATURE_PREFIX_V2)) {
      const sigHex = signature.slice(SIGNATURE_PREFIX_V2.length);
      const sig = Buffer.from(sigHex, "hex");
      if (sig.length !== 64) return false;
      const msg = Buffer.from(data, "utf8");
      const pubKey = createPublicKey(getPrivateKeyObject());
      return cryptoVerify(null, msg, pubKey, sig);
    }
    if (signature.startsWith(SIGNATURE_PREFIX_LEGACY)) {
      return verifyLegacySync(data, signature);
    }
    return false;
  } catch {
    return false;
  }
}

// ─── LEGACY verification (verify-only — NEVER sign with this) ────────────────
//
// Pre-cutover historical evidence (Governor decisions, Loom records, identity
// credentials, break-glass activations, legal-recovery records) carries
// `ed25519:<hash>` signatures produced by the old homemade hash. These records
// are immutable — never re-signed, never retroactively relabelled as genuine
// Ed25519. This function reproduces the original verification so historical
// evidence remains queryable.
//
// Production: requires SGTX_PLATFORM_KEY (fail-closed if unset — no DEV
// fallback). Non-production: env var or DEV fallback.
function verifyLegacySync(data: string, signature: string): boolean {
  try {
    const sigHex = signature.slice(SIGNATURE_PREFIX_LEGACY.length);
    if (sigHex.length === 64) {
      // Old SYNC path (pre-remediation signWithPlatformKeySync): homemade hash
      // SHA-256(data + ":" + secret). Requires the secret to verify.
      return verifyLegacyHashSync(data, sigHex);
    }
    if (sigHex.length === 128) {
      // Old ASYNC path (pre-remediation signWithPlatformKey): REAL Ed25519
      // 64-byte signature under the legacy prefix. The old async code was
      // already real Ed25519 via @noble/ed25519. Verified against the
      // platform public key (same as v2, just a different prefix).
      return verifyLegacyEd25519Sync(data, sigHex);
    }
    return false;
  } catch {
    return false;
  }
}

// Old sync homemade hash: SHA-256(data + ":" + secret).slice(0,128).
// Production: SGTX_PLATFORM_KEY (fail-closed if unset — no DEV fallback in prod).
// Non-production: env var or DEV fallback for local historical-evidence continuity.
function verifyLegacyHashSync(data: string, sigHex: string): boolean {
  const secret = process.env.SGTX_PLATFORM_KEY;
  if (!secret || secret.length === 0) {
    if (isProd) {
      return false; // fail closed — no DEV fallback in production
    }
    return verifyLegacyHashWithSecret(data, sigHex, DEV_PRIVATE_KEY_HEX);
  }
  // Consistent configuration enforcement (COO mandate §1): a malformed
  // configured SGTX_PLATFORM_KEY must NOT be accepted by ANY verification
  // path. The same HEX_64_RE gate as getPrivateKeySeedHex() applies here.
  // A non-64-hex value (passphrase, short, long, partial-hex) is rejected
  // in ALL environments — never silently used as the legacy hash secret.
  // Legitimate historical evidence is preserved ONLY when the configured
  // key is the approved valid 64-hex value (the same value that produced
  // the original old-sync hash signatures).
  if (!HEX_64_RE.test(secret)) {
    return false; // malformed key — fail closed (never accept for legacy verification)
  }
  return verifyLegacyHashWithSecret(data, sigHex, secret);
}

function verifyLegacyHashWithSecret(
  data: string,
  sigHex: string,
  secret: string,
): boolean {
  try {
    const expected = createHash("sha256")
      .update(data + ":" + secret)
      .digest("hex")
      .slice(0, 128);
    const a = Buffer.from(sigHex);
    const b = Buffer.from(expected);
    if (a.length !== b.length) return false;
    return timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

// Old async real Ed25519: 128-hex (64-byte) signature under the legacy prefix.
// Verified against the platform public key. Fail-closed if the platform key is
// missing/invalid (cannot derive the public key).
function verifyLegacyEd25519Sync(data: string, sigHex: string): boolean {
  try {
    const sig = Buffer.from(sigHex, "hex");
    if (sig.length !== 64) return false;
    const msg = Buffer.from(data, "utf8");
    const pubKey = createPublicKey(getPrivateKeyObject());
    return cryptoVerify(null, msg, pubKey, sig);
  } catch {
    return false;
  }
}

// ─── Utility for tests + audit introspection ─────────────────────────────────

/**
 * True if the signature carries the legacy `ed25519:` (non-v2) prefix.
 * Used by tests and audit tooling to distinguish historical evidence from
 * post-remediation signatures.
 */
export function isLegacySignature(signature: string): boolean {
  return (
    signature.startsWith(SIGNATURE_PREFIX_LEGACY) &&
    !signature.startsWith(SIGNATURE_PREFIX_V2)
  );
}

/**
 * True if the signature carries the v2 `ed25519:v2:` prefix (real Ed25519).
 */
export function isV2Signature(signature: string): boolean {
  return signature.startsWith(SIGNATURE_PREFIX_V2);
}

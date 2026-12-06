import { NextResponse } from "next/server";
import { createHash } from "crypto";
import {
  getPlatformPublicKeyHex,
  getPlatformPublicKeyPem,
} from "@/lib/sgtx/crypto/platform-key";

// GET /api/sgtx/trust-passport/public-key  (Part 2.10.5 — Offline Verification & Public Key)
//
// Returns the SGTX platform's public key(s) used to sign Trust Passports, plus
// the verification algorithm + instructions for offline verification using the
// open-source `trust-verify` tool. The blueprint states public keys are
// published at https://sgtx.io/.well-known/sgtx-keys (Ed25519 + optional
// Dilithium3 for archival).
//
// ─── COO ACCEPTANCE CORRECTION §2 + §3 (this revision) ───────────────────────
//
// §2 — public_key_pem: the previous version placed RAW HEXADECIMAL key
//   material between PEM headers (`-----BEGIN PUBLIC KEY-----\n<hex>\n-----END
//   PUBLIC KEY-----`). That is NOT valid standard PEM — real PEM is
//   base64-encoded DER. This version publishes a genuine Ed25519
//   SubjectPublicKeyInfo (SPKI) PEM produced by Node's standard crypto
//   (`createPublicKey(...).export({ type: "spki", format: "pem" })`),
//   parseable by any standard library. The separate `public_key_hex` field is
//   retained WITH its raw-key format explicitly documented.
//
// §3 — Dilithium3: the previous version advertised a
//   `Dilithium3Signature2025` key with `status: "ACTIVE"` whose `public_key_pem`
//   contained a placeholder string (`SGTX-ARCHIVAL-DILITHIUM3-...`), not real
//   key material. That claim is REMOVED. Post-quantum signing/serialization/
//   verification is documented under `future_work` and publishes NO key
//   material until a real implementation + interop tests exist. This endpoint
//   now lists EXACTLY ONE active key: the Ed25519 platform key.
export async function GET() {
  // Real Ed25519 public key derived from SGTX_PLATFORM_KEY.
  const publicKeyHex = await getPlatformPublicKeyHex();
  // Genuine SPKI PEM (standard serialization — see platform-key.ts).
  const publicKeyPem = getPlatformPublicKeyPem();
  const keyId = createHash("sha256").update(publicKeyHex).digest("hex").slice(0, 16);

  return NextResponse.json({
    issuer: "https://sgtx.io/issuers/platform",
    verification_method: "https://sgtx.io/keys/ed25519",
    keys: [
      {
        kid: `ed25519-platform-${keyId}`,
        type: "Ed25519Signature2020",
        algorithm: "Ed25519",
        // RAW key format (explicitly documented — COO correction §2):
        public_key_hex: publicKeyHex,
        public_key_hex_format:
          "raw 32-byte Ed25519 public key, lowercase hex (64 chars). NOT PEM, NOT DER — the bare public-key bytes as consumed by @noble/ed25519 verifyAsync(signature, message, publicKey) and equivalent RFC 8032 verifiers.",
        // GENUINE SPKI PEM (standard serialization — COO correction §2):
        public_key_pem: publicKeyPem,
        public_key_pem_format:
          "SubjectPublicKeyInfo (SPKI) DER (44 bytes: 12-byte Ed25519 SPKI header + 32-byte raw key), base64-encoded, standard PEM envelope. Parseable by OpenSSL, Node crypto.createPublicKey({ key, format: 'pem' }), WebCrypto importKey('spki', ...), Python cryptography, Go crypto/x509, etc.",
        status: "ACTIVE",
        verification_steps: [
          "1. Compute SHA-256 of canonicalised credentialSubject (excluding proof block).",
          "2. Compare to the credentialHash field — must match.",
          "3. Verify the Ed25519 signature in proof.signature against public_key_pem (SPKI PEM — standard) or public_key_hex (raw 32-byte) using any RFC 8032 Ed25519 verifier — e.g. Node crypto.verify(null, message, createPublicKey(pem), signature), @noble/ed25519 verifyAsync, or OpenSSL. Signatures produced after the v2 cryptographic remediation carry the 'ed25519:v2:' prefix (128 hex chars = 64 bytes). Legacy 'ed25519:'-prefixed signatures are immutable historical evidence — see the legacy verification policy in src/lib/sgtx/crypto/platform-key.ts.",
          "4. Compare to the proof.signature field — must verify as true.",
          "5. Check expires_at is in the future.",
          "6. (Optional) POST /api/sgtx/trust-passport/verify?token=... to confirm revocation status.",
        ],
      },
    ],
    // Post-quantum archival key: FUTURE WORK — NOT an active key, NO key
    // material published. (COO correction §3: the previous response advertised
    // a Dilithium3Signature2025 key with status ACTIVE containing a
    // placeholder PEM — that false claim is removed.)
    future_work: {
      summary:
        "Post-quantum (Dilithium3 / ML-DSA) archival signing is PLANNED but NOT IMPLEMENTED. No post-quantum key pair exists. No Dilithium3Signature2025 signatures have ever been produced. Until a real post-quantum implementation (key generation, signing, serialization, verification + interop tests) exists, this endpoint publishes exactly ONE active key: the Ed25519 platform key above.",
      planned_purpose:
        "Quantum-safe archival Trust Passports (Blueprint Part 11.6/11.9 — passports that must remain verifiable for >10 years).",
      dependency: "liboqs / ML-DSA integration (NIST FIPS 204) — pending.",
    },
    well_known_url: "https://sgtx.io/.well-known/sgtx-keys",
    offline_tool: {
      name: "trust-verify",
      install: "cargo install trust-verify  (or)  npm i -g @sgtx/trust-verify",
      usage: "trust-verify --passport ./passport.json --public-key https://sgtx.io/.well-known/sgtx-keys",
    },
  });
}

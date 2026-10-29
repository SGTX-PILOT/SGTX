// COO ACCEPTANCE CORRECTION §2 — Public-Key Publication Interoperability Tests.
//
// Independent verification that the platform's published public key is a
// GENUINE, standard-parseable Ed25519 SubjectPublicKeyInfo (SPKI) PEM and
// that real `ed25519:v2:` signatures verify using ONLY the published public
// key — parsed independently from the PEM itself, never derived from the
// configured private seed.
//
// Per the COO mandate, `verifyPlatformSignature()` / `verifyPlatformSignatureSync()`
// are NOT used as proof here — those derive their verification key from the
// configured private seed. Every verification in this file uses either:
//   • Node's standard `crypto.verify(null, msg, createPublicKey(pem), sig)`
//     with the public key parsed from the PUBLISHED PEM, or
//   • @noble/ed25519 `verifyAsync(sig, msg, rawKey)` with the raw key
//     extracted by DER-decoding the PUBLISHED PEM (last 32 bytes of SPKI).
//
// The tests exercise the ACTUAL serialization contract by importing the real
// route handler (`GET()`) from
// `src/app/api/sgtx/trust-passport/public-key/route.ts` — the same code path
// the deployed endpoint serves.

import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  createPublicKey,
  verify as nodeVerify,
  type KeyObject,
} from "crypto";
import * as ed from "@noble/ed25519";

// Two independent 32-byte (64 hex char) Ed25519 seeds for cross-key tests.
const SEED_A =
  "104d541877f404aeefd80ae610e71732885837711ab41caa1cd72b828237b594";
const SEED_B =
  "3195bae8b2b07d0b01173d828bbb3910b9325c4b6e14400ffedff24c8c6c74d8";

const V2_PREFIX = "ed25519:v2:";

// Ed25519 SubjectPublicKeyInfo DER: 12-byte header + 32-byte raw key = 44 bytes.
const ED25519_SPKI_DER_LENGTH = 44;
const ED25519_SPKI_PREFIX_HEX = "302a300506032b6570032100";

// Fresh-import helpers: clears the module cache so env-var stubs take effect.
async function freshPlatformKey() {
  vi.resetModules();
  return (await import("@/lib/sgtx/crypto/platform-key")) as typeof import("@/lib/sgtx/crypto/platform-key");
}

// Import the ACTUAL route handler (the deployed serialization contract).
async function freshRoute() {
  vi.resetModules();
  return (await import("@/app/api/sgtx/trust-passport/public-key/route")) as {
    GET: () => Promise<Response>;
  };
}

interface PublishedKey {
  kid: string;
  type: string;
  algorithm: string;
  public_key_hex: string;
  public_key_hex_format: string;
  public_key_pem: string;
  public_key_pem_format: string;
  status: string;
  [k: string]: unknown;
}

interface RouteBody {
  keys: PublishedKey[];
  future_work: { summary: string; planned_purpose: string; dependency?: string };
  [k: string]: unknown;
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("SGTX_PLATFORM_KEY", SEED_A);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Parse the PEM with the STANDARD library (Node crypto) — the independent
// parse path. Returns the KeyObject.
function parsePem(pem: string): KeyObject {
  return createPublicKey({ key: pem, format: "pem" });
}

// Extract the RAW 32-byte public key from the PEM INDEPENDENTLY:
// PEM → base64-decode → SPKI DER (44 bytes) → last 32 bytes = raw key.
function rawKeyFromPem(pem: string): Uint8Array {
  const b64 = pem
    .replace("-----BEGIN PUBLIC KEY-----", "")
    .replace("-----END PUBLIC KEY-----", "")
    .replace(/\s+/g, "");
  const der = Buffer.from(b64, "base64");
  return new Uint8Array(der.subarray(der.length - 32));
}

// ─────────────────────────────────────────────────────────────────────────────
// 1. The published PEM is a genuine standard-parseable SPKI (via the actual
//    route handler — the real serialization contract)
// ─────────────────────────────────────────────────────────────────────────────
describe("1. Actual route contract — genuine SPKI PEM publication", () => {
  it("GET() returns 200 with exactly ONE active key (the Ed25519 platform key)", async () => {
    const route = await freshRoute();
    const res = await route.GET();
    expect(res.status).toBe(200);
    const body = (await res.json()) as RouteBody;
    expect(Array.isArray(body.keys)).toBe(true);
    expect(body.keys.length).toBe(1);
    const key = body.keys[0];
    expect(key.algorithm).toBe("Ed25519");
    expect(key.status).toBe("ACTIVE");
    expect(key.kid).toMatch(/^ed25519-platform-[0-9a-f]{16}$/);
  });

  it("public_key_pem parses with the STANDARD library (Node crypto.createPublicKey) as ed25519", async () => {
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pem = body.keys[0].public_key_pem;
    expect(typeof pem).toBe("string");
    expect(pem).toContain("-----BEGIN PUBLIC KEY-----");
    expect(pem).toContain("-----END PUBLIC KEY-----");
    // THE independent standard-library parse — must succeed + be Ed25519.
    const pub = parsePem(pem);
    expect(pub.asymmetricKeyType).toBe("ed25519");
  });

  it("the PEM body is base64-encoded DER (NOT raw hex between headers — regression for the old invalid format)", async () => {
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pem = body.keys[0].public_key_pem;
    const b64 = pem
      .replace("-----BEGIN PUBLIC KEY-----", "")
      .replace("-----END PUBLIC KEY-----", "")
      .replace(/\s+/g, "");
    // Old invalid format: the body WAS the 64-char raw hex key.
    const isRawHexOfPublishedKey = /^[0-9a-f]{64}$/.test(b64);
    expect(isRawHexOfPublishedKey).toBe(false);
    // Genuine SPKI: base64 decodes to 44 bytes starting with the Ed25519 SPKI prefix.
    const der = Buffer.from(b64, "base64");
    expect(der.length).toBe(ED25519_SPKI_DER_LENGTH);
    expect(der.subarray(0, 12).toString("hex")).toBe(ED25519_SPKI_PREFIX_HEX);
  });

  it("the raw key derived INDEPENDENTLY from the PEM matches the published public_key_hex field", async () => {
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pem = body.keys[0].public_key_pem;
    const hexField = body.keys[0].public_key_hex;
    // Independent path: PEM → DER → last 32 bytes.
    const rawFromPem = rawKeyFromPem(pem);
    expect(Buffer.from(rawFromPem).toString("hex")).toBe(hexField);
    // Cross-check against the module's hex getter (consistency, not the proof).
    const pk = await freshPlatformKey();
    expect(await pk.getPlatformPublicKeyHex()).toBe(hexField);
  });

  it("the raw-key and PEM formats are explicitly documented in the response", async () => {
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const key = body.keys[0];
    expect(key.public_key_hex_format).toMatch(/raw 32-byte Ed25519/i);
    expect(key.public_key_hex_format).toMatch(/hex/i);
    expect(key.public_key_pem_format).toMatch(/SubjectPublicKeyInfo|SPKI/i);
    expect(key.public_key_pem_format).toMatch(/base64/i);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. Independent v2 signature verification — public key ONLY (never the seed)
// ─────────────────────────────────────────────────────────────────────────────
describe("2. Independent v2 signature verification (public key only)", () => {
  const MESSAGE = "trust-passport:credential-hash:abc123";

  it("a real v2 signature verifies via Node crypto.verify with the PEM-parsed public key", async () => {
    const pk = await freshPlatformKey();
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pub = parsePem(body.keys[0].public_key_pem); // published key ONLY
    const v2Sig = pk.signWithPlatformKeySync(MESSAGE);
    expect(v2Sig.startsWith(V2_PREFIX)).toBe(true);
    const sigBuf = Buffer.from(v2Sig.slice(V2_PREFIX.length), "hex");
    expect(sigBuf.length).toBe(64);
    // Standard-library verification with the published public key.
    expect(nodeVerify(null, Buffer.from(MESSAGE, "utf8"), pub, sigBuf)).toBe(true);
  });

  it("a real v2 signature verifies via @noble/ed25519 with the raw key DER-decoded from the PUBLISHED PEM", async () => {
    const pk = await freshPlatformKey();
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const rawPub = rawKeyFromPem(body.keys[0].public_key_pem); // independent raw key
    const v2Sig = await pk.signWithPlatformKey(MESSAGE);
    const sig = new Uint8Array(
      Buffer.from(v2Sig.slice(V2_PREFIX.length), "hex"),
    );
    const msg = new TextEncoder().encode(MESSAGE);
    // RFC 8032 verification with the independently-obtained public key.
    expect(await ed.verifyAsync(sig, msg, rawPub)).toBe(true);
  });

  it("the async and sync v2 signatures are byte-identical (deterministic RFC 8032) and both verify publicly", async () => {
    const pk = await freshPlatformKey();
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pub = parsePem(body.keys[0].public_key_pem);
    const sigSync = pk.signWithPlatformKeySync(MESSAGE);
    const sigAsync = await pk.signWithPlatformKey(MESSAGE);
    expect(sigSync).toBe(sigAsync);
    const sigBuf = Buffer.from(sigSync.slice(V2_PREFIX.length), "hex");
    expect(nodeVerify(null, Buffer.from(MESSAGE, "utf8"), pub, sigBuf)).toBe(true);
  });

  it("consistency: the module's own verifier agrees with the independent verifiers (not the sole proof)", async () => {
    const pk = await freshPlatformKey();
    const v2Sig = pk.signWithPlatformKeySync(MESSAGE);
    expect(pk.verifyPlatformSignatureSync(MESSAGE, v2Sig)).toBe(true);
    // But the PROOF above (blocks 1-2) never used the module's verifier.
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. Negative cases — modified message + unrelated public key
// ─────────────────────────────────────────────────────────────────────────────
describe("3. Independent rejection of tampering + unrelated keys", () => {
  const MESSAGE = "governor-decision:USTN-TEST:PERMIT";

  it("a MODIFIED message is rejected by the independent public-key verifiers", async () => {
    const pk = await freshPlatformKey();
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pub = parsePem(body.keys[0].public_key_pem);
    const rawPub = rawKeyFromPem(body.keys[0].public_key_pem);
    const v2Sig = pk.signWithPlatformKeySync(MESSAGE);
    const sigBuf = Buffer.from(v2Sig.slice(V2_PREFIX.length), "hex");
    const sig = new Uint8Array(sigBuf);
    const tampered = new TextEncoder().encode(MESSAGE + "TAMPERED");
    const flipped = new TextEncoder().encode(
      MESSAGE.replace("PERMIT", "DENY__"),
    );
    // Node standard-library verifier rejects both tamper variants.
    expect(nodeVerify(null, Buffer.from(tampered), pub, sigBuf)).toBe(false);
    expect(nodeVerify(null, Buffer.from(flipped), pub, sigBuf)).toBe(false);
    // @noble/ed25519 (independent raw key) rejects both.
    expect(await ed.verifyAsync(sig, tampered, rawPub)).toBe(false);
    expect(await ed.verifyAsync(sig, flipped, rawPub)).toBe(false);
  });

  it("an UNRELATED public key (different seed) rejects the signature", async () => {
    // Sign under SEED_A.
    const pkA = await freshPlatformKey();
    const v2Sig = pkA.signWithPlatformKeySync(MESSAGE);
    const sigBuf = Buffer.from(v2Sig.slice(V2_PREFIX.length), "hex");

    // Switch to SEED_B — publish ITS key (an unrelated, valid Ed25519 key).
    vi.stubEnv("SGTX_PLATFORM_KEY", SEED_B);
    const routeB = await freshRoute();
    const bodyB = (await (await routeB.GET()).json()) as RouteBody;
    const pubB = parsePem(bodyB.keys[0].public_key_pem);
    const rawPubB = rawKeyFromPem(bodyB.keys[0].public_key_pem);
    // The unrelated key must be a VALID Ed25519 key (sanity)...
    expect(pubB.asymmetricKeyType).toBe("ed25519");
    // ...that does NOT verify the SEED_A signature.
    expect(nodeVerify(null, Buffer.from(MESSAGE, "utf8"), pubB, sigBuf)).toBe(false);
    expect(
      await ed.verifyAsync(new Uint8Array(sigBuf), new TextEncoder().encode(MESSAGE), rawPubB),
    ).toBe(false);
  });

  it("a corrupted signature (bit-flip) is rejected by the independent verifiers", async () => {
    const pk = await freshPlatformKey();
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pub = parsePem(body.keys[0].public_key_pem);
    const rawPub = rawKeyFromPem(body.keys[0].public_key_pem);
    const v2Sig = pk.signWithPlatformKeySync(MESSAGE);
    const sigBuf = Buffer.from(v2Sig.slice(V2_PREFIX.length), "hex");
    // Flip the last byte of the signature.
    const corrupted = Buffer.from(sigBuf);
    corrupted[corrupted.length - 1] ^= 0xff;
    expect(nodeVerify(null, Buffer.from(MESSAGE, "utf8"), pub, corrupted)).toBe(false);
    expect(
      await ed.verifyAsync(new Uint8Array(corrupted), new TextEncoder().encode(MESSAGE), rawPub),
    ).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. No false active Dilithium / post-quantum key claim (COO correction §3)
// ─────────────────────────────────────────────────────────────────────────────
describe("4. No false active post-quantum (Dilithium) key claim", () => {
  it("NO key with type/algorithm Dilithium is listed in the active keys", async () => {
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const dilithiumKeys = body.keys.filter(
      (k) =>
        /dilithium/i.test(k.type) ||
        /dilithium/i.test(k.algorithm) ||
        /dilithium/i.test(k.kid),
    );
    expect(dilithiumKeys.length).toBe(0);
  });

  it("no placeholder key material is presented anywhere in the response", async () => {
    const route = await freshRoute();
    const raw = await (await route.GET()).text();
    expect(raw).not.toMatch(/SGTX-ARCHIVAL-DILITHIUM/i);
    // Every published key entry carries genuine material (hex 64 + real PEM).
    const body = JSON.parse(raw) as RouteBody;
    for (const k of body.keys) {
      expect(/^[0-9a-f]{64}$/.test(k.public_key_hex)).toBe(true);
      expect(() => parsePem(k.public_key_pem)).not.toThrow();
    }
  });

  it("post-quantum is explicitly documented as FUTURE WORK (not implemented, no keys)", async () => {
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    expect(body.future_work).toBeDefined();
    expect(body.future_work.summary).toMatch(/NOT IMPLEMENTED/i);
    expect(body.future_work.summary).toMatch(/exactly ONE active key/i);
    expect(body.future_work.planned_purpose).toMatch(/archival/i);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. Legacy/v2 version distinction preserved (COO correction §4)
// ─────────────────────────────────────────────────────────────────────────────
describe("5. Version distinction preserved (v2 vs legacy)", () => {
  it("new signatures carry ed25519:v2: and are publicly verifiable; legacy prefix is never produced", async () => {
    const pk = await freshPlatformKey();
    const route = await freshRoute();
    const body = (await (await route.GET()).json()) as RouteBody;
    const pub = parsePem(body.keys[0].public_key_pem);
    const v2Sig = pk.signWithPlatformKeySync("payload");
    expect(v2Sig.startsWith(V2_PREFIX)).toBe(true);
    // Publicly verifiable via the published PEM.
    expect(
      nodeVerify(
        null,
        Buffer.from("payload", "utf8"),
        pub,
        Buffer.from(v2Sig.slice(V2_PREFIX.length), "hex"),
      ),
    ).toBe(true);
    // The v2 sig must NOT be misclassified as legacy.
    expect(pk.isV2Signature(v2Sig)).toBe(true);
    expect(pk.isLegacySignature(v2Sig)).toBe(false);
  });
});

// CERT-32 P0 FIX (F-05): Shared edge-compatible JWT verification.
//
// `verifyTokenEdge` was previously defined inline in src/middleware.ts and
// not exported. Route handlers that need to re-verify the JWT (defense-
// in-depth) had no way to do so. This module extracts the function so it
// can be imported by any route handler AND by the middleware itself, so
// the two code paths cannot silently diverge.
//
// Importing `db` (which depends on Prisma) is fine in route handlers but
// NOT in middleware (which runs on the edge runtime). This module therefore
// imports ONLY `crypto` and `process` — no Prisma, no DB.
//
// SGTX Final Acceptance Corrections §1 (edge auth fallback):
//   Production verification MUST NOT use a known development secret if
//   `SGTX_SESSION_SECRET` or `SGTX_REFRESH_SECRET` is unset or empty.
//   - In production (NODE_ENV === "production"), if either secret is
//     unset or empty, verification FAILS CLOSED (returns null) for the
//     corresponding token type. The dev fallback secrets are NOT used.
//   - In non-production (dev/test), the dev fallback secrets are used
//     so the demo flow works without env config.
//   - The `|| ""` and `?? ""` patterns are gone — we explicitly check
//     for the secret and branch on it.

const isProd = process.env.NODE_ENV === "production";

// Cache the imported key (Web Crypto key needs async import). The cache
// is keyed by secret string — if the secret changes (e.g., env var
// updated at runtime), a new key is imported.
let cachedKey: CryptoKey | null = null;
let cachedSecret: string | null = null;

async function getHmacKey(secret: string): Promise<CryptoKey> {
  if (cachedKey && cachedSecret === secret) return cachedKey;
  const enc = new TextEncoder();
  cachedKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    // Only "verify" is needed — the edge verifier never signs tokens.
    // Restricting the key usage to "verify" is a defence-in-depth
    // measure: even if the key object were exfiltrated, it could not
    // be used to mint new tokens.
    ["verify"],
  );
  cachedSecret = secret;
  return cachedKey;
}

// Resolve the secret for the given token type. Returns null if the
// required secret is unset or empty in production (fail-closed). In
// non-production, returns the dev fallback so the demo flow works.
function resolveSecret(tokenType: string | undefined): string | null {
  const isRefresh = tokenType === "refresh";
  const envSecret = isRefresh
    ? process.env.SGTX_REFRESH_SECRET
    : process.env.SGTX_SESSION_SECRET;
  // In production, the env var MUST be set and non-empty. Empty string
  // or undefined → fail closed (return null).
  if (isProd) {
    return envSecret && envSecret.length > 0 ? envSecret : null;
  }
  // Non-production: use the env var if set; otherwise fall back to the
  // known dev secret (which is fine for local dev / CI / preview).
  const devFallback = isRefresh
    ? "sgtx-dev-refresh-secret-2026-DO-NOT-USE-IN-PROD"
    : "sgtx-dev-secret-key-2026-DO-NOT-USE-IN-PROD";
  return envSecret && envSecret.length > 0 ? envSecret : devFallback;
}

export async function verifyTokenEdge(token: string): Promise<any | null> {
  try {
    const [header, payload, signature] = token.split(".");
    if (!header || !payload || !signature) return null;
    const body = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    // Resolve the secret for the token type. In production, if the
    // required secret is unset or empty, FAIL CLOSED (return null) —
    // do NOT fall back to the known dev secret.
    const secret = resolveSecret(body.type);
    if (!secret) {
      // Fail closed: no verifiable secret available for this token
      // type in this environment. The token cannot be verified.
      return null;
    }
    const key = await getHmacKey(secret);
    const enc = new TextEncoder();
    const data = enc.encode(header + "." + payload);
    // Decode base64url signature to ArrayBuffer
    const sigBuf = Uint8Array.from(
      atob(signature.replace(/-/g, "+").replace(/_/g, "/")),
      (c) => c.charCodeAt(0),
    );
    const valid = await crypto.subtle.verify("HMAC", key, sigBuf, data);
    if (!valid) return null;
    if (body.exp && Date.now() > body.exp * 1000) return null;
    return body;
  } catch {
    return null;
  }
}

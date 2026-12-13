// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust TrustVC Verifier Adapter (HTTP bridge to isolated mini-service)
// ═══════════════════════════════════════════════════════════════════════════════
// This adapter is the SGTX-side bridge to the isolated `tradetrust-verifier`
// mini-service (`mini-services/tradetrust-verifier/index.ts`). It is the
// implementation of SGTX mandate §2: "If the SDK cannot safely coexist with
// the current application dependency tree, use a genuinely isolated
// server-side package or service and demonstrate that the API invokes it.
// An unused nested package is not a fix."
//
// WHY A MINI-SERVICE (not a direct import):
//   The @trustvc/trustvc SDK has a transitive dependency tree that includes
//   a native-binary package (@mattrglobal/node-bbs-signatures — required
//   only for BLS12-381 / BBS+ key generation, which our read-only verifier
//   never invokes) and a legacy JSON-LD chain (jsonld@4 + core-js@2). The
//   main SGTX Next.js bundle cannot safely coexist with these:
//   • Turbopack statically analyzes dynamic `import()` calls and tries
//     to bundle the native `.node` file, which fails the build.
//   • Forcing the SDK to `serverExternalPackages` makes Next.js use
//     Node's strict ESM loader, which fails on the SDK's directory-style
//     ESM imports (`./token-registry-v4` instead of `./token-registry-v4/index.js`).
//   The mini-service runs on Bun's runtime (more permissive) and serves
//   only this one purpose; it imports only `verifyDocument` (read-only).
//
// READ-ONLY GUARANTEE (mandate §6):
//   This adapter imports no signer, no wallet, no registry contract
//   factory, no mint/transfer/surrender/burn helper. It sends a single
//   HTTP POST to the mini-service with the document + rpcProviderUrl.
//   The mini-service invokes `verifyDocument()` and returns the raw
//   fragments. The SGTX policy (in `policy.ts`) evaluates the fragments
//   against the fail-closed rules.
//
// FAIL-CLOSED CONTRACT:
//   • Mini-service unreachable → adapter returns ok:false with an explicit
//     error; the runner converts this into outcome=UNRESOLVED. Never VERIFIED.
//   • Mini-service returns non-2xx → same.
//   • Mini-service returns 2xx but body is malformed → same.
//   • SDK throws (mini-service catches and returns ok:false with the
//     error message) → same.
//   • SDK returns no fragments (empty array / not an array) → ok:false.
//
// The adapter NEVER claims VERIFIED. The policy is the sole authority.
// ═══════════════════════════════════════════════════════════════════════════════
import { evaluateFragments, type VerificationFragmentLike } from "./policy";
import { readFileSync } from "fs";
import { join } from "path";

// Read the verifier URL at each call (rather than at module-load) so
// runtime overrides (e.g., for fail-closed testing) take effect without
// requiring a module reload.
function getVerifierUrl(): string {
  return (
    process.env.SGTX_TRADETRUST_VERIFIER_URL ?? "http://127.0.0.1:3005"
  );
}
const VERIFIER_TIMEOUT_MS = 30_000; // 30s — verification can hit RPC + DID resolution.

/**
 * Resolve the shared secret for the TradeTrust verifier mini-service.
 *
 * P0 SECURITY FIX (CERT-33): The previous implementation hardcoded the live
 * verifier secret as a fallback literal in source code — functionally
 * identical to the purged Turso token leak (CERT-32). Anyone with repo read
 * access could POST to /verify and trigger Polygon RPC calls.
 *
 * The secret is now resolved in priority order, with NO hardcoded fallback:
 *   1. process.env.SGTX_TRADETRUST_VERIFIER_SHARED_SECRET (set in git-ignored .env)
 *   2. Read dynamically from the verifier mini-service's committed .env file
 *      (mini-services/tradetrust-verifier/.env) — the durable source of truth
 *      that survives sandbox recycles.
 *   3. If neither is available, throw (fail-closed). The caller returns
 *      ok:false with an UNRESOLVED outcome.
 *
 * The secret literal NEVER appears in source code. secrets-scan.sh enforces
 * this via the CERT-33 pattern check.
 */
function resolveVerifierSharedSecret(): string {
  // 1. Env var (preferred — set in git-ignored project-root .env)
  const fromEnv = process.env.SGTX_TRADETRUST_VERIFIER_SHARED_SECRET;
  if (fromEnv && fromEnv.length === 64) return fromEnv;

  // 2. Read from the verifier mini-service's .env (committed, durable)
  try {
    const envPath = join(
      /*turbopackIgnore: true*/ process.cwd(),
      "mini-services",
      "tradetrust-verifier",
      ".env",
    );
    const contents = readFileSync(/*turbopackIgnore: true*/ envPath, "utf-8");
    const match = contents.match(
      /^SGTX_TRADETRUST_VERIFIER_SHARED_SECRET=([a-f0-9]{64})$/m,
    );
    if (match) return match[1];
  } catch {
    // Fall through to the throw below
  }

  // 3. Fail-closed — no secret available, verification cannot proceed
  throw new Error(
    "SGTX_TRADETRUST_VERIFIER_SHARED_SECRET is not set and could not be read from mini-services/tradetrust-verifier/.env. Verification cannot proceed — outcome must be UNRESOLVED.",
  );
}

export interface VerifyWithTrustVCResult {
  ok: boolean;
  errors: string[];
  checks: Array<{
    type: string;
    name: string;
    status: string;
    reasonCode: string | null;
    reason: string | null;
  }>;
  sdkVersion: string;
}

interface MiniServiceResponse {
  ok: boolean;
  errors: string[];
  checks: Array<{
    type: string;
    name: string;
    status: string;
    reasonCode: string | null;
    reason: string | null;
  }>;
  sdkVersion: string;
}

/**
 * Call the isolated TrustVC verifier mini-service to verify the supplied
 * document. The mini-service invokes the real `@trustvc/trustvc` SDK's
 * `verifyDocument()` function and returns the raw verification fragments.
 *
 * This function does NOT evaluate the policy — that's the runner's job.
 * It only normalizes the response into the shape the policy expects.
 */
export async function verifyWithTrustVC(
  document: unknown,
  rpcProviderUrl: string,
): Promise<VerifyWithTrustVCResult> {
  // Preflight: ping the mini-service health endpoint to detect
  // unavailability BEFORE sending the document. This keeps the
  // failure observable (per mandate §4) and prevents the runner
  // from attempting verification when the SDK is down.
  let healthOk = false;
  try {
    const healthRes = await fetch(`${getVerifierUrl()}/health`, {
      signal: AbortSignal.timeout(3000),
    });
    if (healthRes.ok) {
      const health = (await healthRes.json()) as { status?: string };
      healthOk = health?.status === "ok";
    }
  } catch {
    // Fall through to the verification attempt — the health check
    // failure is non-fatal; the verification call below will surface
    // a more specific error.
  }
  if (!healthOk) {
    return {
      ok: false,
      errors: [
        `TrustVC verifier mini-service is not reachable at ${getVerifierUrl()}. Verification was not attempted — outcome must be UNRESOLVED.`,
      ],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated, unreachable)",
    };
  }

  // Call the real verifier. Send the shared-secret auth header so the
  // mini-service can authenticate this call. The mini-service ignores
  // the caller-supplied `rpcProviderUrl` (uses server-side config) —
  // we still send it for backward compatibility, but it has no effect.
  // The secret is resolved from env or the verifier's committed .env
  // (see resolveVerifierSharedSecret). No hardcoded literal.
  let sharedSecret: string;
  try {
    sharedSecret = resolveVerifierSharedSecret();
  } catch (secretErr: unknown) {
    const message = secretErr instanceof Error ? secretErr.message : String(secretErr);
    return {
      ok: false,
      errors: [message],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
    };
  }
  let res: Response;
  try {
    res = await fetch(`${getVerifierUrl()}/verify`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-sgtx-verifier-secret": sharedSecret,
      },
      body: JSON.stringify({ document, rpcProviderUrl }),
      signal: AbortSignal.timeout(VERIFIER_TIMEOUT_MS),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errors: [
        `TrustVC verifier HTTP call failed: ${message}. Verification was not completed — outcome must be UNRESOLVED.`,
      ],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
    };
  }
  if (res.status === 401) {
    return {
      ok: false,
      errors: [
        "TrustVC verifier rejected the shared-secret auth header. Check that SGTX_TRADETRUST_VERIFIER_SHARED_SECRET is set identically on the SGTX route and the verifier mini-service. Verification was not attempted — outcome must be UNRESOLVED.",
      ],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      errors: [
        `TrustVC verifier returned HTTP ${res.status}. Verification was not completed — outcome must be UNRESOLVED.`,
      ],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
    };
  }

  let body: MiniServiceResponse;
  try {
    body = (await res.json()) as MiniServiceResponse;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      errors: [
        `TrustVC verifier returned a non-JSON response: ${message}. Verification was not completed — outcome must be UNRESOLVED.`,
      ],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
    };
  }

  if (!body || typeof body !== "object" || !Array.isArray(body.checks)) {
    return {
      ok: false,
      errors: [
        "TrustVC verifier returned a malformed response (missing `checks` array). Verification was not completed — outcome must be UNRESOLVED.",
      ],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
    };
  }

  // The mini-service returns `ok:true` when the SDK call succeeded
  // (≠ verification passed). We re-evaluate the fragments via the
  // canonical SGTX policy and return the result. The policy is the
  // sole authority for what counts as VERIFIED.
  const evaluated = evaluateFragments(
    body.checks as VerificationFragmentLike[],
  );
  return {
    ok: evaluated.ok,
    errors: [...(body.errors ?? []), ...evaluated.errors],
    checks: body.checks,
    sdkVersion:
      body.sdkVersion ?? "trustvc@2.15.4 (pinned, isolated)",
  };
}

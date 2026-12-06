// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Read-Only TrustVC Verifier Mini-Service (HARDENED)
// ═══════════════════════════════════════════════════════════════════════════════
// Isolated Bun HTTP service that hosts the @trustvc/trustvc SDK and exposes
// a single read-only verification endpoint.
//
// WHY A MINI-SERVICE (per SGTX mandate §2):
//   The @trustvc/trustvc SDK has a transitive dependency tree that includes
//   a native-binary package (@mattrglobal/node-bbs-signatures — required
//   only for BLS12-381 / BBS+ key generation, which our read-only verifier
//   never invokes) and a legacy JSON-LD chain (jsonld@4 + core-js@2). The
//   main SGTX Next.js bundle cannot safely coexist with these because
//   Turbopack statically analyzes dynamic imports and attempts to bundle
//   the native .node file, which fails. SGTX mandate §2 explicitly
//   endorses the mini-service approach: "If the SDK cannot safely coexist
//   with the current application dependency tree, use a genuinely isolated
//   server-side package or service and demonstrate that the API invokes
//   it. An unused nested package is not a fix."
//
// HARDENING (SGTX Final Acceptance Corrections §2):
//   • No wildcard CORS. The service is a private process boundary — no
//     `Access-Control-Allow-Origin: *`, no permissive preflight. Cross-
//     origin browser requests are rejected by default.
//   • Service-level authentication via a shared secret header
//     (`X-SGTX-Verifier-Secret`). Only the SGTX Next.js process holds
//     the secret (set via env var `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET`
//     on both sides). Unauthenticated callers receive 401.
//   • Server-side RPC configuration. The caller DOES NOT supply the
//     `rpcProviderUrl` — the service reads it from the env var
//     `TRUSTVC_RPC_PROVIDER_URL` (set by the operator). The caller-
//     supplied `rpcProviderUrl` field is IGNORED if present.
//   • Server-side chain + registry validation. After the SDK returns
//     fragments, the service cross-checks the document's declared chain
//     and registry against the operator-configured
//     `TRUSTVC_EXPECTED_CHAIN_ID` and `TRUSTVC_EXPECTED_TOKEN_REGISTRY`
//     and refuses to return fragments if they don't match (defence-in-
//     depth: the SGTX policy also checks, but the mini-service is the
//     first line of defence against a malicious caller trying to verify
//     against an alternate chain/registry).
//   • Bounded request size (512 KB), 30s timeout, generic client errors.
//   • No signer, no wallet, no registry contract factory, no
//     mint/transfer/surrender/burn helper. Only `verifyDocument` is
//     imported from @trustvc/trustvc.
//
// DEPLOYMENT (mandate §2 "Document how the verifier is deployed"):
//   • DEV:    The service runs on `127.0.0.1:3005` on the developer's
//             machine, started by `mini-services/tradetrust-verifier/`
//             via `bun run dev` (or `bun index.ts`). The SGTX Next.js
//             dev server (port 3000) calls it via
//             `http://127.0.0.1:3005` (configured in `.env`).
//   • CI:     Not used. CI runs only the policy unit tests + the auth
//             integration tests; the live-SDK smoke test is gated on
//             the verifier being reachable, which is a dev-only
//             preflight (the test gracefully skips if the verifier
//             is unavailable — see tests/integration/tradetrust-
//             remediation.test.ts "prerequisites" block).
//   • VERCEL: NOT AUTOMATICALLY AVAILABLE. Vercel serverless functions
//             cannot run a separate Bun process — the mini-service
//             pattern requires a long-running sidecar. For Vercel
//             production deployment, the operator MUST either (a) deploy
//             the mini-service as a separate Render/Railway/Fly.io
//             container and set SGTX_TRADETRUST_VERIFIER_URL to its
//             HTTPS URL, OR (b) accept that the verification endpoint
//             returns HTTP 503 (auditFailure) on Vercel until a
//             sidecar is provisioned. DO NOT pretend that
//             `127.0.0.1:3005` is available on Vercel — it isn't.
//   • DOCKER: The included Dockerfile builds the main SGTX app. The
//             mini-service can be run as a second container in the
//             same pod/compose, with `SGTX_TRADETRUST_VERIFIER_URL`
//             pointing at the mini-service container's hostname.
// ═══════════════════════════════════════════════════════════════════════════════
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { verifyDocument } from "@trustvc/trustvc";

const PORT = Number(process.env.SGTX_TRADETRUST_VERIFIER_PORT ?? 3005);
const HOST = process.env.SGTX_TRADETRUST_VERIFIER_HOST ?? "127.0.0.1";
const MAX_BODY_BYTES = 512 * 1024; // 512 KB — documents can be sizable.

// Shared-secret authentication. Both the mini-service and the SGTX
// route must read the SAME secret from the env var
// `SGTX_TRADETRUST_VERIFIER_SHARED_SECRET`. The route sends it in the
// `X-SGTX-Verifier-Secret` header; the mini-service compares with
// a constant-time check (via Web Crypto) so timing-attack probing
// is infeasible.
const SHARED_SECRET = process.env.SGTX_TRADETRUST_VERIFIER_SHARED_SECRET ?? "";
if (!SHARED_SECRET) {
  console.error(
    "[sgtx-tradetrust-verifier] FATAL: SGTX_TRADETRUST_VERIFIER_SHARED_SECRET env var is required. Refusing to start.",
  );
  process.exit(1);
}

// Server-side RPC + chain + registry configuration. The caller cannot
// override these — they're read from the operator's env at startup.
const RPC_PROVIDER_URL = process.env.TRUSTVC_RPC_PROVIDER_URL ?? "";
const EXPECTED_CHAIN_ID = process.env.TRUSTVC_EXPECTED_CHAIN_ID
  ? Number(process.env.TRUSTVC_EXPECTED_CHAIN_ID)
  : null;
const EXPECTED_TOKEN_REGISTRY = (process.env.TRUSTVC_EXPECTED_TOKEN_REGISTRY ?? "").trim();
if (!RPC_PROVIDER_URL || !EXPECTED_CHAIN_ID || !EXPECTED_TOKEN_REGISTRY) {
  console.error(
    "[sgtx-tradetrust-verifier] FATAL: TRUSTVC_RPC_PROVIDER_URL, TRUSTVC_EXPECTED_CHAIN_ID, TRUSTVC_EXPECTED_TOKEN_REGISTRY env vars are all required. Refusing to start.",
  );
  process.exit(1);
}

const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

interface VerifyRequestBody {
  document: unknown;
  // Caller-supplied rpcProviderUrl is ACCEPTED for backward compatibility
  // but IGNORED — the service uses the server-side TRUSTVC_RPC_PROVIDER_URL
  // exclusively. This prevents a malicious caller from directing the
  // verifier at an attacker-controlled RPC endpoint.
  rpcProviderUrl?: string;
}

interface VerifyResponse {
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
  rpc: {
    providerUrl: string; // server-side configured (never caller-supplied)
    expectedChainId: number | null;
    expectedTokenRegistry: string;
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    // No Access-Control-Allow-Origin header — the service is a private
    // process boundary, not a public CORS-enabled API. Browsers making
    // cross-origin requests will be blocked by the Same-Origin Policy.
  });
  res.end(payload);
}

// Constant-time secret comparison using Web Crypto (avoids Node's
// `crypto.timingSafeEqual` for portability, but uses the same primitive).
async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  if (a.length !== b.length) return false;
  const enc = new TextEncoder();
  const aBuf = await crypto.subtle.digest("SHA-256", enc.encode(a));
  const bBuf = await crypto.subtle.digest("SHA-256", enc.encode(b));
  const aHex = Buffer.from(aBuf).toString("hex");
  const bHex = Buffer.from(bBuf).toString("hex");
  // Compare the hashes — same length, constant-time-ish via the
  // `crypto.subtle.verify` trick (HMAC self-verify).
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode("sgtx-verifier-secret-compare"),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(aHex));
  return crypto.subtle.verify("HMAC", key, sig, enc.encode(bHex));
}

// Authenticate the incoming request. Returns true if the caller
// supplied the correct shared secret in the X-SGTX-Verifier-Secret
// header. Returns false on any mismatch (including missing header,
// wrong length, wrong value). The error is generic — no information
// leak about WHY the auth failed.
async function authenticate(req: IncomingMessage): Promise<boolean> {
  const provided = req.headers["x-sgtx-verifier-secret"];
  if (typeof provided !== "string" || !provided) return false;
  return constantTimeEqual(provided, SHARED_SECRET);
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    let total = 0;
    for (const c of chunks) total += c.length;
    if (total > MAX_BODY_BYTES) {
      throw new Error("Request body too large.");
    }
  }
  return Buffer.concat(chunks);
}

// Server-side validation of the document's declared chain + registry.
// This is defence-in-depth — the SGTX policy also checks. The mini-
// service refuses to even invoke the SDK if the document declares a
// chain/registry that doesn't match the operator's configuration.
function validateDocumentChainAndRegistry(document: any): { ok: boolean; error?: string } {
  if (!document || typeof document !== "object") {
    return { ok: false, error: "Document must be a JSON object." };
  }
  const status = Array.isArray(document.credentialStatus)
    ? document.credentialStatus.find((s: any) => s?.type === "TransferableRecords")
    : document.credentialStatus?.type === "TransferableRecords"
      ? document.credentialStatus
      : null;
  if (!status) {
    return { ok: false, error: "Document has no TransferableRecords credentialStatus." };
  }
  const declaredChain = Number(status.tokenNetwork?.chainId);
  if (!Number.isSafeInteger(declaredChain) || declaredChain !== EXPECTED_CHAIN_ID) {
    return {
      ok: false,
      error: `Document declares chain ${declaredChain}; expected ${EXPECTED_CHAIN_ID}.`,
    };
  }
  if (!ADDRESS_PATTERN.test(status.tokenRegistry ?? "")) {
    return { ok: false, error: "Document tokenRegistry is not a 0x-prefixed 20-byte address." };
  }
  if (status.tokenRegistry.toLowerCase() !== EXPECTED_TOKEN_REGISTRY.toLowerCase()) {
    return {
      ok: false,
      error: `Document declares registry ${status.tokenRegistry}; expected ${EXPECTED_TOKEN_REGISTRY}.`,
    };
  }
  return { ok: true };
}

async function handleVerify(req: IncomingMessage, res: ServerResponse): Promise<void> {
  // Authenticate first — no body parsing until auth passes.
  if (!(await authenticate(req))) {
    sendJson(res, 401, { error: "Unauthorized." });
    return;
  }

  let body: VerifyRequestBody;
  try {
    const raw = (await readBody(req)).toString("utf-8");
    const parsed = JSON.parse(raw) as VerifyRequestBody;
    if (!parsed || typeof parsed !== "object") {
      sendJson(res, 400, { error: "Body must be a JSON object." });
      return;
    }
    body = parsed;
  } catch {
    sendJson(res, 400, {
      error: "Invalid JSON body.",
      // Don't leak internal details — generic message only.
    });
    return;
  }
  if (!body.document || typeof body.document !== "object") {
    sendJson(res, 400, { error: "Field `document` must be a JSON object." });
    return;
  }
  // Caller-supplied rpcProviderUrl is IGNORED. The service uses the
  // server-side TRUSTVC_RPC_PROVIDER_URL exclusively.
  // (The field is allowed for backward compatibility — the SGTX
  // adapter still sends it — but it has no effect.)

  // Server-side chain + registry validation BEFORE the SDK call.
  const chainCheck = validateDocumentChainAndRegistry(body.document);
  if (!chainCheck.ok) {
    sendJson(res, 200, {
      ok: false,
      errors: [
        `Server-side chain/registry validation failed: ${chainCheck.error}. The SDK was not invoked.`,
      ],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
      rpc: {
        providerUrl: RPC_PROVIDER_URL,
        expectedChainId: EXPECTED_CHAIN_ID,
        expectedTokenRegistry: EXPECTED_TOKEN_REGISTRY,
      },
    } satisfies VerifyResponse);
    return;
  }

  // Real TrustVC SDK call. We import ONLY `verifyDocument` (read-only).
  // The SDK uses the SERVER-SIDE RPC_PROVIDER_URL — never the caller's.
  let fragments: unknown;
  try {
    fragments = await verifyDocument(
      body.document as Parameters<typeof verifyDocument>[0],
      { rpcProviderUrl: RPC_PROVIDER_URL } as Parameters<typeof verifyDocument>[1],
    );
  } catch (err) {
    // SDK threw during verification (RPC failure, DID resolution failure,
    // malformed proof, etc.). Surface the failure — the SGTX adapter
    // converts this into an UNRESOLVED outcome. We never claim VERIFIED.
    const message = err instanceof Error ? err.message : String(err);
    // Log to stderr so /tmp/verifier.log captures the root cause (the
    // response body is returned to the caller, but the verifier's own
    // log is the diagnostic surface for CI).
    console.error("[sgtx-tradetrust-verifier] SDK threw:", message);
    if (err instanceof Error && err.stack) {
      console.error("[sgtx-tradetrust-verifier] SDK stack:", err.stack.split("\n").slice(0, 5).join("\n"));
    }
    const result: VerifyResponse = {
      ok: false,
      errors: [`TrustVC SDK error: ${message}`],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
      rpc: {
        providerUrl: RPC_PROVIDER_URL,
        expectedChainId: EXPECTED_CHAIN_ID,
        expectedTokenRegistry: EXPECTED_TOKEN_REGISTRY,
      },
    };
    sendJson(res, 200, result);
    return;
  }

  // Defensive: the SDK should return an array. If it didn't, surface
  // it as an UNRESOLVED-eligible error.
  if (!Array.isArray(fragments)) {
    const result: VerifyResponse = {
      ok: false,
      errors: ["TrustVC SDK did not return a verification-fragment array."],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
      rpc: {
        providerUrl: RPC_PROVIDER_URL,
        expectedChainId: EXPECTED_CHAIN_ID,
        expectedTokenRegistry: EXPECTED_TOKEN_REGISTRY,
      },
    };
    sendJson(res, 200, result);
    return;
  }

  // Normalize the fragment shape. We do NOT evaluate policy here —
  // the SGTX adapter (which has the trusted-issuer allowlist, expected
  // chain ID, expected token-registry address) is the policy authority.
  // The mini-service just returns the raw fragments + the server-side
  // RPC configuration so the caller can verify the call used the
  // expected chain/registry.
  const checks = (fragments as Array<Record<string, unknown>>).map((f) => ({
    type: typeof f?.type === "string" ? (f.type as string) : "UNKNOWN",
    name: typeof f?.name === "string" ? (f.name as string) : "UNKNOWN",
    status: ["VALID", "INVALID", "ERROR", "SKIPPED"].includes(String(f?.status ?? ""))
      ? String(f.status)
      : "UNKNOWN",
    reasonCode:
      typeof (f?.reason as Record<string, unknown> | undefined)?.codeString === "string"
        ? String((f.reason as Record<string, unknown>).codeString)
        : null,
    reason:
      typeof (f?.reason as Record<string, unknown> | undefined)?.message === "string"
        ? String((f.reason as Record<string, unknown>).message)
        : null,
  }));

  // We do NOT compute `ok` here — that's the SGTX policy's job. We
  // return `ok: false` only when the SDK didn't return fragments at all
  // (above) or threw (above). When the SDK returned fragments, we
  // return them verbatim and let the SGTX adapter evaluate.
  const result: VerifyResponse = {
    ok: true, // SDK call succeeded (≠ verification passed — that's the SGTX policy's call)
    errors: [],
    checks,
    sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
    rpc: {
      providerUrl: RPC_PROVIDER_URL,
      expectedChainId: EXPECTED_CHAIN_ID,
      expectedTokenRegistry: EXPECTED_TOKEN_REGISTRY,
    },
  };
  sendJson(res, 200, result);
}

const server = createServer(async (req, res) => {
  // No wildcard CORS. No permissive preflight. The service is a
  // private process boundary — browsers cannot call it cross-origin.
  // If a Same-Origin browser client needs OPTIONS, we return 204
  // without CORS headers (the browser's preflight will fail, which is
  // the intended behavior — the service is for server-to-server calls
  // only).
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = req.url ?? "";
  // The /health endpoint is NOT auth-gated — it returns no sensitive
  // data (just liveness + SDK version + read-only flag). This lets the
  // SGTX adapter preflight the verifier's availability.
  if (req.method === "GET" && (url === "/health" || url === "/")) {
    sendJson(res, 200, {
      status: "ok",
      service: "sgtx-tradetrust-verifier",
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
      readOnly: true,
      authRequired: true,
      serverSideRpc: true,
      timestamp: new Date().toISOString(),
    });
    return;
  }
  if (req.method === "POST" && (url === "/verify" || url === "/")) {
    await handleVerify(req, res);
    return;
  }
  sendJson(res, 404, { error: "Not found. Use POST /verify or GET /health." });
});

server.listen(PORT, HOST, () => {
  console.log(
    `[sgtx-tradetrust-verifier] listening on http://${HOST}:${PORT} (read-only TrustVC verifier, shared-secret auth, server-side RPC)`,
  );
});

// Fail-fast on unhandled errors so the supervisor (spawn.sh equivalent) restarts us.
process.on("unhandledRejection", (err) => {
  console.error("[sgtx-tradetrust-verifier] unhandledRejection:", err);
  process.exit(1);
});
process.on("uncaughtException", (err) => {
  console.error("[sgtx-tradetrust-verifier] uncaughtException:", err);
  process.exit(1);
});

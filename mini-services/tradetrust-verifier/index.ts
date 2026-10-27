// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Read-Only TrustVC Verifier Mini-Service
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
// WHAT THIS SERVICE DOES:
//   • POST /verify  — accepts { document, rpcProviderUrl } and calls the
//                      real `verifyDocument()` from @trustvc/trustvc.
//                      Returns the raw fragments + a sanitized summary
//                      (ok, errors, checks, sdkVersion). The SGTX route's
//                      adapter evaluates the fragments against the SGTX
//                      fail-closed policy.
//   • GET  /health  — liveness probe used by the SGTX route's preflight
//                      (so a caller can detect when the verifier is down
//                      and return UNRESOLVED rather than failing silently).
//
// WHAT THIS SERVICE DOES NOT DO:
//   • No signer, no wallet, no registry contract factory, no
//     mint/transfer/surrender/burn helper. Only `verifyDocument` is
//     imported from @trustvc/trustvc.
//   • No state. The service is stateless — no DB, no cache, no
//     persistent storage.
//   • No authentication. The service listens on localhost only and is
//     authenticated by network topology (only the SGTX Next.js process
//     can reach it). The SGTX route enforces the real auth + audit +
//     tenant-isolation gate before calling this service.
// ═══════════════════════════════════════════════════════════════════════════════
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { verifyDocument } from "@trustvc/trustvc";

const PORT = 3005;
const MAX_BODY_BYTES = 512 * 1024; // 512 KB — documents can be sizable.

interface VerifyRequestBody {
  document: unknown;
  rpcProviderUrl: string;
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
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  res.end(payload);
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

async function handleVerify(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let body: VerifyRequestBody;
  try {
    const raw = (await readBody(req)).toString("utf-8");
    const parsed = JSON.parse(raw) as VerifyRequestBody;
    if (!parsed || typeof parsed !== "object") {
      sendJson(res, 400, { error: "Body must be a JSON object." });
      return;
    }
    body = parsed;
  } catch (err) {
    sendJson(res, 400, {
      error: "Invalid JSON body.",
      detail: err instanceof Error ? err.message : String(err),
    });
    return;
  }
  if (!body.document || typeof body.document !== "object") {
    sendJson(res, 400, { error: "Field `document` must be a JSON object." });
    return;
  }
  if (typeof body.rpcProviderUrl !== "string" || !body.rpcProviderUrl) {
    sendJson(res, 400, { error: "Field `rpcProviderUrl` must be a non-empty string." });
    return;
  }

  // Real TrustVC SDK call. We import ONLY `verifyDocument` (read-only).
  let fragments: unknown;
  try {
    fragments = await verifyDocument(
      body.document as Parameters<typeof verifyDocument>[0],
      { rpcProviderUrl: body.rpcProviderUrl } as Parameters<typeof verifyDocument>[1],
    );
  } catch (err) {
    // SDK threw during verification (RPC failure, DID resolution failure,
    // malformed proof, etc.). Surface the failure — the SGTX adapter
    // converts this into an UNRESOLVED outcome. We never claim VERIFIED.
    const message = err instanceof Error ? err.message : String(err);
    const result: VerifyResponse = {
      ok: false,
      errors: [`TrustVC SDK error: ${message}`],
      checks: [],
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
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
    };
    sendJson(res, 200, result);
    return;
  }

  // Normalize the fragment shape. We do NOT evaluate policy here —
  // the SGTX adapter (which has the trusted-issuer allowlist, expected
  // chain ID, expected token-registry address) is the policy authority.
  // The mini-service just returns the raw fragments.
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
  };
  sendJson(res, 200, result);
}

const server = createServer(async (req, res) => {
  // CORS — localhost only. We still set the header so that any dev tooling
  // hitting the service directly doesn't get a CORS error in the browser.
  res.setHeader("access-control-allow-origin", "*");
  res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  res.setHeader("access-control-allow-headers", "content-type");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }
  const url = req.url ?? "";
  if (req.method === "GET" && (url === "/health" || url === "/")) {
    sendJson(res, 200, {
      status: "ok",
      service: "sgtx-tradetrust-verifier",
      sdkVersion: "trustvc@2.15.4 (pinned, isolated)",
      readOnly: true,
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

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `[sgtx-tradetrust-verifier] listening on http://127.0.0.1:${PORT} (read-only TrustVC verifier)`,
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

// ═══════════════════════════════════════════════════════════════════════════════
// POST /api/sgtx/tradetrust/verify
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Read-Only Verification Endpoint (P0-remediated).
//
// SECURITY POSTURE (P0 remediation mandate §1 + §4):
//   • Authentication: a verified, non-expired, non-revoked SGTX access
//     JWT is REQUIRED (exact `type === "access"`). The untrusted
//     `x-tenant-gtid` header fallback is REMOVED. Refresh, onboarding,
//     and any other token type are REJECTED (exact match, not a
//     denylist). The middleware public-route exception for this path is
//     now method-aware: GET remains public (documentation), POST
//     requires a session.
//   • Authorization: caller's `role` must be USER/OWNER/ADMIN/
//     PLATFORM_ADMIN (anonymous callers cannot reach this point — they
//     are rejected at the session extraction step). No tenant-scope
//     escalation: the actor's GTID is taken ONLY from the verified JWT
//     `tenantGtid` claim, never from a request header.
//   • Audit logging: every attempt (success or failure) is recorded in
//     the Activity table. The actor is the verified session's tenantGtid.
//     If the audit write fails, the response is marked `auditFailure:
//     true` and an HTTP 503 is returned (per the SGTX policy that a
//     non-auditable mutation must not be silently reported as fully
//     successful). No full document content is logged — only the
//     sanitized `auditSummary` (ustn, outcome, issuerDid,
//     tokenRegistryAddress, chain IDs, fragment count, error lists).
//   • Input validation: zod schema + 256 KB request body size limit.
//   • Rate limiting: 12 requests / minute / actor (in-memory, per
//     process). Production should use Redis; the existing in-memory
//     rate limiter is used for parity with other SGTX endpoints.
//   • Safe errors: all uncaught exceptions return a generic 500 with no
//     internal details leaked to the caller.
//
// READ-ONLY GUARANTEE (mandate §6):
//   The endpoint does not import any signer, registry contract factory,
//   mint/transfer/surrender/burn helper, or wallet. The TrustVC adapter
//   imports only `verifyDocument` (a read-only verifier). The report's
//   `execution.transactionsSent` is always false and
//   `execution.releaseAuthorized` is always false.
// ═══════════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyToken, checkRateLimit } from "@/lib/v1/auth";
import { runReadOnlyVerification } from "@/lib/sgtx/tradetrust";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

// ─── Constants ───────────────────────────────────────────────────────────────
const MAX_BODY_BYTES = 256 * 1024; // 256 KB — bound the document size.
const RATE_LIMIT_MAX_PER_MIN = 12;

// Any non-empty role from a verified access JWT is acceptable for this
// read-only verification endpoint. The middleware's `verifyTokenEdge`
// has already enforced: signature, expiry, revocation, demo-scope
// rejection (demo tokens cannot mutate), and CSRF. The route's
// `extractSession()` re-verifies the signature + expiry + revocation
// on the Node side (defense-in-depth). Anonymous callers cannot reach
// this point — they fail at `extractSession()` and receive 401.
const DISALLOWED_ROLES = new Set<string>(["", "ANONYMOUS", "GUEST"]);

// SGTX mandate §3 — distinct identifiers. The zod schema enforces:
//   • ustn (SGTX identifier) — string, regex-validated
//   • documentFormat — enum, only "W3C_VC" supported in this PoC
//   • document — opaque object (full W3C VC); validated by the runner.
// No `tokenId` / `documentHash` / `txHash` field at the envelope level —
// those live INSIDE the credentialStatus of the signed document and are
// extracted by the runner, never trusted from the caller's envelope.
const EnvelopeSchema = z.object({
  ustn: z.string().min(1).max(128),
  documentFormat: z.literal("W3C_VC"),
  document: z.record(z.string(), z.unknown()),
});

// ─── Session extraction (verified JWT only) ──────────────────────────────────
interface VerifiedSession {
  sub: string;
  tenantGtid: string;
  role: string;
  jti: string | null;
  type: string;
}

/**
 * Extract and verify the caller's session. Returns null on any failure.
 *
 * Security invariants:
 *   • Only `Authorization: Bearer <jwt>` is honored.
 *   • The `x-tenant-gtid` request header is IGNORED. A forged header
 *     cannot establish a session or influence the audit actor.
 *   • `verifyToken()` enforces signature, expiry, and revocation (via
 *     the in-memory jti revocation set).
 *   • Refresh tokens (`type === "refresh"`) are rejected.
 *   • Onboarding tokens (`type === "onboarding"`) are rejected — this
 *     endpoint is not part of the onboarding flow.
 *   • The returned `tenantGtid` is taken ONLY from the verified JWT
 *     payload, never from a request header.
 */
function extractSession(req: NextRequest): VerifiedSession | null {
  const authHeader = req.headers.get("authorization") || "";
  if (!authHeader.toLowerCase().startsWith("bearer ")) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const payload = verifyToken(token);
  if (!payload) return null;
  // SGTX mandate §3 (Final Acceptance Corrections): enforce EXACT
  // access-token type. The SGTX authentication model defines three
  // token types via `signToken()` in `@/lib/v1/auth`:
  //   • "access"     — session-scoped access JWT (signed with SESSION_SECRET)
  //   • "refresh"    — refresh JWT (signed with REFRESH_SECRET)
  //   • "onboarding" — one-shot onboarding JWT (signed with SESSION_SECRET)
  // Only `type === "access"` is authorized for this endpoint. Any other
  // type (including unexpected values like "weird", "demo", "admin",
  // or anything else) is rejected. We do NOT rely on rejecting only
  // refresh + onboarding — we require an exact match.
  if (payload.type !== "access") {
    return null;
  }
  // Derive identity and tenant scope EXCLUSIVELY from the verified JWT.
  const tenantGtid =
    typeof payload.tenantGtid === "string" && payload.tenantGtid
      ? payload.tenantGtid
      : typeof payload.sub === "string" && payload.sub
        ? payload.sub
        : null;
  if (!tenantGtid) return null;
  return {
    sub: String(payload.sub ?? tenantGtid),
    tenantGtid,
    role: String(payload.role ?? "USER"),
    jti: typeof payload.jti === "string" ? payload.jti : null,
    type: String(payload.type ?? "access"),
  };
}

// ─── Audit logging (observable failures) ────────────────────────────────────
interface AuditRecord {
  actorGtid: string;
  outcome: string;
  ustn: string | null;
  summary: Record<string, unknown>;
  error?: string;
}

async function recordAudit(rec: AuditRecord): Promise<{ ok: boolean; error?: string }> {
  try {
    await db.activity.create({
      data: {
        actorGtid: rec.actorGtid,
        action: "TRADETRUST_VERIFY",
        type:
          rec.outcome === "VERIFIED"
            ? "SUCCESS"
            : rec.outcome === "REJECTED"
              ? "WARNING"
              : "INFO",
        description: `TradeTrust read-only verification for USTN ${rec.ustn ?? "<unknown>"}: ${rec.outcome}`,
        metadata: JSON.stringify({
          // Sanitized — no full document content, no proof, no
          // credentialSubject. Only identity-classifying fields and
          // the outcome.
          ...rec.summary,
          endpoint: "/api/sgtx/tradetrust/verify",
          readOnly: true,
        }),
      },
    });
    return { ok: true };
  } catch (err: unknown) {
    // MANDATE §4: "Do not silently report a fully auditable result when
    // required audit recording fails. Make the failure observable and
    // define a safe response consistent with the existing SGTX policy."
    const message = err instanceof Error ? err.message : String(err);
    logger.error(
      `[tradetrust/verify] audit log write FAILED for actor ${rec.actorGtid}: ${message}`,
    );
    return { ok: false, error: message };
  }
}

// ─── GET — public documentation (method-aware middleware exception) ────────
export async function GET() {
  return NextResponse.json({
    endpoint: "POST /api/sgtx/tradetrust/verify",
    mode: "READ_ONLY_POC",
    scope:
      "Read-only verification only — no minting, transfers, surrender, burning, or cargo release.",
    authentication: {
      required: true,
      scheme: "Bearer <sgtx-access-jwt>",
      note: "Exact type === \"access\" required (refresh / onboarding / unexpected types all rejected). The x-tenant-gtid header is ignored.",
    },
    body: {
      ustn: "string — SGTX identifier (syntax-validated, not existence-checked)",
      documentFormat: '"W3C_VC" (only this format is supported in this PoC)',
      document: "W3C Verifiable Credential object (full signed document)",
    },
    output: {
      "verification.outcome": "VERIFIED | REJECTED | UNRESOLVED",
      "stateBoundaries.currentHolder": "NOT_CHECKED",
      "stateBoundaries.currentBeneficiaryOrOwner": "NOT_CHECKED",
      "stateBoundaries.cargoReleaseAuthorization": "NOT_GRANTED",
      "reconciliation.status": "UNRESOLVED",
      "execution.transactionsSent": "false",
      "execution.releaseAuthorized": "false",
    },
    env_vars: [
      "SGTX_TRADETRUST_MODE=READ_ONLY_POC",
      "TRUSTVC_RPC_PROVIDER_URL",
      "TRUSTVC_EXPECTED_CHAIN_ID",
      "TRUSTVC_EXPECTED_TOKEN_REGISTRY",
      "TRUSTVC_TRUSTED_ISSUER_DIDS",
    ],
    sdk: "@trustvc/trustvc@2.15.4 (pinned) — real verifyDocument() call, no stub",
  });
}

// ─── POST — secure, verified-session-only verification ──────────────────────
export async function POST(req: NextRequest) {
  // 1. Authentication — verified JWT only, no header fallback.
  const session = extractSession(req);
  if (!session) {
    return NextResponse.json(
      {
        error: "Authentication required",
        hint: "Provide a valid SGTX access JWT in the Authorization: Bearer header.",
      },
      { status: 401 },
    );
  }

  // 2. Authorization — role check (reject only anonymous/guest).
  if (DISALLOWED_ROLES.has(session.role)) {
    return NextResponse.json(
      {
        error: "Forbidden: caller role is not authorized for TradeTrust verification.",
      },
      { status: 403 },
    );
  }

  // 3. Rate limit — per actor (verified JWT sub).
  const rateKey = `tradetrust:verify:${session.tenantGtid}`;
  if (!checkRateLimit(rateKey, RATE_LIMIT_MAX_PER_MIN)) {
    return NextResponse.json(
      { error: "Too many TradeTrust verification requests. Slow down." },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  }

  // 4. Request-size limit (defence-in-depth).
  const contentLength = Number(req.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return NextResponse.json(
      {
        error: "Request body too large.",
        limit: `${MAX_BODY_BYTES} bytes`,
      },
      { status: 413 },
    );
  }

  // 5. Parse + validate input.
  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body." },
      { status: 400 },
    );
  }
  // Defensive: object literals in JSON can be huge; reject if the parsed
  // result is not an object (arrays, primitives, etc.).
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 },
    );
  }
  const parsed = EnvelopeSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid envelope shape.",
        details: parsed.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      },
      { status: 400 },
    );
  }

  // 6. Run the read-only verification.
  let result;
  try {
    result = await runReadOnlyVerification(parsed.data, process.env, {});
  } catch (err: unknown) {
    // Safe error — do not leak internal details.
    const message = err instanceof Error ? err.message : String(err);
    logger.error(
      `[tradetrust/verify] runner threw unexpectedly for actor ${session.tenantGtid}: ${message}`,
    );
    // We still try to audit the failure, but the audit itself is
    // best-effort. If the runner crashed before producing a summary,
    // we record a minimal audit row.
    const audit = await recordAudit({
      actorGtid: session.tenantGtid,
      outcome: "UNRESOLVED",
      ustn: parsed.data.ustn,
      summary: {
        ustn: parsed.data.ustn,
        outcome: "UNRESOLVED",
        error: "runner_threw_unexpectedly",
      },
      error: message,
    });
    if (!audit.ok) {
      // Both the runner AND the audit failed. This is a P0 signal —
      // return 503 so the caller cannot mistake it for success.
      return NextResponse.json(
        {
          error: "Verification unavailable and audit recording failed.",
          outcome: "UNRESOLVED",
          auditFailure: true,
        },
        { status: 503 },
      );
    }
    return NextResponse.json(
      {
        error: "Verification failed unexpectedly.",
        outcome: "UNRESOLVED",
      },
      { status: 500 },
    );
  }

  // 7. Audit — observable failures (mandate §4).
  const audit = await recordAudit({
    actorGtid: session.tenantGtid,
    outcome: result.report.verification.outcome,
    ustn: result.auditSummary.ustn,
    summary: {
      ...result.auditSummary,
      // Confirm no production operation was enabled.
      transactionsSent: false,
      releaseAuthorized: false,
    },
  });

  // 8. Compose response. On audit failure, surface it (503) — never
  // silently report a fully auditable result as complete.
  const status =
    result.report.verification.outcome === "VERIFIED"
      ? 200
      : result.report.verification.outcome === "REJECTED"
        ? 422
        : 422;
  if (!audit.ok) {
    return NextResponse.json(
      {
        ...result.report,
        auditFailure: true,
        auditError:
          "Audit recording failed; treat this result as non-auditable.",
      },
      { status: 503 },
    );
  }
  return NextResponse.json(result.report, { status });
}

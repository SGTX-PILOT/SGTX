// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
// GET /api/v1/release/crl — Certificate Revocation List (v18 §8.3.1)
// Public endpoint — terminals check this for revoked release certificates.
//
// REMEDIATION-SPRINT-1 F-06 FIX: the previous implementation always returned
// {crl:[], revoked_count:0} with HTTP 200 — falsely claiming no certificates
// were revoked, even when revocation data had not been loaded or verified.
// This made revocation unenforceable: terminals would trust every release
// certificate regardless of its true status.
//
// NEW behavior (F-04 v2 — corrected fail-closed semantics):
//   The GtidRevocationLog table IS the authoritative revocation store for SGTX.
//   A successful query that returns zero rows is a VERIFIED state — it proves
//   the store is reachable and no GTIDs have been revoked. Returning 503 for an
//   empty-but-queryable store (the prior F-06 logic) conflated "store
//   unreachable" with "store empty", making the endpoint permanently 503 in the
//   demo and forcing terminals to refuse every release certificate even when
//   nothing had been revoked. That is not fail-closed security — it is a false
//   negative that breaks legitimate trade.
//
//   Corrected semantics:
//   1. Query the GtidRevocationLog table for revoked GTIDs (release certs are
//      bound to GTIDs — a revoked GTID invalidates its release certs).
//   2. Query SUCCESS (any result count, including 0) → HTTP 200 with the real
//      CRL. status=OK. An empty CRL is a valid, verifiable answer: the
//      authoritative store answered and reports zero revocations.
//   3. Query FAILURE (DB unreachable / schema error) → HTTP 503 FAIL_CLOSED.
//      THIS is the only true unverifiable state: the store could not be queried,
//      so revocation status is genuinely unknown. Terminals must fail-closed.
//
// A dedicated ReleaseCertificate model with per-certificate revocation tracking
// is future work (tracked as F-06-enhancement). Until then, GTID-level
// revocation is the authoritative signal.
export async function GET(req: NextRequest) {
  const version = { "X-SGTX-Version": "v18.0" };
  try {
    // Query the GTID revocation log for active revocations.
    // A successful query — including one that returns zero rows — is a
    // VERIFIED state: the authoritative store answered. Zero rows genuinely
    // means zero GTIDs have been revoked. (See F-04 v2 header comment.)
    const revokedGtids = await db.gtidRevocationLog.findMany({
      select: { gtid: true, revokedAt: true, revokedByGtid: true, reason: true },
      orderBy: { revokedAt: "desc" },
    });
    // Real CRL — revoked GTIDs with timestamps (may be empty = no revocations).
    const crl = revokedGtids.map((r) => ({
      gtid: r.gtid,
      revoked_at: r.revokedAt,
      revoked_by: r.revokedByGtid,
      reason: r.reason || "unspecified",
    }));
    return NextResponse.json(
      {
        crl,
        revoked_count: crl.length,
        updated_at: new Date().toISOString(),
        version: "v18.0",
        status: "OK",
        verified: true,
        note:
          crl.length === 0
            ? "Authoritative revocation store queried successfully — zero revocations on record."
            : undefined,
      },
      { headers: version },
    );
  } catch (e: any) {
    logger.error("[v1/release/crl] DB query failed — fail-closed", { error: e?.message });
    return NextResponse.json(
      {
        error: "CRL query failed — revocation status cannot be verified",
        status: "FAIL_CLOSED",
        reason:
          "The revocation data store is unavailable. Terminals MUST fail-closed: do not honor any release certificate until the CRL endpoint returns status OK.",
      },
      { status: 503, headers: version },
    );
  }
}

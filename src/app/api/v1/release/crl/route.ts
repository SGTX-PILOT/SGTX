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
// NEW fail-closed behavior:
//   1. Query the GtidRevocationLog table for revoked GTIDs (release certs are
//      bound to GTIDs — a revoked GTID invalidates its release certs).
//   2. If the query succeeds → return the real CRL (revoked GTIDs + timestamps).
//   3. If the query fails OR the revocation store is empty/unavailable → return
//      HTTP 503 with a fail-closed message instructing terminals to NOT trust
//      any release certificate until the CRL is verifiable.
//
// A dedicated ReleaseCertificate model with per-certificate revocation tracking
// is future work (tracked as F-06-enhancement). Until then, GTID-level
// revocation is the authoritative signal.
export async function GET(req: NextRequest) {
  const version = { "X-SGTX-Version": "v18.0" };
  try {
    // Query the GTID revocation log for active revocations.
    const revokedGtids = await db.gtidRevocationLog.findMany({
      select: { gtid: true, revokedAt: true, revokedByGtid: true, reason: true },
      orderBy: { revokedAt: "desc" },
    });
    if (!revokedGtids || revokedGtids.length === 0) {
      // Fail-closed: no revocation data loaded does NOT mean "no revocations."
      // Terminals must not interpret an empty CRL as "all certificates valid."
      return NextResponse.json(
        {
          crl: [],
          revoked_count: 0,
          updated_at: new Date().toISOString(),
          version: "v18.0",
          status: "FAIL_CLOSED",
          reason:
            "No revocation records found in the authoritative store. This does NOT certify that all release certificates are valid — it means revocation status cannot be verified. Terminals MUST fail-closed: do not honor any release certificate until the CRL contains verifiable data.",
        },
        { status: 503, headers: version },
      );
    }
    // Real CRL — revoked GTIDs with timestamps.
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

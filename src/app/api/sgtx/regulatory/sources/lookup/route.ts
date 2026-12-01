// @ts-nocheck
// SGTX Phase 2 §7 ADMIN — Regulatory Source lookup API
//   GET /api/sgtx/regulatory/sources/lookup
//   Query: ?jurisdictionId=X&legalStatus=Y
//   Returns: RegulatorySource rows — lets the admin view the source backing
//   for each classification / tariff / origin / trade-agreement rule.
//   Mirrors the Phase 1 /api/sgtx/jurisdiction/sources GET (returns a JSON array).
//
// NOTE (API-AUDIT): the previous implementation called
//   `db.regulatorySource.findMany({ where, include: { jurisdiction }, orderBy })`
// but no `RegulatorySource` model exists in prisma/schema.prisma, and none of
// the candidate real models (RegulatoryChangeLog, RegulatoryChangeV2,
// RegulatorySnapshot) expose both a `jurisdiction` relation (with code/name)
// and the source-tracking fields (legalStatus, verificationStatus, sourceHash).
// The endpoint returns 501 Not Implemented until a matching schema model is
// added. (For read-only source listings, see the in-memory seed served by
// /api/sgtx/jurisdiction/sources/[id].)
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const jurisdictionId =
      url.searchParams.get("jurisdictionId") || undefined;
    const legalStatus = url.searchParams.get("legalStatus") || undefined;

    return NextResponse.json(
      {
        ok: false,
        error:
          "This endpoint is not yet implemented (awaiting schema model: RegulatorySource with jurisdiction relation + legalStatus/verificationStatus/sourceHash fields)",
        model: "RegulatorySource",
        filters: { jurisdictionId, legalStatus },
      },
      { status: 501 },
    );
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/sources/lookup] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

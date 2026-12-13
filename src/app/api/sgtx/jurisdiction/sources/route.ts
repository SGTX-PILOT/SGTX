// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// POST /api/sgtx/jurisdiction/sources
// Body: {
//   jurisdictionCode?: string,   // links source to a jurisdiction by code
//   jurisdictionId?: string,    // OR direct id (one of the two)
//   sourceType: string,         // LAW | REGULATION | CUSTOMS_TARIFF | ...
//   title: string,
//   officialUrl?: string,
//   publicationDate?: string (ISO),
//   effectiveDate?: string (ISO),
//   expiryDate?: string (ISO),
//   sourceHash?: string,        // SHA-256 of the source document
//   authority?: string,
//   language?: string,
//   legalStatus?: string,       // IN_FORCE | SUPERSEDED | REPEALED | DRAFT | PROPOSED
//   verificationStatus?: string, // VERIFIED | UNVERIFIED | STALE | MISSING_SOURCE
//   lastChecked?: string (ISO),
//   description?: string,
// }
// Creates a new RegulatorySource row. Returns the created source.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

function parseDate(v: any): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.jurisdiction.sources", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body?.sourceType || !body?.title) {
      return NextResponse.json(
        { error: "sourceType and title required" },
        { status: 400 },
      );
    }

    // Resolve jurisdiction — prefer explicit id, fall back to code lookup.
    let jurisdictionId: string | null = body.jurisdictionId || null;
    if (!jurisdictionId && body.jurisdictionCode) {
      try {
        // API-AUDIT FIX: the previous call referenced `db.jurisdictionFabric`
        // (a phantom Prisma model — the Jurisdiction Fabric lives as an
        // in-memory seed, not a Prisma table). Use the real `Jurisdiction`
        // model, which has `countryCode @unique` instead of `code`.
        const j = await db.jurisdiction.findUnique({
          where: { countryCode: String(body.jurisdictionCode).toUpperCase() },
          select: { id: true },
        });
        jurisdictionId = j ? j.id : null;
      } catch (e: any) {
        logger.warn(
          "[api/sgtx/jurisdiction/sources] jurisdiction lookup failed",
          { code: body.jurisdictionCode, error: e?.message },
        );
      }
    }

    // API-AUDIT FIX: the previous implementation called
    //   `db.regulatorySource.create({ data: { ... } })`
    // but no `RegulatorySource` model exists in prisma/schema.prisma, and
    // none of the candidate real models (RegulatoryChangeLog,
    // RegulatoryChangeV2, RegulatorySnapshot) expose the full field set
    // (sourceType, officialUrl, sourceHash, legalStatus, verificationStatus,
    // lastChecked, ...). Until a matching schema model is added, this
    // endpoint returns 501 Not Implemented.
    return NextResponse.json(
      {
        ok: false,
        error:
          "This endpoint is not yet implemented (awaiting schema model: RegulatorySource with sourceType/officialUrl/sourceHash/legalStatus/verificationStatus fields)",
        model: "RegulatorySource",
        jurisdictionId,
      },
      { status: 501 },
    );
  } catch (err: any) {
    logger.error("[api/sgtx/jurisdiction/sources] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

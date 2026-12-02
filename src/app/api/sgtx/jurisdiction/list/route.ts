// @ts-nocheck
// GET /api/sgtx/jurisdiction/list
// Query params:
//   ?type=SOVEREIGN_COUNTRY|CUSTOMS_UNION|... (JurisdictionFabric.jurisdictionType)
//   ?country=EG (filter by underlying sovereign country code)
// Returns all jurisdictions matching the (optional) filters, ordered by code.
//
// API-AUDIT FIX 2026-11-11: this route previously queried
// `db.jurisdictionFabric.findMany(...)` — a Prisma model that does not exist
// (the Jurisdiction Fabric lives as an in-memory seed in
// src/lib/sgtx/jurisdiction-fabric/seed.ts per v17 §20.6), so every call 500'd
// with "Cannot read properties of undefined (reading 'findMany')".
// The route now serves from the authoritative fabric seed.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { JURISDICTIONS_SEED } from "@/lib/sgtx/jurisdiction-fabric/seed";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type") || undefined;
    const country = searchParams.get("country")?.toUpperCase() || undefined;

    let jurisdictions = JURISDICTIONS_SEED;
    if (type) {
      jurisdictions = jurisdictions.filter((j) => j.type === type.toUpperCase());
    }
    if (country) {
      jurisdictions = jurisdictions.filter((j) => (j.country ?? j.code) === country);
    }
    jurisdictions = [...jurisdictions].sort((a, b) => a.code.localeCompare(b.code));

    return NextResponse.json({ jurisdictions, count: jurisdictions.length });
  } catch (err: any) {
    logger.error("[api/sgtx/jurisdiction/list] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// SGTX — Canonical transport taxonomy endpoint (Master Logistics Baseline §8).
// GET /api/sgtx/taxonomy → the ONE versioned catalogue (4 separated concepts
// + normalizers). Consumers (forms, APIs, reporting) import from HERE; new
// mode lists must not be created.
// GET /api/sgtx/taxonomy?normalize=OCEAN → normalization sample.
import { NextRequest, NextResponse } from "next/server";
import {
  TRANSPORT_TAXONOMY,
  normalizeMode,
  normalizeServiceType,
  normalizeMovement,
  normalizeCapability,
  decomposeLegacyMode,
} from "@/lib/sgtx/taxonomy";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const normalize = req.nextUrl.searchParams.get("normalize");
  if (normalize) {
    return NextResponse.json({
      input: normalize,
      mode: normalizeMode(normalize),
      serviceType: normalizeServiceType(normalize),
      movementPattern: normalizeMovement(normalize),
      capability: normalizeCapability(normalize),
      decomposeLegacy: decomposeLegacyMode(normalize),
    });
  }
  return NextResponse.json({
    ok: true,
    taxonomy: TRANSPORT_TAXONOMY,
    normalizers: ["normalizeMode", "normalizeServiceType", "normalizeMovement", "normalizeCapability", "decomposeLegacyMode"],
    note:
      "Single source of truth (Master Logistics Baseline §8): physical mode, service/handling type, movement pattern and provider capability are SEPARATE concepts. All forms, APIs and reporting consume this versioned catalogue; legacy spellings pass through the normalizers.",
  });
}

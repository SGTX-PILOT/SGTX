// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// SGTX Phase 2 §7 ADMIN — Product Regulatory Profile API
//   GET  /api/sgtx/regulatory/products           — list profiles (optional ?hs6=&status=)
//   POST /api/sgtx/regulatory/products           — upsert a profile
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { upsertProductProfile } from "@/lib/sgtx/classification";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

// GET — list all regulatory profiles. Optional filters: hs6, status.
//
// NOTE (API-AUDIT): the previous implementation called
//   `db.productRegulatoryProfile.findMany({ where, orderBy })`
// but no `ProductRegulatoryProfile` model exists in prisma/schema.prisma.
// The closest real model is `CountryRegulatoryProfile` (per-country rules,
// keyed by countryCode). Renamed to that model. The `hs6` and `status` query
// filters do not exist as columns on CountryRegulatoryProfile, so they are
// ignored (logged) rather than crashing Prisma. If full per-HS-code product
// profile semantics are needed, a dedicated schema model must be added.
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const hs6 = url.searchParams.get("hs6")?.trim() || undefined;
    const status = url.searchParams.get("status")?.trim() || undefined;
    if (hs6 || status) {
      logger.warn(
        "[api/sgtx/regulatory/products] GET received unsupported filters (hs6/status) — CountryRegulatoryProfile has no such columns; filters ignored",
        { hs6, status },
      );
    }

    const profiles = await db.countryRegulatoryProfile.findMany({
      orderBy: [{ updatedAt: "desc" }],
    });
    return NextResponse.json({ profiles, count: profiles.length });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/products] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// POST — upsert a ProductRegulatoryProfile. Body = profile fields.
// Calls upsertProductProfile (find-then-upsert keyed on hs6).
export async function POST(req: Request) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.regulatory.products", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "request body required" },
        { status: 400 },
      );
    }
    if (!body.hs6 || !body.productName) {
      return NextResponse.json(
        { error: "hs6 and productName required" },
        { status: 400 },
      );
    }
    const profile = await upsertProductProfile(body);
    return NextResponse.json({ profile });
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/products] POST failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

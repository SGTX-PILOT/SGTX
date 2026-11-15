// @ts-nocheck
// SGTX Phase 2 §7 ADMIN — Classification Rules API
//   GET /api/sgtx/regulatory/classification/rules/[id] — fetch a single rule.
//
// NOTE (API-AUDIT): the previous implementation called
//   `db.classificationRule.findUnique({ where: { id }, include: { jurisdiction, source } })`
// but no `ClassificationRule` model exists in prisma/schema.prisma, and none of
// the candidate real models (HsTariffRate, FtaPreferenceRule, JurisdictionBondRule,
// PortSpecialRule, CarrierDemurrageTariff) expose both a `jurisdiction` relation
// (with code/name) and a `source` relation (with id/title). The endpoint returns
// 501 Not Implemented until a matching schema model is added.
import { NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    return NextResponse.json(
      {
        ok: false,
        error:
          "This endpoint is not yet implemented (awaiting schema model: ClassificationRule with jurisdiction + source relations)",
        model: "ClassificationRule",
        id,
      },
      { status: 501 },
    );
  } catch (err: any) {
    logger.error("[api/sgtx/regulatory/classification/rules/[id]] GET failed", {
      error: err?.message,
    });
    return NextResponse.json(
      { error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

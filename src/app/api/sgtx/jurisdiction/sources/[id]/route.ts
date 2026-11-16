// @ts-nocheck
// GET /api/sgtx/jurisdiction/sources/[id] — fetch a single regulatory source by id.
//
// API-AUDIT FIX 2026-11-11: this route previously queried
// `db.regulatorySource.findUnique(...)` — a Prisma model that does not exist
// (every call 500'd with "Cannot read properties of undefined (reading
// 'findUnique')"). The blueprint's RegulatorySource (a law / regulation /
// tariff / official notice, Art 6-8) is represented in this codebase by the
// legal references carried on the Jurisdiction Fabric seed rules
// (src/lib/sgtx/jurisdiction-fabric/seed.ts). Source ids are
// `{jurisdictionCode}-{ruleIndex}` — e.g. `EG-0` is Egypt's first rule's
// legal source.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { JURISDICTIONS_SEED } from "@/lib/sgtx/jurisdiction-fabric/seed";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "id required" }, { status: 400 });
    }
    const match = /^([A-Za-z]{2,5})-(\d+)$/.exec(id);
    if (!match) {
      return NextResponse.json(
        { error: "malformed source id", expected: "{jurisdictionCode}-{ruleIndex}, e.g. EG-0" },
        { status: 400 },
      );
    }
    const code = match[1].toUpperCase();
    const ruleIndex = Number(match[2]);
    const jurisdiction = JURISDICTIONS_SEED.find((j) => j.code.toUpperCase() === code);
    if (!jurisdiction) {
      return NextResponse.json({ error: "jurisdiction not found", code }, { status: 404 });
    }
    const rule = jurisdiction.rules[ruleIndex];
    if (!rule) {
      return NextResponse.json({ error: "source not found", id }, { status: 404 });
    }
    return NextResponse.json({
      source: {
        id,
        jurisdiction: { code: jurisdiction.code, name: jurisdiction.name },
        authority: rule.authority,
        legalRef: rule.legalRef,
        rule: rule.rule,
        category: rule.category,
        precedence: rule.precedence,
      },
    });
  } catch (err: any) {
    logger.error("[api/sgtx/jurisdiction/sources/[id]] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

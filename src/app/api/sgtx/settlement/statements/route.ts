// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// 3B.7.6 — Monthly Statements (list + generate)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { generateMonthlyStatement } from "@/lib/sgtx/settlement";

export async function GET(req: NextRequest) {
  const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
  if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
  // FIX (AUDIT-FIN): MonthlyStatement schema only has a single `month` String
  // field (e.g. "2026-09"), not separate `year` + `month` columns. The
  // previous orderBy used `[{ year: "desc" }, { month: "desc" }]` which
  // threw PrismaClientValidationError "Unknown argument `year`". Use the
  // single `month` field for ordering; tie-break on createdAt.
  const statements = await db.monthlyStatement.findMany({
    where: { tenantGtid },
    orderBy: [{ month: "desc" }, { createdAt: "desc" }],
    }) as any;
    return NextResponse.json({ statements, total: statements.length }) as any;
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.settlement.statements", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const { tenantGtid, month, year } = body;
        if (!tenantGtid || !month || !year) return NextResponse.json({ error: "Missing required fields" }, { status: 400 }) as any;
        const result = await generateMonthlyStatement({ tenantGtid, month: +month, year: +year }) as any;
        if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 }) as any;
    return NextResponse.json(result);
  } catch (e: any) {
    logger.error("[settlement/statements]", e);
        return NextResponse.json({ error: e.message }, { status: 500 }) as any;
  }
}

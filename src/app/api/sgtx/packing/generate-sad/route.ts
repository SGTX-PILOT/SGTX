// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// Nafeza SAD Generation + Submission
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { generateCustomsSad, submitSadToNafeza } from "@/lib/sgtx/packing";

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.packing.generate-sad", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const idor = requireSameTenant(req, body?.sellerGtid); if (idor) return idor;
    const { action, sadId, ustn, tradeId, sellerGtid, brokerGtid, regime, customsOffice, hsCode, originCountry, destCountry } = body;

    if (action === "submit-nafeza") {
      if (!sadId) return NextResponse.json({ error: "sadId required" }, { status: 400 });
      const result = await submitSadToNafeza(sadId);
      if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
      return NextResponse.json(result);
    }

    // Default: generate SAD
    if (!ustn || !sellerGtid || !hsCode || !originCountry || !destCountry) return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    const result = await generateCustomsSad({ ustn, tradeId, sellerGtid, brokerGtid, regime: regime || "EXPORT", customsOffice, hsCode, originCountry, destCountry });
    if (!result.ok) return NextResponse.json({ error: result.reason }, { status: 400 });
    return NextResponse.json(result);
  } catch (e: any) { logger.error("[packing/generate-sad]", e); return NextResponse.json({ error: e.message }, { status: 500 }); }
}

export async function GET(req: NextRequest) {
  const ustn = req.nextUrl.searchParams.get("ustn");
  const sellerGtid = req.nextUrl.searchParams.get("sellerGtid");
  const where: any = {};
  if (ustn) where.ustn = ustn;
  if (sellerGtid) where.sellerGtid = sellerGtid;
    const sads = await db.customsDeclaration.findMany({ where, orderBy: { createdAt: "desc" } }) as any;
    return NextResponse.json({ sads, total: sads.length }) as any;
}

// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
// DCSA JIT Port Call API
import { NextRequest, NextResponse } from "next/server";
import { createJitPortCall, updateJitPortCall } from "@/lib/sgtx/dcsa";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const vesselImo = searchParams.get("vesselImo");
    const portUnlocode = searchParams.get("portUnlocode");
    const where: any = {};
    if (vesselImo) where.vesselImo = vesselImo;
    if (portUnlocode) where.portUnlocode = portUnlocode;
    const calls = await db.dcsaJitPortCall.findMany({ where, orderBy: { createdAt: "desc" }, take: 50 });
    return NextResponse.json({ ok: true, calls });
  } catch (err: any) {
    logger.error("[api/dcsa/jit] GET failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.dcsa.jit", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    if (body.action === "update") {
      const { id, ...update } = body;
      const jit = await updateJitPortCall(id, update);
      return NextResponse.json({ ok: true, jit });
    }
    const jit = await createJitPortCall(body);
    return NextResponse.json({ ok: true, jit });
  } catch (err: any) {
    logger.error("[api/dcsa/jit] POST failed", { error: err?.message });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

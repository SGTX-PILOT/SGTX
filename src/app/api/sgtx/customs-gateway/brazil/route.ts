// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ref = req.nextUrl.searchParams.get("reference") || "";
    const brazil = await import("@/lib/sgtx/customs-gateway/adapters/brazil-adapter");
    const desc = brazil.getBRAdapterDescriptor();
    if (ref) {
      // Status lookup
      // API-AUDIT FIX 2026-11-11: the shared template dispatched on an
      // undefined `country` variable, cross-calling OTHER countries' adapter
      // functions. Each country route uses ONLY its own adapter.
      const status = await brazil.getBRDUIMPStatus(ref);
      return NextResponse.json({ ok: true, status, adapter: desc });
    }
    return NextResponse.json({ ok: true, adapter: desc });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const govResult = await requireGovernor(req, { action: "sgtx.customs-gateway.brazil", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const brazil = await import("@/lib/sgtx/customs-gateway/adapters/brazil-adapter");
    const result = await brazil.submitBRDUIMP(body);
    return NextResponse.json({ ok: true, result });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

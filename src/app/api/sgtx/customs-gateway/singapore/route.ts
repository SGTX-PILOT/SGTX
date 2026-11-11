// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ref = req.nextUrl.searchParams.get("reference") || "";
    const singapore = await import("@/lib/sgtx/customs-gateway/adapters/singapore-adapter");
    const desc = singapore.getSGAdapterDescriptor();
    if (ref) {
      // Status lookup
      // API-AUDIT FIX 2026-11-11: the shared template dispatched on an
      // undefined `country` variable, cross-calling OTHER countries' adapter
      // functions. Each country route uses ONLY its own adapter.
      const status = await singapore.getSGDeclarationStatus(ref);
      return NextResponse.json({ ok: true, status, adapter: desc });
    }
    return NextResponse.json({ ok: true, adapter: desc });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const govResult = await requireGovernor(req, { action: "sgtx.customs-gateway.singapore", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const singapore = await import("@/lib/sgtx/customs-gateway/adapters/singapore-adapter");
    const result = await singapore.submitSGDeclaration(body);
    return NextResponse.json({ ok: true, result });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

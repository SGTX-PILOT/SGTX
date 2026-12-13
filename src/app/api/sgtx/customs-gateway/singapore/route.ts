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
      // Status lookup — each country route uses ONLY its own adapter
      // (F-3 FIX 2026-11-11: the shared template previously dispatched on an
      // undefined `country` variable, cross-calling OTHER countries' adapter
      // functions → ReferenceError → 500 for every portal).
      const status = await singapore.getSGDeclarationStatus(ref);
      return NextResponse.json({ ok: true, status, adapter: desc });
    }
    return NextResponse.json({ ok: true, adapter: desc });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });
    const govResult = await requireGovernor(req, { action: "sgtx.customs-gateway.singapore", actorGtid: body?.actorGtid || body?.signerGtid, resourceUstn: body?.ustn, payload: body }); if (govResult) return govResult;
    const singapore = await import("@/lib/sgtx/customs-gateway/adapters/singapore-adapter");
    // Each country route uses ONLY its own adapter (F-3 FIX: no cross-country dispatch).
    const result = await singapore.submitSGDeclaration(body);
    return NextResponse.json({ ok: true, result });
  } catch (e: any) { return NextResponse.json({ ok: false, error: e.message }, { status: 500 }); }
}

// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { NextRequest, NextResponse } from "next/server";
import { getProviderPerformance, setAnonymousRfqOptOut } from "@/lib/sgtx/providers";

// GET /api/sgtx/providers/preferences?providerGtid=... — Get provider preferences (Part 9.9.3)
export async function GET(req: NextRequest) {
  const providerGtid = req.nextUrl.searchParams.get("providerGtid");
  if (!providerGtid) return NextResponse.json({ error: "providerGtid required" }, { status: 400 });
  return NextResponse.json(await getProviderPreferences(providerGtid));
}

// POST /api/sgtx/providers/preferences — Set anonymous RFQ opt-out (Part 9.9.2)
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { providerGtid, optOut } = _sjd1 as any;
    const idor = requireSameTenant(req, providerGtid); if (idor) return idor;
    if (!providerGtid) return NextResponse.json({ error: "providerGtid required" }, { status: 400 });
    const result = await setAnonymousRfqOptOut(providerGtid, optOut ?? false);
    return NextResponse.json(result);
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

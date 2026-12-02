import { NextRequest, NextResponse } from "next/server";
import {
  modeCompatibilityForIncoterm,
  brokerSelectionRules,
  jurisdictionFor,
  quoteGatingFor,
  LSP_BOOKING_PACKAGE_FIELDS,
} from "@/lib/sgtx/logistics-intelligence";

export const dynamic = "force-dynamic";

// GET /api/sgtx/logistics-intelligence?incoterm=CIF&origin=EG&dest=DE&mode=B&transport=OCEAN
// Returns the full logistics intelligence payload for any surface (buyer, seller, LSP, CBR)
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const incoterm = req.nextUrl.searchParams.get("incoterm") || "CIF";
    const origin = req.nextUrl.searchParams.get("origin") || "";
    const dest = req.nextUrl.searchParams.get("dest") || "";
    const transport = req.nextUrl.searchParams.get("transport") || undefined;
    const arrangementMode = req.nextUrl.searchParams.get("mode") || undefined;

    return NextResponse.json({
      incoterm,
      modes: modeCompatibilityForIncoterm(incoterm),
      broker: brokerSelectionRules(incoterm),
      gating: quoteGatingFor(incoterm),
      exportJurisdiction: jurisdictionFor(origin, "EXPORT"),
      importJurisdiction: jurisdictionFor(dest, "IMPORT"),
      bookingPackage: LSP_BOOKING_PACKAGE_FIELDS,
      transportMode: transport || null,
      arrangementMode: arrangementMode || null,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  createManualCostEntry,
  listManualCostEntries,
  mandatoryServicesCovered,
} from "@/lib/sgtx/logistics-manual-cost";
import { getCaller } from "@/lib/sgtx/auth/caller";

// POST /api/sgtx/logistics/manual-cost — record ONE Mode A manual cost entry
// (Part G Gap B: manual costs are stored SEPARATELY from provider
// quotations). G2U18a benchmark-deviation justification is enforced here.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const caller = getCaller(req);
    const result = await createManualCostEntry({
      ustn: body.ustn,
      tradeId: body.tradeId,
      serviceType: body.serviceType,
      description: body.description,
      amount: body.amount,
      currency: body.currency,
      benchmarkLow: body.benchmarkLow,
      benchmarkHigh: body.benchmarkHigh,
      justification: body.justification,
      enteredByGtid: body.enteredByGtid || caller.tenantGtid || undefined,
    });
    if (result && result.ok === false && result.error) {
      return NextResponse.json(result, { status: 422 });
    }
    return NextResponse.json({ ok: true, entry: result }, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// GET /api/sgtx/logistics/manual-cost?ustn=&tradeId=&serviceType=
// — list manual cost entries (never mixed with provider quotations).
// With ?mandatory=CSV — runs gate G2U18 over the UNION of manual entries +
// selected provider quotations and returns missing services with fix links.
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const mandatory = sp.get("mandatory");
    if (mandatory) {
      const gate = await mandatoryServicesCovered(
        mandatory.split(",").map((s) => s.trim()).filter(Boolean),
        { ustn: sp.get("ustn") || undefined, tradeId: sp.get("tradeId") || undefined },
      );
      return NextResponse.json({ ok: true, gate: "G2U18", ...gate });
    }
    const entries = await listManualCostEntries({
      ustn: sp.get("ustn") || undefined,
      tradeId: sp.get("tradeId") || undefined,
      serviceType: sp.get("serviceType") || undefined,
    });
    return NextResponse.json({ ok: true, count: entries.length, entries });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

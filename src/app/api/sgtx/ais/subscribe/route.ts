// POST /api/sgtx/ais/subscribe — add MMSIs to the live AIS tracking set.
// Body: { mmsis: string[] } — array of 9-digit MMSI numbers.
//
// REC-3 (audit 2026-11-17): live consumer wiring for the previously-dead
// AISService library. The SHIP portal vessel-tracking feature (and any
// future maritime dashboard) calls this route to register the vessels it
// cares about; the mini-service then holds the wss://stream.aisstream.io
// subscription open and accumulates positions that
// GET /api/sgtx/ais/vessels serves back.
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const AIS_SERVICE = "http://localhost:3006";
const SECRET = process.env.SGTX_AIS_SHARED_SECRET || "dev-ais-secret";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const mmsis = (body as any)?.mmsis;
    if (!Array.isArray(mmsis) || mmsis.length === 0) {
      return NextResponse.json({ error: "mmsis (non-empty string array) required" }, { status: 400 });
    }
    const r = await fetch(`${AIS_SERVICE}/subscribe`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SGTX-AIS-Secret": SECRET,
      },
      body: JSON.stringify({ mmsis }),
      signal: AbortSignal.timeout(5000),
    });
    const data = await r.json();
    return NextResponse.json(data, { status: r.status });
  } catch (e: any) {
    return NextResponse.json(
      { error: "AIS mini-service unreachable", detail: e?.message },
      { status: 502 },
    );
  }
}

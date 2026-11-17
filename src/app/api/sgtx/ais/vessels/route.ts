// GET /api/sgtx/ais/vessels — proxy to the AIS Stream mini-service (:3006)
// for the latest tracked vessel positions.
//
// REC-3 (audit 2026-11-17): the AISService library existed but had NO
// consumer — dead code. This route (plus /api/sgtx/ais/subscribe) is the
// live consumer: the SHIP portal vessel-tracking views call this endpoint,
// which proxies to the always-on mini-services/ais-stream process holding
// the wss://stream.aisstream.io subscription.
//
// Auth: standard SGTX JWT session (proxy.ts middleware handles that);
// the mini-service itself is additionally protected by the
// X-SGTX-AIS-Secret shared secret which only this server process holds.
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const AIS_SERVICE = "http://localhost:3006";
const SECRET = process.env.SGTX_AIS_SHARED_SECRET || "dev-ais-secret";

export async function GET(req: NextRequest) {
  try {
    const r = await fetch(`${AIS_SERVICE}/vessels`, {
      headers: { "X-SGTX-AIS-Secret": SECRET },
      // no-store: positions are real-time; never cache at the edge
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const body = await r.json();
    return NextResponse.json(body, { status: r.status });
  } catch (e: any) {
    return NextResponse.json(
      { error: "AIS mini-service unreachable", detail: e?.message },
      { status: 502 },
    );
  }
}

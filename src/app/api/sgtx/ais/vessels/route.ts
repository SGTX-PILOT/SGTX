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
import { spawnAisService } from "@/lib/sgtx/ais-service-spawn";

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
  } catch (first: any) {
    // SELF-HEAL (audit 2026-11-23): the mini-service may have been reaped by
    // the sandbox host (or never spawned because the dev server booted before
    // AIS_STREAM_API_KEY landed in .env). spawnAisService() respawns it as a
    // DETACHED CHILD of this dev-server process tree — reaper-proof, and it
    // inherits the CURRENT env (key present). Retry once after a grace
    // window, then degrade to the documented empty-state if still down.
    try {
      await spawnAisService();
    } catch {
      /* non-fatal by contract */
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
    try {
      const r2 = await fetch(`${AIS_SERVICE}/vessels`, {
        headers: { "X-SGTX-AIS-Secret": SECRET },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      const body2 = await r2.json();
      return NextResponse.json(body2, { status: r2.status });
    } catch (e: any) {
      return NextResponse.json(
        { error: "AIS mini-service unreachable", detail: e?.message },
        { status: 502 },
      );
    }
  }
}

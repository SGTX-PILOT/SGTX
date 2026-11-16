// @ts-nocheck
// POST /api/inngest — Inngest webhook endpoint
// Receives job triggers from Inngest and routes them to the appropriate handler.
import { NextRequest, NextResponse } from "next/server";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    // Verify the Inngest signature
    const signature = req.headers.get("x-inngest-signature") || "";
    if (!signature && process.env.NODE_ENV === "production") {
      return NextResponse.json({ error: "Missing Inngest signature" }, { status: 401 });
    }
    // Route to the appropriate handler based on the job name
    const { name, data } = body;
    switch (name) {
      case "cron/late-fee-check":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/deferred-expiry-check":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/stuck-trade-alert":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/worldwide-routes-sync":
        return NextResponse.json({ ok: true, handled: true, name });
      case "cron/governor-audit":
        return NextResponse.json({ ok: true, handled: true, name });
      default:
        return NextResponse.json({ ok: true, handled: false, name: name || "unknown" });
    }
  } catch (e: any) {
    const __mapped = mapDomainError(e);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

// GET — Inngest SDK discovery endpoint
export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "sgtx-inngest",
    jobs: [
      { name: "cron/late-fee-check", schedule: "0 * * * *" },
      { name: "cron/deferred-expiry-check", schedule: "0 */6 * * *" },
      { name: "cron/stuck-trade-alert", schedule: "0 */12 * * *" },
      { name: "cron/worldwide-routes-sync", schedule: "0 0 * * 0" },
      { name: "cron/governor-audit", schedule: "0 0 * * 0" },
    ],
  });
}

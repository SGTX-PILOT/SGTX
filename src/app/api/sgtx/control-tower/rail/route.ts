// @ts-nocheck
// GET /api/sgtx/control-tower/rail — Rail Control Tower
// v17 §20.123 — international rail corridor tracking. Read-only aggregate
// over RailBooking, RailTrain, RailWagon, RailConsignment, RailTerminal.
// Public for observability (demo portal + admin shells have no session cookie).
//
// Session-6 (AUDIT-SHIPPING-MODES P2-#10): the control-tower family had
// air/road/ocean/roro/multimodal/global but NO rail — the LSP portal's rail
// tab had no tower aggregate. This closes the gap.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { getRailMetrics } from "@/lib/sgtx/control-towers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const [bookings, trains, wagons, consignments, terminals] = await Promise.all([
      db.railBooking.findMany({ take: 500, orderBy: { createdAt: "desc" } }),
      db.railTrain.findMany({ take: 500, orderBy: { createdAt: "desc" } }),
      db.railWagon.findMany({ take: 2000, orderBy: { createdAt: "desc" } }),
      db.railConsignment.findMany({ take: 1000, orderBy: { createdAt: "desc" } }),
      db.railTerminal.findMany({ take: 100, orderBy: { code: "asc" } }),
    ]);

    const m = getRailMetrics(bookings, trains, wagons, consignments, terminals);

    return NextResponse.json({
      active_trains: m.activeTrains,
      wagons_in_service: m.wagonsInService,
      consignments_in_transit: m.consignmentsInTransit,
      terminal_status: m.terminalStatus,
      last_updated: new Date().toISOString(),
    });
  } catch (e: any) {
    logger.error("[control-tower/rail GET] failed", { error: e?.message });
    return NextResponse.json(
      { ok: false, error: e?.message || "internal error" },
      { status: 500 },
    );
  }
}

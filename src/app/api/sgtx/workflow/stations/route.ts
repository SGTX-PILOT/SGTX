import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  STATION_REGISTRY,
  STATION_EVENT_CATALOGUE,
  computeStationGraph,
  deriveStationRecords,
  type PortalCode,
} from "@/lib/sgtx/stations";

export const dynamic = "force-dynamic";

// PORTAL ROLES → station portal codes (registry uses blueprint codes).
const PORTAL_ID_TO_CODE: Record<string, PortalCode> = {
  "trader-buyer": "BUY",
  "trader-seller": "SEL",
  lsp: "LSP",
  ship: "SHIP",
  lab: "LAB",
  qc: "QC",
  cbr: "CBR",
  bank: "BANK",
  pfi: "PFI",
  gov: "GOV",
  admin: "ADM",
  "marketplace-partner": "MP",
};

/**
 * GET /api/sgtx/workflow/stations?ustn=SGTX-...&portal=trader-buyer
 *
 * v21.3 §32 station graph for a trade: all 68 stations with per-station
 * statuses (NOT_STARTED/READY/ACTIVE/BLOCKED/DONE/SKIPPED/EXCEPTION), the
 * per-phase completed-over-applicable progress (never a single linear %),
 * the viewer's "Your turn" queue and the governed action label per station
 * (Complete for declarative stations; Submit evidence for physical and
 * authority stations — MOD-26).
 *
 * Records derive from the trade's hash-chained TradeEvents (only §32.11
 * catalogue events complete a station) and skip markers carried in event
 * metadata.
 */
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const ustn = req.nextUrl.searchParams.get("ustn");
    const portalId = req.nextUrl.searchParams.get("portal");
    if (!ustn) return NextResponse.json({ error: "ustn required" }, { status: 400 });

    const viewerCode: PortalCode = (portalId && PORTAL_ID_TO_CODE[portalId]) || "BUY";

    // Hash-chained events for this trade.
    const events = await db.tradeEvent.findMany({
      where: { ustn },
      select: { eventType: true, createdAt: true, actorGtid: true, eventMetadata: true },
      orderBy: { createdAt: "asc" },
    });

    // Skip markers: recorded as `${stationId}_SKIPPED` events with an
    // evidenced reason in metadata (§32.3).
    const skipMarkers = events
      .filter((e) => e.eventType.endsWith("_SKIPPED"))
      .map((e) => {
        let meta: any = {};
        try { meta = e.eventMetadata ? JSON.parse(e.eventMetadata as string) : {}; } catch { /* ignore */ }
        const stationId = e.eventType.replace(/_SKIPPED$/, "");
        return { stationId, reason: meta.reason, at: (e as any).createdAt?.toISOString?.() };
      });

    const stationEvents = events
      .filter((e) => !e.eventType.endsWith("_SKIPPED"))
      .map((e) => ({
        eventType: e.eventType,
        at: (e as any).createdAt?.toISOString?.(),
        metadata: (() => { try { return e.eventMetadata ? JSON.parse(e.eventMetadata as string) : undefined; } catch { return undefined; } })(),
      }));

    const records = deriveStationRecords(stationEvents, skipMarkers);

    // Legs: distinct shipment ids for leg-scoped stations (R20).
    let legs: Array<string | null> = [null];
    try {
      const shipments = await db.shipment.findMany({ where: { ustn }, select: { id: true } });
      if (shipments.length > 1) legs = [null, ...shipments.map((s) => s.id)];
      else if (shipments.length === 1) legs = [shipments[0].id];
    } catch { /* shipment lookup optional */ }

    const graph = computeStationGraph(records, viewerCode, legs);

    return NextResponse.json({
      ustn,
      viewerPortal: viewerCode,
      // §32.6: phase-grouped, per-phase progress — never a linear percentage.
      phaseProgress: graph.phaseProgress,
      yourTurn: graph.yourTurn.map((s) => ({
        stationId: s.station.id,
        key: s.key,
        title: s.station.title,
        phase: s.station.phase,
        completionAuthority: s.station.completionAuthority,
        actionLabel: s.actionLabel,
        outcomeEvent: s.station.outcomeEvent,
      })),
      blocked: graph.blocked.map((s) => ({
        stationId: s.station.id,
        key: s.key,
        title: s.station.title,
        status: s.status,
        reason: s.legId ? `Leg ${s.legId}: ${s.status}` : s.status,
        waitingOn: s.waitingOn,
      })),
      stations: graph.stations.map((s) => ({
        stationId: s.station.id,
        key: s.key,
        legId: s.legId,
        phase: s.station.phase,
        title: s.station.title,
        owner: s.station.owner,
        participants: s.station.participants || [],
        status: s.status,
        owns: s.owns,
        participates: s.participates,
        readOnly: s.readOnly,
        actionLabel: s.actionLabel,
        completionAuthority: s.station.completionAuthority,
        outcomeEvent: s.station.outcomeEvent,
        optional: s.station.optional || false,
        legScoped: s.station.legScoped || false,
        gates: s.station.gates || [],
        waitingOn: s.waitingOn,
      })),
      // Registry metadata for the UI (AT-D-G11: dashboards and registry agree
      // because both are generated from this registry).
      registry: {
        totalStations: STATION_REGISTRY.length,
        eventCatalogue: STATION_EVENT_CATALOGUE.length,
      },
    });
  } catch (e: any) {
    console.error("[workflow/stations]", e);
    return NextResponse.json({ error: e.message || "Failed to compute station graph" }, { status: 500 });
  }
}

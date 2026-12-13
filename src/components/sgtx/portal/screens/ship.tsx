"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { timeAgo, useVessels } from "@/hooks/use-sgtx";
import {
  DataTableLite,
  DetailRow,
  EmptyState,
  KpiCard,
  SectionCard,
  StatusBadge,
  SyntheticChip,
} from "@/components/sgtx/ui-kit";
import { Anchor, Radio, Ship } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

/* Leaflet needs `window` — the chart mounts lazily client-side only. */
const VesselMap = dynamic(() => import("@/components/sgtx/vessel-map"), {
  ssr: false,
  loading: () => (
    <Skeleton className="w-full rounded-xl" style={{ height: "calc(100vh - 300px)" }} />
  ),
});
import {
  CaseLinkButton,
  ListSkeleton,
  MilestoneAdvancer,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  formatDate,
  parseEvents,
  usePortalCases,
  usePortalSession,
  vesselHeading,
  vesselLabel,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   SHIP (carrier) portal screens — fleet, voyages, live AIS tracking.
   The carrier owns LOADED / DEPARTED / ARRIVED (and IN_TRANSIT with an AIS
   corroboration note). AIS never drives state on its own (I-15).
   ═══════════════════════════════════════════════════════════════════════════ */

const SHIP_MILESTONES = ["LOADED", "DEPARTED", "ARRIVED", "IN_TRANSIT"];

/* ── Fleet — live AIS roster + the synthetic tracked vessel ──────────────── */

export function ShipFleet() {
  const session = usePortalSession();
  const vessels = useVessels();
  const { cases, isLoading: casesLoading } = usePortalCases();

  if (!session) return <NoSessionState />;

  const live = (vessels.data?.live ?? []).slice(0, 200);
  const synthetic = vessels.data?.synthetic ?? [];
  const fionaTrack = synthetic.filter((v) => v.mmsi === "636019825");
  const lastPosition = fionaTrack[fionaTrack.length - 1] ?? null;

  /* The scripted track follows the case-2 voyage (MSF140W); fall back to any
   * MSC FIONA shipment before giving up. */
  const allShipments = cases.flatMap((c) =>
    c.shipments.map((s) => ({ shipment: s, kase: c })),
  );
  const fionaShipment =
    allShipments.find(({ shipment }) => shipment.voyage === "MSF140W") ??
    allShipments.find(
      ({ shipment }) =>
        shipment.mmsi === "636019825" || shipment.vesselName === "MSC FIONA",
    ) ??
    null;

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Fleet"
        description="Your carrier fleet as seen by SGTX — live AIS positions plus the synthetic demo track. Positions corroborate; the milestone trail is authoritative."
      />

      {vessels.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <ListSkeleton key={i} rows={1} height="h-28" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <KpiCard
            label="Live vessels"
            value={live.length}
            sub="AIS stream positions"
            icon={Radio}
            tone="info"
          />
          <KpiCard
            label="Synthetic tracked"
            value={synthetic.length}
            sub="Scripted demo track"
            icon={Ship}
            tone="default"
          />
          <KpiCard
            label="Feed status"
            value={vessels.data?.liveAvailable ? "Live" : "Offline"}
            sub={vessels.data?.liveAvailable ? "aisstream.io overlay active" : "Synthetic track only"}
            icon={Anchor}
            tone={vessels.data?.liveAvailable ? "success" : "warning"}
          />
        </div>
      )}

      <SectionCard
        title="Live AIS roster"
        description="Up to 200 live positions from the AIS overlay, refreshed every 15 s."
      >
        <DataTableLite
          columns={[
            {
              key: "name",
              header: "Vessel",
              render: (r) => <span className="text-sm font-medium">{vesselLabel(r)}</span>,
            },
            { key: "mmsi", header: "MMSI", render: (r) => <span className="font-mono text-xs">{r.mmsi}</span> },
            {
              key: "speed",
              header: "Speed",
              render: (r) => (
                <span className="font-mono text-xs tabular-nums">
                  {r.speedKn != null ? `${r.speedKn.toFixed(1)} kn` : "—"}
                </span>
              ),
            },
            {
              key: "heading",
              header: "Heading",
              render: (r) => <span className="font-mono text-xs tabular-nums">{vesselHeading(r)}</span>,
            },
            {
              key: "position",
              header: "Position",
              render: (r) => (
                <span className="font-mono text-xs tabular-nums">
                  {r.lat.toFixed(4)}, {r.lng.toFixed(4)}
                </span>
              ),
            },
            {
              key: "destination",
              header: "Destination",
              render: (r) => <span className="text-xs text-muted-foreground">{r.destination ?? "—"}</span>,
            },
            {
              key: "updated",
              header: "Updated",
              render: (r) => <span className="text-xs text-muted-foreground">{timeAgo(r.sourceTime)}</span>,
            },
          ]}
          rows={live}
          rowKey={(r) => String(r.mmsi)}
          emptyLabel="No live AIS positions right now — feed may be offline."
        />
      </SectionCard>

      <SectionCard
        title="Synthetic tracked — MSC FIONA"
        description="Scripted demo track for the active corridor voyage (I-15 corroboration only)."
        contentClassName="space-y-2"
      >
        {vessels.isLoading ? (
          <ListSkeleton rows={1} height="h-24" />
        ) : lastPosition ? (
          <>
            <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              <DetailRow
                label="Last position"
                value={
                  <span className="font-mono text-xs tabular-nums">
                    {lastPosition.lat.toFixed(4)}, {lastPosition.lng.toFixed(4)}
                  </span>
                }
              />
              <DetailRow
                label="Speed"
                value={
                  lastPosition.speedKn != null ? `${lastPosition.speedKn.toFixed(1)} kn` : "—"
                }
              />
              <DetailRow
                label="Voyage"
                value={fionaShipment?.shipment.voyage ?? "MSF140W"}
                mono
              />
              <DetailRow
                label="Observed"
                value={timeAgo(lastPosition.sourceTime)}
              />
            </div>
            {casesLoading ? (
              <ListSkeleton rows={1} height="h-12" />
            ) : fionaShipment ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border bg-muted/30 px-3.5 py-2.5">
                <StatusBadge status={fionaShipment.shipment.status} compact />
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {fionaShipment.shipment.statusDetail ?? fionaShipment.kase.caseRef}
                </span>
                <CaseLinkButton caseId={fionaShipment.kase.id} />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No active shipment found for this vessel in your cases.
              </p>
            )}
          </>
        ) : (
          <EmptyState
            title="No synthetic track"
            description="The scripted demo track for MSC FIONA is not available right now."
          />
        )}
      </SectionCard>
    </div>
  );
}

/* ── Voyages — shipments across cases with mini event timeline ───────────── */

export function ShipVoyages() {
  const session = usePortalSession();
  const { cases, isLoading } = usePortalCases();

  if (!session) return <NoSessionState />;

  const shipments = cases.flatMap((c) =>
    c.shipments.map((s) => ({ shipment: s, kase: c })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Voyages"
        description="Your ocean voyages across trade cases. Confirm carrier milestones — LOADED, DEPARTED, ARRIVED — and IN_TRANSIT with an AIS corroboration note (§5.2.3, I-15)."
      />

      <SectionCard
        title="Active voyages"
        description="Booking and B/L references, ports, schedule and the immutable event trail."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-44" />
        ) : shipments.length === 0 ? (
          <EmptyState
            title="No voyages in scope"
            description="Voyages appear here once a trade case you carry reaches the booking phase."
          />
        ) : (
          <ScrollList>
            {shipments.map(({ shipment, kase }) => {
              const events = parseEvents(shipment.events).slice(-4);
              return (
                <div
                  key={shipment.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-sm font-semibold">
                      {shipment.vesselName ?? "Vessel"}{" "}
                      {shipment.voyage ? (
                        <span className="font-mono text-xs text-muted-foreground">
                          {shipment.voyage}
                        </span>
                      ) : null}
                    </span>
                    <StatusBadge status={shipment.status} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={kase.id} />
                    </span>
                  </div>

                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow label="Booking" value={shipment.bookingRef ?? "—"} mono />
                    <DetailRow label="B/L ref" value={shipment.blRef ?? "—"} mono />
                    <DetailRow
                      label="Route"
                      value={`${shipment.portLoad ?? "—"} → ${shipment.portDischarge ?? "—"}`}
                    />
                    <DetailRow label="Case" value={kase.caseRef} mono />
                    <DetailRow label="ETD" value={formatDate(shipment.etd)} />
                    <DetailRow label="ETA" value={formatDate(shipment.eta)} />
                  </div>

                  {events.length ? (
                    <div className="mt-3 rounded-lg border border-border/70 bg-muted/30 px-3.5 py-3">
                      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                        Event trail — last {events.length}
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {events.map((ev, i) => (
                          <li
                            key={`${shipment.id}-ev-${i}`}
                            className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs"
                          >
                            <StatusBadge status={ev.status} compact />
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {timeAgo(ev.at)}
                            </span>
                            {ev.note ? (
                              <span className="min-w-0 flex-1 truncate text-muted-foreground" title={ev.note}>
                                {ev.note}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  <div className="mt-3 border-t border-border/60 pt-3">
                    <p className="mb-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Confirm milestone
                    </p>
                    <MilestoneAdvancer
                      caseId={kase.id}
                      shipmentId={shipment.id}
                      currentStatus={shipment.status}
                      allowed={SHIP_MILESTONES}
                      lockNote="Not carrier-confirmable — owner authority required (§5.2.3)"
                    />
                  </div>
                </div>
              );
            })}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Tracking — full-screen live AIS chart ───────────────────────────────── */

export function ShipTracking() {
  const session = usePortalSession();
  const vessels = useVessels();

  if (!session) return <NoSessionState />;

  const liveCount = vessels.data?.live.length ?? 0;
  const synthCount = vessels.data?.synthetic.length ?? 0;
  const liveAvailable = vessels.data?.liveAvailable ?? false;

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            Live AIS Traffic
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Positions refresh continuously from the live AIS stream and the synthetic
            demo track.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <SyntheticChip />
          {liveAvailable ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-info/35 bg-info/12 px-2.5 py-1 text-[11px] font-bold tracking-[0.14em] text-info uppercase">
              <span className="relative flex size-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-info opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-info" />
              </span>
              Live
            </span>
          ) : (
            <span className="rounded-full border border-border bg-muted/70 px-2.5 py-1 text-[11px] font-bold tracking-[0.14em] text-muted-foreground uppercase">
              Feed offline
            </span>
          )}
          <span className="rounded-full border border-info/25 bg-info/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-info tabular-nums">
            {vessels.isLoading ? "—" : liveCount} live
          </span>
          <span className="rounded-full border border-border bg-muted/60 px-2.5 py-1 font-mono text-[11px] font-semibold text-muted-foreground tabular-nums">
            {vessels.isLoading ? "—" : synthCount} synthetic
          </span>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          AIS data is provisional corroboration only — the carrier remains the
          authority (I-15). Positions may confirm a milestone at least 12 h after
          departure; they never drive state on their own.
        </p>
      </div>

      <VesselMap height="calc(100vh - 300px)" />
    </div>
  );
}

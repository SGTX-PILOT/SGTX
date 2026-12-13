"use client";

import * as React from "react";
import { humanize, timeAgo, useVessels } from "@/hooks/use-sgtx";
import {
  DataTableLite,
  DetailRow,
  EmptyState,
  MoneyText,
  SectionCard,
  StatMini,
  StatusBadge,
} from "@/components/sgtx/ui-kit";
import {
  CaseLinkButton,
  ListSkeleton,
  MilestoneAdvancer,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  formatDate,
  parsePayload,
  usePortalCases,
  usePortalGraphs,
  usePortalSession,
  vesselLabel,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   LSP portal screens — bookings, fleet visibility, freight invoices.
   The LSP confirms BOOKED and DELIVERED; carrier milestones stay with the
   carrier (§5.2.3 authority matrix). AIS is corroboration only (I-15).
   ═══════════════════════════════════════════════════════════════════════════ */

const LSP_MILESTONES = ["BOOKED", "DELIVERED"];

/* ── Bookings — shipments across the tenant's cases ──────────────────────── */

export function LspBookings() {
  const session = usePortalSession();
  const { cases, isLoading } = usePortalCases();

  if (!session) return <NoSessionState />;

  const shipments = cases.flatMap((c) =>
    c.shipments.map((s) => ({ shipment: s, kase: c })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Bookings"
        description="Ocean bookings you coordinate across trade cases. Advance the milestones you own — carrier milestones stay with the carrier (§5.2.3)."
      />

      <SectionCard
        title="Coordinated shipments"
        description="Booking reference, vessel, ports and the current milestone state."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={3} />
        ) : shipments.length === 0 ? (
          <EmptyState
            title="No bookings in scope"
            description="Shipments appear here once a trade case you serve reaches the booking phase."
          />
        ) : (
          <ScrollList>
            {shipments.map(({ shipment, kase }) => (
              <div
                key={shipment.id}
                className="rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="font-mono text-sm font-semibold">
                    {shipment.bookingRef ?? "—"}
                  </span>
                  <StatusBadge status={shipment.status} compact />
                  <span className="ml-auto">
                    <CaseLinkButton caseId={kase.id} />
                  </span>
                </div>

                <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  <DetailRow
                    label="Vessel / voyage"
                    value={
                      shipment.vesselName
                        ? `${shipment.vesselName}${shipment.voyage ? ` · ${shipment.voyage}` : ""}`
                        : "—"
                    }
                  />
                  <DetailRow label="Case" value={kase.caseRef} mono />
                  <DetailRow
                    label="Route"
                    value={`${shipment.portLoad ?? "—"} → ${shipment.portDischarge ?? "—"}`}
                  />
                  <DetailRow
                    label="Equipment"
                    value={shipment.containerType ?? `${shipment.containerCount} unit(s)`}
                  />
                  <DetailRow label="ETD" value={formatDate(shipment.etd)} />
                  <DetailRow label="ETA" value={formatDate(shipment.eta)} />
                </div>

                {shipment.statusDetail ? (
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    {shipment.statusDetail}
                  </p>
                ) : null}

                <div className="mt-3 border-t border-border/60 pt-3">
                  <p className="mb-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                    Advance milestone
                  </p>
                  <MilestoneAdvancer
                    caseId={kase.id}
                    shipmentId={shipment.id}
                    currentStatus={shipment.status}
                    allowed={LSP_MILESTONES}
                    lockNote="Carrier authority required (§5.2.3)"
                  />
                </div>
              </div>
            ))}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Fleet — live/synthetic vessel visibility ────────────────────────────── */

export function LspFleet() {
  const session = usePortalSession();
  const vessels = useVessels();

  if (!session) return <NoSessionState />;

  const live = vessels.data?.live ?? [];
  const synthetic = vessels.data?.synthetic ?? [];
  const merged = [...live, ...synthetic].slice(0, 60);

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Fleet visibility"
        description="Vessel positions across your coordinated corridor. Positions corroborate the milestone trail — they never drive state on their own."
      />

      <SectionCard
        title="Vessels"
        description="Live AIS overlay plus the synthetic demo track."
        contentClassName="space-y-4"
      >
        {vessels.isLoading ? (
          <ListSkeleton rows={3} height="h-16" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <StatMini label="Live vessels" value={live.length} />
              <StatMini label="Synthetic positions" value={synthetic.length} />
              <StatMini
                label="Live feed"
                value={vessels.data?.liveAvailable ? "Available" : "Offline"}
              />
            </div>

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
                  key: "source",
                  header: "Source",
                  render: (r) => (
                    <StatusBadge
                      status={r.source === "AIS_LIVE" ? "SOURCE_CONFIRMED" : "DRAFT"}
                      compact
                    />
                  ),
                },
                {
                  key: "updated",
                  header: "Updated",
                  render: (r) => <span className="text-xs text-muted-foreground">{timeAgo(r.sourceTime)}</span>,
                },
              ]}
              rows={merged}
              rowKey={(r) => `${r.source}-${r.mmsi}`}
              emptyLabel="No vessel positions right now."
            />

            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Live AIS corroboration only (I-15) — positions may confirm a milestone at
              least 12 h after departure; the carrier remains the authority.
            </p>
          </>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Invoices — freight SERVICE_INVOICE documents + linked obligation ────── */

export function LspInvoices() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  const invoices = graphs.flatMap((g) =>
    g.case.documents
      .filter((d) => d.type === "SERVICE_INVOICE")
      .map((d) => {
        const p = parsePayload(d);
        return { doc: d, graph: g, payload: p };
      })
      .filter(({ payload }) => payload.serviceType === "FREIGHT"),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Freight invoices"
        description="SERVICE_INVOICE documents your company issued for freight coordination, linked to the governed obligation that pays them."
      />

      <SectionCard
        title="Issued freight invoices"
        description="Invoice reference, amount and the financial status of the linked obligation."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : invoices.length === 0 ? (
          <EmptyState
            title="No freight invoices"
            description="Issue a SERVICE_INVOICE with serviceType FREIGHT from a case to see it here."
          />
        ) : (
          <ScrollList>
            {invoices.map(({ doc, graph, payload }) => {
              const invoiceNo =
                typeof payload.invoiceNo === "string" ? payload.invoiceNo : (doc.nativeRef ?? "—");
              const amount = typeof payload.amount === "number" ? payload.amount : null;
              const currency =
                typeof payload.currency === "string" ? payload.currency : graph.case.currency;
              const obligation = graph.case.obligations.find(
                (o) => o.type === "FREIGHT" && o.beneficiary.id === session.tenantId,
              );
              const financial = obligation?.financial ?? null;

              return (
                <div
                  key={doc.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold">{invoiceNo}</span>
                    <StatusBadge status={doc.status} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>
                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow
                      label="Amount"
                      value={<MoneyText amount={amount} currency={currency} />}
                    />
                    <DetailRow label="Issued" value={formatDate(doc.issueDate)} />
                    <DetailRow
                      label="Linked obligation"
                      value={obligation ? humanize(obligation.status) : "Not linked"}
                    />
                    <DetailRow
                      label="Financial status"
                      value={
                        financial ? (
                          <StatusBadge status={financial.status} compact />
                        ) : (
                          "—"
                        )
                      }
                    />
                  </div>
                  {obligation ? (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {obligation.description}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

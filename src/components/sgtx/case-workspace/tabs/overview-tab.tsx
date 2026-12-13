"use client";

import {
  Anchor,
  BadgeCheck,
  Boxes,
  Package,
} from "lucide-react";
import { humanize, timeAgo } from "@/hooks/use-sgtx";
import {
  DataTableLite,
  DetailRow,
  EmptyState,
  MoneyText,
  SectionCard,
  StatusBadge,
  Timeline,
} from "@/components/sgtx/ui-kit";
import { Skeleton } from "@/components/ui/skeleton";
import {
  parseJson,
  shortDate,
  tenantNameResolver,
  type CaseTabProps,
} from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   OverviewTab — the governed trade context at a glance: commercial summary,
   parties and acceptance status, governor gate decisions, shipment snapshot
   with its milestone trail, and the verbatim evidence chain.
   ═══════════════════════════════════════════════════════════════════════════ */

export function OverviewTab({ graph }: CaseTabProps) {
  const c = graph.case;
  const tenantName = tenantNameResolver(c);
  const shipment = c.shipments[0];
  const shipmentEvents = shipment
    ? parseJson<{ status: string; at: string; note?: string; by?: string }[]>(shipment.events, [])
    : [];

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* ── Trade summary ─────────────────────────────────────────────────── */}
      <div className="min-w-0 space-y-6">
        <SectionCard
          title="Trade summary"
          description="Agreed commercial terms, frozen at lock."
          contentClassName="space-y-0.5"
        >
          <DetailRow label="Commodity" value={c.commodity} />
          <DetailRow label="HS code" value={c.hsCode} mono />
          <DetailRow label="Incoterm" value={c.incoterm} />
          <DetailRow
            label="Quantity"
            value={`${c.quantityValue.toLocaleString()} ${c.quantityUnit} (±${c.tolerancePct}%)`}
          />
          <DetailRow label="Unit price" value={<MoneyText amount={c.unitPrice} currency={c.currency} />} />
          <DetailRow label="Total value" value={<MoneyText amount={c.totalValue} currency={c.currency} />} />
          <DetailRow label="Payment terms" value={c.paymentTerms} />
          <DetailRow label="Delivery window" value={c.deliveryWindow ?? "—"} />
          <DetailRow label="Criticality" value={<StatusBadge status={c.criticality} compact />} />
          <DetailRow label="Temperature" value={c.temperatureC != null ? `${c.temperatureC} °C` : "—"} />
          <DetailRow label="Jurisdiction pack" value={c.jurisdictionPack} mono />
          <DetailRow label="Policy version" value={c.policyVersion} mono />
        </SectionCard>

        <SectionCard title="Goods lines" description="Lot-level packaging detail agreed in the contract.">
          <DataTableLite
            columns={[
              {
                key: "sku",
                header: "SKU / lot",
                render: (r) => (
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{r.sku}</span>
                    <span className="block truncate font-mono text-[11px] text-muted-foreground">
                      {r.lotBatch ?? "—"}
                    </span>
                  </span>
                ),
              },
              {
                key: "qty",
                header: "Quantity",
                render: (r) => `${r.quantity.toLocaleString()} ${r.unit}`,
              },
              {
                key: "pack",
                header: "Packaging",
                render: (r) => (
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Boxes className="size-3.5" aria-hidden />
                    {r.cartons} cartons / {r.pallets} pallets
                  </span>
                ),
              },
              {
                key: "weights",
                header: "Net / gross",
                render: (r) => (
                  <span className="font-mono text-xs">
                    {r.netKg.toLocaleString()} / {r.grossKg.toLocaleString()} kg
                  </span>
                ),
              },
            ]}
            rows={c.goodsLines}
            rowKey={(r) => `${r.sku}-${r.lotBatch ?? ""}`}
            emptyLabel="No goods lines recorded"
          />
        </SectionCard>

        {shipment ? (
          <SectionCard
            title="Shipment"
            description={`${shipment.vesselName ?? "Vessel"} · ${humanize(shipment.mode)}`}
          >
            <div className="space-y-0.5">
              <DetailRow label="Vessel / voyage" value={`${shipment.vesselName ?? "—"} · ${shipment.voyage ?? "—"}`} mono />
              <DetailRow label="IMO / MMSI" value={`${shipment.imo ?? "—"} · ${shipment.mmsi ?? "—"}`} mono />
              <DetailRow label="Booking / BL" value={`${shipment.bookingRef ?? "—"} · ${shipment.blRef ?? "—"}`} mono />
              <DetailRow label="Containers" value={`${shipment.containerCount} × ${shipment.containerType ?? "—"}`} />
              <DetailRow label="Ports" value={`${shipment.portLoad ?? "—"} → ${shipment.portDischarge ?? "—"}`} />
              <DetailRow label="ETD / ETA" value={`${shortDate(shipment.etd)} → ${shortDate(shipment.eta)}`} />
              <DetailRow label="Status" value={<StatusBadge status={shipment.status} compact />} />
            </div>
            {shipment.statusDetail ? (
              <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{shipment.statusDetail}</p>
            ) : null}
            <p className="mt-2 text-[11px] text-muted-foreground">
              Full milestone control and the live chart live in the Logistics tab.
            </p>
          </SectionCard>
        ) : null}
      </div>

      {/* ── Parties / governor / evidence ─────────────────────────────────── */}
      <div className="min-w-0 space-y-6">
        <SectionCard title="Parties" description="Participation and acceptance status.">
          <DataTableLite
            columns={[
              { key: "role", header: "Role", render: (r) => humanize(r.participantRole) },
              { key: "tenant", header: "Tenant", render: (r) => <span className="font-medium">{r.tenant.name}</span> },
              {
                key: "gtid",
                header: "GTID",
                render: (r) => <span className="font-mono text-[11px] text-muted-foreground">{r.tenant.gtid}</span>,
              },
              { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} compact /> },
            ]}
            rows={c.parties}
            rowKey={(r) => r.id}
            emptyLabel="No parties recorded"
          />
        </SectionCard>

        <SectionCard
          title="Governor decisions"
          description="Gate decisions under the frozen rule snapshot."
          contentClassName="max-h-96 overflow-y-auto pr-1"
        >
          {c.governorDecisions.length === 0 ? (
            <EmptyState
              icon={BadgeCheck}
              title="No governor decisions yet"
              description="Gate decisions appear as the case progresses through its phases."
            />
          ) : (
            <Timeline
              events={c.governorDecisions.map((d) => ({
                at: d.createdAt,
                title: `${humanize(d.decision)} · ${d.gateId}`,
                description: d.reason,
                tone: d.decision === "ALLOW" ? "success" : d.decision === "CONDITIONAL" ? "warning" : "danger",
              }))}
            />
          )}
        </SectionCard>

        <SectionCard
          title="Evidence chain"
          description="Verbatim source records with provenance class — the basis of every state."
          contentClassName="max-h-96 overflow-y-auto pr-1"
        >
          {graph.evidence.length === 0 ? (
            <EmptyState
              icon={Anchor}
              title="No evidence yet"
              description="Source records arrive as documents, milestones and provider statuses are recorded."
            />
          ) : (
            <Timeline
              events={graph.evidence.map((e) => ({
                at: e.eventTime,
                title: humanize(e.evidenceType),
                description: `${e.sourceSystem} · ${e.provenanceClass}`,
                tone: "info",
              }))}
            />
          )}
        </SectionCard>

        <SectionCard title="Engagements" description="Agreed provider scopes — providers cannot narrow them.">
          <DataTableLite
            columns={[
              {
                key: "service",
                header: "Service",
                render: (r) => (
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{humanize(r.serviceType)}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">{r.scope}</span>
                  </span>
                ),
              },
              { key: "provider", header: "Provider", render: (r) => r.provider.name },
              { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} compact /> },
              {
                key: "quote",
                header: "Quote",
                render: (r) =>
                  r.quoteAmount != null ? (
                    <MoneyText amount={r.quoteAmount} currency={r.quoteCurrency} />
                  ) : (
                    "—"
                  ),
              },
            ]}
            rows={c.engagements}
            rowKey={(r) => r.id}
            emptyLabel="No engagements"
          />
        </SectionCard>

        <SectionCard title="Latest reconciliation" description="Deterministic rule-pack runs over source documents (§10).">
          {c.reconRuns.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No reconciliation runs yet"
              description="Run the rule pack from the Finance tab or after issuing a corrected document version."
            />
          ) : (
            <div className="space-y-3">
              {c.reconRuns.slice(0, 3).map((run) => (
                <div key={run.id} className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      Run {run.id.slice(0, 8)} · {timeAgo(run.startedAt)}
                    </span>
                    <span className="text-xs font-semibold">
                      {run.findings.filter((f) => f.status === "OPEN").length} open / {run.findings.length} findings
                    </span>
                  </div>
                  {run.findings.length ? (
                    <ul className="mt-2 space-y-1.5">
                      {run.findings.slice(0, 4).map((f) => (
                        <li key={f.id} className="flex items-start gap-2 text-xs">
                          <StatusBadge status={f.severity} compact />
                          <span className="min-w-0 flex-1 leading-relaxed text-muted-foreground">{f.message}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-xs text-success">Clean run — no findings.</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}

/** Skeleton shown while the parent graph query is loading. */
export function OverviewTabSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-6">
        <Skeleton className="h-80 rounded-2xl" />
        <Skeleton className="h-40 rounded-2xl" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-48 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    </div>
  );
}

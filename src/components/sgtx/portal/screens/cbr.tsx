"use client";

import * as React from "react";
import { humanize } from "@/hooks/use-sgtx";
import type { CaseDoc, CaseGraphData } from "@/hooks/use-sgtx";
import {
  DetailRow,
  EmptyState,
  SectionCard,
  StatusBadge,
} from "@/components/sgtx/ui-kit";
import {
  CaseLinkButton,
  ListSkeleton,
  MilestoneAdvancer,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  LatestDocOfType,
  formatDate,
  parseEvents,
  parsePayload,
  usePortalGraphs,
  usePortalSession,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   CBR (customs broker) portal screens — declarations and statutory refs.
   The broker confirms CUSTOMS_SUBMITTED and CUSTOMS_IMPORT; statutory
   references are kept verbatim — SGTX never rewrites a source reference.
   ═══════════════════════════════════════════════════════════════════════════ */

const CBR_MILESTONES = ["CUSTOMS_SUBMITTED", "CUSTOMS_IMPORT"];
const CUSTOMS_EVENT_STATUSES = new Set(["CUSTOMS_SUBMITTED", "CUSTOMS_IMPORT"]);

/* ── Declarations — EXPORT_DECL documents + customs milestones ───────────── */

export function CbrDeclarations() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  const declarations = graphs
    .map((graph) => ({ graph, doc: LatestDocOfType(graph, "EXPORT_DECL") }))
    .filter((r): r is { graph: CaseGraphData; doc: CaseDoc } => !!r.doc);

  const shipmentsWithCustoms = graphs.flatMap((g) =>
    g.case.shipments.map((s) => ({ shipment: s, graph: g })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Declarations"
        description="Export declarations you filed, kept verbatim with their SAD and ACID references, plus the customs milestones you own on each shipment."
      />

      <SectionCard
        title="Export declarations"
        description="Latest EXPORT_DECL per case, exactly as filed with the customs office."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : declarations.length === 0 ? (
          <EmptyState
            title="No declarations filed"
            description="File an EXPORT_DECL from a case to see it here with its SAD and ACID references."
          />
        ) : (
          <ScrollList>
            {declarations.map(({ graph, doc }) => {
              const p = parsePayload(doc);
              const sadRef = typeof p.sadRef === "string" ? p.sadRef : (doc.nativeRef ?? "—");
              const acid = typeof p.acid === "string" ? p.acid : null;
              const office = typeof p.customsOffice === "string" ? p.customsOffice : null;
              const status = typeof p.status === "string" ? p.status : null;

              return (
                <div key={doc.id} className="rounded-xl border border-border bg-card/60 p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold">{sadRef}</span>
                    {status ? <StatusBadge status={status} compact /> : null}
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>
                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow label="ACID" value={acid ?? "—"} mono />
                    <DetailRow label="Customs office" value={office ?? "—"} />
                    <DetailRow label="Filed" value={formatDate(doc.issueDate)} />
                    <DetailRow label="Case" value={graph.case.caseRef} mono />
                  </div>
                </div>
              );
            })}
          </ScrollList>
        )}
      </SectionCard>

      <SectionCard
        title="Customs milestones"
        description="Confirm CUSTOMS_SUBMITTED and CUSTOMS_IMPORT on the shipments you clear (§5.2.3)."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : shipmentsWithCustoms.length === 0 ? (
          <EmptyState
            title="No shipments in scope"
            description="Shipments appear here once a trade case you broker reaches the customs phase."
          />
        ) : (
          <ScrollList>
            {shipmentsWithCustoms.map(({ shipment, graph }) => {
              const customsEvents = parseEvents(shipment.events).filter((ev) =>
                CUSTOMS_EVENT_STATUSES.has(ev.status),
              );
              return (
                <div
                  key={shipment.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-sm font-semibold">
                      {shipment.vesselName ?? "Shipment"}
                      {shipment.voyage ? (
                        <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                          {shipment.voyage}
                        </span>
                      ) : null}
                    </span>
                    <StatusBadge status={shipment.status} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>

                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow
                      label="Route"
                      value={`${shipment.portLoad ?? "—"} → ${shipment.portDischarge ?? "—"}`}
                    />
                    <DetailRow label="Case" value={graph.case.caseRef} mono />
                  </div>

                  {customsEvents.length ? (
                    <ul className="mt-2.5 space-y-1.5">
                      {customsEvents.map((ev, i) => (
                        <li
                          key={`${shipment.id}-ce-${i}`}
                          className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 text-xs"
                        >
                          <StatusBadge status={ev.status} compact />
                          <span className="text-muted-foreground">{formatDate(ev.at)}</span>
                          {ev.note ? (
                            <span className="min-w-0 flex-1 truncate text-muted-foreground" title={ev.note}>
                              {ev.note}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2.5 text-xs text-muted-foreground">
                      No customs events recorded on this shipment yet.
                    </p>
                  )}

                  <div className="mt-3 border-t border-border/60 pt-3">
                    <p className="mb-2 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Confirm customs milestone
                    </p>
                    <MilestoneAdvancer
                      caseId={graph.case.id}
                      shipmentId={shipment.id}
                      currentStatus={shipment.status}
                      allowed={CBR_MILESTONES}
                      lockNote="Customs milestones only — other owners hold authority (§5.2.3)"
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

/* ── References — statutory documents (PHYTO / COO / EBL) ────────────────── */

const STATUTORY_TYPES = ["PHYTO", "COO", "EBL"] as const;

const KEY_FIELDS: Record<string, string[]> = {
  PHYTO: ["certNo", "lotBatch", "inspectionDate", "commodity"],
  COO: ["certNo", "originCountry", "commodity"],
  EBL: ["blNo", "vessel", "voyage", "portLoad", "portDischarge"],
};

const FIELD_LABELS: Record<string, string> = {
  certNo: "Certificate no.",
  lotBatch: "Lot / batch",
  inspectionDate: "Inspection date",
  commodity: "Commodity",
  originCountry: "Origin",
  blNo: "B/L no.",
  vessel: "Vessel",
  voyage: "Voyage",
  portLoad: "Port of load",
  portDischarge: "Port of discharge",
};

export function CbrReferences() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  const references = graphs.flatMap((g) =>
    g.case.documents
      .filter((d) => (STATUTORY_TYPES as readonly string[]).includes(d.type))
      .map((d) => ({ doc: d, graph: g })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Statutory references"
        description="Phytosanitary, origin and transport documents across your cases — references are recorded verbatim from the issuing source (§9.1)."
      />

      <SectionCard
        title="Statutory documents"
        description="PHYTO, COO and eBL references with their key payload fields."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={3} height="h-24" />
        ) : references.length === 0 ? (
          <EmptyState
            title="No statutory documents"
            description="Statutory references appear here once the issuing parties publish them on a case you broker."
          />
        ) : (
          <ScrollList>
            {references.map(({ doc, graph }) => {
              const p = parsePayload(doc);
              const fields = (KEY_FIELDS[doc.type] ?? []).filter((k) => p[k] !== undefined);

              return (
                <div key={doc.id} className="rounded-xl border border-border bg-card/60 p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="text-sm font-semibold">{humanize(doc.type)}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {doc.nativeRef ?? "—"}
                    </span>
                    <StatusBadge status={doc.status} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>
                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow label="Issuer" value={doc.issuer.name} />
                    <DetailRow label="Issued" value={formatDate(doc.issueDate)} />
                    {fields.map((k) => (
                      <DetailRow
                        key={k}
                        label={FIELD_LABELS[k] ?? k}
                        value={String(p[k])}
                        mono={k === "certNo" || k === "blNo" || k === "voyage"}
                      />
                    ))}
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

"use client";

import { Database } from "lucide-react";
import {
  humanize,
  useBootstrap,
  type CaseGraphData,
} from "@/hooks/use-sgtx";
import {
  DataTableLite,
  DetailRow,
  EmptyState,
  SectionCard,
  StatusBadge,
} from "@/components/sgtx/ui-kit";
import {
  CaseLinkButton,
  ListSkeleton,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  usePortalGraphs,
  usePortalSession,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   GOV (regulator) portal screens — read-only trade monitor, registries.
   The regulator observes evidence; it never writes to the trade context.
   ═══════════════════════════════════════════════════════════════════════════ */

/** Latest reconciliation run on a case (max startedAt). */
function latestRun(graph: CaseGraphData) {
  return graph.case.reconRuns.reduce<(typeof graph.case.reconRuns)[number] | null>(
    (best, r) => (!best || r.startedAt > best.startedAt ? r : best),
    null,
  );
}

const STATUTORY_TYPES = ["PHYTO", "COO", "EXPORT_DECL"] as const;

/* ── Trade monitor (read-only) ───────────────────────────────────────────── */

export function GovMonitor() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(6);

  if (!session) return <NoSessionState />;

  const statutory = graphs.flatMap((g) =>
    g.case.documents
      .filter((d) => (STATUTORY_TYPES as readonly string[]).includes(d.type))
      .map((doc) => ({ doc, graph: g })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Trade monitor"
        description="Read-only oversight of the governed trade contexts where this authority is a party. Evidence is observed, never rewritten."
      />

      <SectionCard
        title="Cases in scope"
        description="Case references, USTNs, exception load, shipment milestones and the latest reconciliation findings."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : graphs.length === 0 ? (
          <EmptyState
            title="No cases in regulatory scope"
            description="Cases appear here once this authority joins one as an observing party."
          />
        ) : (
          <ScrollList>
            {graphs.map((graph) => {
              const c = graph.case;
              const openExceptions = c.exceptions.filter((e) => e.status === "OPEN").length;
              const run = latestRun(graph);
              const findings = run?.findings.length ?? 0;
              const shipment = c.shipments[0];
              const caseStatutory = c.documents.filter((d) =>
                (STATUTORY_TYPES as readonly string[]).includes(d.type),
              ).length;
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold">{c.caseRef}</span>
                    {c.ustn ? (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {c.ustn}
                      </span>
                    ) : null}
                    <StatusBadge status={c.status} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={c.id} label="Open case" />
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-foreground">{c.commodity}</p>

                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow label="Exceptions (open / total)" value={`${openExceptions} / ${c.exceptions.length}`} />
                    <DetailRow
                      label="Shipment milestone"
                      value={<StatusBadge status={shipment?.status ?? "PENDING"} compact />}
                    />
                    <DetailRow
                      label="Latest recon findings"
                      value={`${findings}${run ? ` (${new Date(run.startedAt).toLocaleDateString()})` : ""}`}
                    />
                    <DetailRow label="Statutory docs" value={`${caseStatutory}`} />
                  </div>
                </div>
              );
            })}
          </ScrollList>
        )}
      </SectionCard>

      <SectionCard
        title="Statutory document compliance"
        description="PHYTO, COO and export declarations across the observed cases — native references kept verbatim from the issuing source (§9.1)."
      >
        <DataTableLite
          columns={[
            {
              key: "type",
              header: "Type",
              render: (r) => (
                <span className="text-sm font-medium">{humanize(r.doc.type)}</span>
              ),
            },
            {
              key: "caseRef",
              header: "Case",
              render: (r) => (
                <span className="font-mono text-xs">{r.graph.case.caseRef}</span>
              ),
            },
            {
              key: "nativeRef",
              header: "Native ref",
              render: (r) => (
                <span className="font-mono text-xs">{r.doc.nativeRef ?? "—"}</span>
              ),
            },
            {
              key: "issuer",
              header: "Issuer",
              render: (r) => <span className="text-xs">{r.doc.issuer.name}</span>,
            },
            {
              key: "status",
              header: "Status",
              render: (r) => <StatusBadge status={r.doc.status} compact />,
            },
          ]}
          rows={statutory}
          rowKey={(r) => r.doc.id}
          emptyLabel="No statutory documents in scope yet."
        />
      </SectionCard>
    </div>
  );
}

/* ── Registries ──────────────────────────────────────────────────────────── */

const JURISDICTION_PACK = {
  ref: "EG-DE-PERISHABLE-v1",
  rows: [
    { label: "HS code", value: "0811.10" },
    { label: "Commodity", value: "Frozen strawberries" },
    { label: "Check-frequency snapshot", value: "Perishable plant products 10%" },
    { label: "Regime", value: "Frozen fruit regime" },
    { label: "Effective", value: "2026-06-01" },
  ],
  source:
    "Synthetic regulatory snapshot — not legal advice (§19.2 domain authority matrix).",
};

interface StandardRow {
  standard: string;
  issuer: string;
  version: string;
  domain: string;
  status: string;
}

const STANDARDS: StandardRow[] = [
  { standard: "LEI", issuer: "GLEIF", version: "ISO 17442 (20-char)", domain: "Identity", status: "ACTIVE" },
  { standard: "BIC", issuer: "SWIFT", version: "ISO 9362:2022", domain: "Payments addressing", status: "ACTIVE" },
  { standard: "ISO 20022", issuer: "ISO", version: "2023 edition", domain: "Payments messaging", status: "ACTIVE" },
  { standard: "WCO HS", issuer: "WCO", version: "HS 2022 (6-digit)", domain: "Goods classification", status: "ACTIVE" },
  { standard: "DCSA", issuer: "DCSA", version: "v3.0", domain: "Shipping", status: "REFERENCE" },
  { standard: "eCMR", issuer: "UNECE", version: "v2.0", domain: "Transport documents", status: "REFERENCE" },
];

export function GovRegistry() {
  const session = usePortalSession();
  const boot = useBootstrap();

  if (!session) return <NoSessionState />;

  const capabilities = boot.data?.capabilities ?? [];

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Registries"
        description="Jurisdiction packs, standards register and the provider capability registry the routing decisions are checked against (§5.2)."
      />

      <SectionCard
        title="Jurisdiction pack"
        description="Frozen rule snapshot applied to the EG→DE perishable corridor."
      >
        <div className="rounded-lg border border-border bg-muted/30 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-sm font-semibold">
              {JURISDICTION_PACK.ref}
            </span>
            <StatusBadge status="ACTIVE" compact />
          </div>
          <div className="mt-3 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {JURISDICTION_PACK.rows.map((r) => (
              <DetailRow key={r.label} label={r.label} value={r.value} />
            ))}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            {JURISDICTION_PACK.source}
          </p>
        </div>
      </SectionCard>

      <SectionCard
        title="Standards register"
        description="External standards the platform references. Sources are recorded verbatim — never translated."
      >
        <DataTableLite
          columns={[
            {
              key: "standard",
              header: "Standard",
              render: (r) => <span className="text-sm font-medium">{r.standard}</span>,
            },
            { key: "issuer", header: "Issuer", render: (r) => <span className="text-xs">{r.issuer}</span> },
            {
              key: "version",
              header: "Version",
              render: (r) => <span className="font-mono text-xs">{r.version}</span>,
            },
            { key: "domain", header: "Domain", render: (r) => <span className="text-xs">{r.domain}</span> },
            {
              key: "status",
              header: "Status",
              render: (r) => <StatusBadge status={r.status} compact />,
            },
          ]}
          rows={STANDARDS}
          rowKey={(r) => r.standard}
          emptyLabel="No standards registered."
        />
      </SectionCard>

      <SectionCard
        title="Provider capability registry"
        description="Payment provider capabilities from the synthetic bootstrap registry — rechecked before every route decision (§5.2)."
        contentClassName="space-y-3"
      >
        {boot.isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : capabilities.length === 0 ? (
          <EmptyState
            icon={Database}
            title="No capabilities registered"
            description="No payment provider capability records exist in the synthetic registry."
          />
        ) : (
          <ScrollList>
            {capabilities.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-sm font-semibold">{c.legalEntity}</span>
                  <StatusBadge status={c.status} compact />
                </div>
                <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  <DetailRow label="Regulator" value={c.regulator} />
                  <DetailRow label="Licence" value={c.licenceRef} mono />
                  <DetailRow label="Jurisdiction" value={c.jurisdiction} />
                  <DetailRow label="Service scope" value={humanize(c.serviceScope)} />
                  <DetailRow label="Corridor" value={c.corridor} />
                  <DetailRow label="Currencies" value={c.currencies} mono />
                </div>
              </div>
            ))}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

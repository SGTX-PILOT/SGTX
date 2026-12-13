"use client";

import * as React from "react";
import { humanize } from "@/hooks/use-sgtx";
import type { CaseGraphData } from "@/hooks/use-sgtx";
import {
  DetailRow,
  EmptyState,
  MoneyText,
  SectionCard,
  StatusBadge,
} from "@/components/sgtx/ui-kit";
import {
  CaseLinkButton,
  ListSkeleton,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  SupersedeVersionDialog,
  LatestDocOfType,
  formatDate,
  parsePayload,
  tenantLabelMap,
  usePortalGraphs,
  usePortalSession,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   QC portal screens — inspection engagements and issued verdicts.
   A corrective action closes as a NEW QC_REPORT version (result PASS,
   correctiveAction COMPLETED) that supersedes v1 (§9.2).
   ═══════════════════════════════════════════════════════════════════════════ */

interface DefectRow {
  type: string;
  count: number;
  cartonRefs: string[];
}

function asDefects(value: unknown): DefectRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const r = row as Record<string, unknown>;
    return [
      {
        type: String(r.type ?? "—"),
        count: Number(r.count ?? 0),
        cartonRefs: Array.isArray(r.cartonRefs) ? r.cartonRefs.map(String) : [],
      },
    ];
  });
}

/* ── Inspections — QC engagements across the tenant's cases ──────────────── */

export function QcInspections() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  const engagements = graphs.flatMap((g) =>
    g.case.engagements
      .filter((e) => e.provider.id === session.tenantId && e.serviceType === "QC")
      .map((e) => ({ engagement: e, graph: g })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Inspections"
        description="QC engagements with the agreed AQL scope. The scope is locked at acceptance — verdicts must cover it (G1U5)."
      />

      <SectionCard
        title="QC engagements"
        description="Scope, quote and due date as accepted by the customer."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} />
        ) : engagements.length === 0 ? (
          <EmptyState
            title="No QC engagements"
            description="Engagements appear here once a buyer invites your inspection body into a trade case."
          />
        ) : (
          <ScrollList>
            {engagements.map(({ engagement, graph }) => (
              <div
                key={engagement.id}
                className="rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-sm font-semibold">Inspection engagement</span>
                  <StatusBadge status={engagement.status} compact />
                  <span className="ml-auto">
                    <CaseLinkButton caseId={graph.case.id} />
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                  {engagement.scope}
                </p>
                <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  <DetailRow
                    label="Quote"
                    value={
                      <MoneyText
                        amount={engagement.quoteAmount}
                        currency={engagement.quoteCurrency}
                      />
                    }
                  />
                  <DetailRow label="Due" value={formatDate(engagement.dueDate)} />
                  <DetailRow label="Customer" value={engagement.customer.name} />
                  <DetailRow label="Case" value={graph.case.caseRef} mono />
                </div>
              </div>
            ))}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Verdicts — latest QC_REPORT per case + corrective-action v2 ─────────── */

function buildCorrectivePayload(current: Record<string, unknown>): Record<string, unknown> {
  const ca =
    current.correctiveAction && typeof current.correctiveAction === "object"
      ? (current.correctiveAction as Record<string, unknown>)
      : {};
  return {
    ...current,
    result: "PASS",
    defects: [],
    correctiveAction: { ...ca, status: "COMPLETED" },
  };
}

export function QcVerdicts() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  const reports = graphs
    .map((graph) => ({ graph, doc: LatestDocOfType(graph, "QC_REPORT") }))
    .filter((r): r is { graph: CaseGraphData; doc: NonNullable<typeof r.doc> } => !!r.doc);

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Verdicts"
        description="The latest inspection report per case, with defects and the corrective-action plan. Closing a conditional verdict is issued as a new linked version (§9.2)."
      />

      <SectionCard
        title="Issued inspection reports"
        description="Result, defect list and corrective action as issued by your inspection body."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-48" />
        ) : reports.length === 0 ? (
          <EmptyState
            title="No inspection reports issued"
            description="Issue a QC_REPORT from an engagement to see it here with its verdict and defects."
          />
        ) : (
          <ScrollList>
            {reports.map(({ graph, doc }) => {
              const p = parsePayload(doc);
              const result = typeof p.result === "string" ? p.result : "—";
              const scope = typeof p.scope === "string" ? p.scope : null;
              const defects = asDefects(p.defects);
              const ca =
                p.correctiveAction && typeof p.correctiveAction === "object"
                  ? (p.correctiveAction as Record<string, unknown>)
                  : null;
              const names = tenantLabelMap(graph);
              const caPlan = ca && typeof ca.plan === "string" ? ca.plan : null;
              const caOwner = ca && typeof ca.owner === "string" ? ca.owner : null;
              const caDue = ca && typeof ca.dueDate === "string" ? ca.dueDate : null;
              const caStatus = ca && typeof ca.status === "string" ? ca.status : null;

              return (
                <div key={doc.id} className="rounded-xl border border-border bg-card/60 p-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold">{doc.nativeRef ?? doc.type}</span>
                    <span className="rounded-md border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] font-medium">
                      v{doc.version}
                    </span>
                    <StatusBadge status={doc.status} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                    <span className="inline-flex items-center gap-1.5">
                      Result
                      <StatusBadge status={result} compact />
                    </span>
                    {scope ? (
                      <span className="truncate text-muted-foreground">{scope}</span>
                    ) : null}
                    <span className="text-muted-foreground">
                      Case <span className="font-mono text-foreground">{graph.case.caseRef}</span>
                    </span>
                  </div>

                  {/* Defects */}
                  <div className="mt-3">
                    <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                      Defects
                    </p>
                    {defects.length === 0 ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        No defects recorded within the agreed AQL scope.
                      </p>
                    ) : (
                      <ul className="mt-1.5 space-y-1.5">
                        {defects.map((d) => (
                          <li
                            key={d.type}
                            className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs"
                          >
                            <span className="font-semibold">{humanize(d.type)}</span>
                            <span className="font-mono text-muted-foreground">× {d.count}</span>
                            {d.cartonRefs.length ? (
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {d.cartonRefs.join(", ")}
                              </span>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Corrective action */}
                  {ca ? (
                    <div className="mt-3 rounded-lg border border-border bg-muted/30 px-3.5 py-3">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                          Corrective action
                        </p>
                        {caStatus ? <StatusBadge status={caStatus} compact /> : null}
                      </div>
                      <div className="mt-1.5 space-y-1">
                        <DetailRow
                          label="Plan"
                          value={caPlan ?? "—"}
                        />
                        <DetailRow
                          label="Owner"
                          value={caOwner ? (names.get(caOwner) ?? caOwner) : "—"}
                        />
                        <DetailRow label="Due" value={formatDate(caDue)} />
                      </div>
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      v{doc.version + 1} prefilled: result PASS, defects cleared, corrective
                      action COMPLETED.
                    </p>
                    <SupersedeVersionDialog
                      caseId={graph.case.id}
                      currentDoc={doc}
                      buildPayload={buildCorrectivePayload}
                      triggerLabel="Issue corrective-action report v2"
                      dialogTitle={`Corrective-action report — ${doc.nativeRef ?? doc.type}`}
                      dialogDescription="Issue the corrective-action closure as a new QC_REPORT version that supersedes the current one, then run reconciliation to close the driven findings."
                      preview={
                        <div className="space-y-1 rounded-lg border border-border bg-muted/30 px-3.5 py-3">
                          <DetailRow label="Result" value={<StatusBadge status="PASS" compact />} />
                          <DetailRow label="Defects" value="None — cleared by corrective action" />
                          <DetailRow
                            label="Corrective action"
                            value={<StatusBadge status="COMPLETED" compact />}
                          />
                        </div>
                      }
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

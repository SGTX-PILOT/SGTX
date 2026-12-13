"use client";

import * as React from "react";
import { Check, X } from "lucide-react";
import { humanize } from "@/hooks/use-sgtx";
import type { CaseGraphData } from "@/hooks/use-sgtx";
import {
  DetailRow,
  EmptyState,
  MoneyText,
  SectionCard,
  StatusBadge,
  Timeline,
} from "@/components/sgtx/ui-kit";
import {
  CaseLinkButton,
  ListSkeleton,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  SupersedeVersionDialog,
  formatDate,
  parsePayload,
  usePortalGraphs,
  usePortalSession,
  LatestDocOfType,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   LAB portal screens — sample requests, chain of custody, issued results.
   The lab owns its results: corrections arrive as a NEW LAB_REPORT version
   that supersedes v1 (§9.1/§9.2) — never an edit of the issued document.
   ═══════════════════════════════════════════════════════════════════════════ */

interface PanelRow {
  analyte: string;
  result: number;
  unit: string;
  limit: number;
  pass: boolean;
}

function asPanel(value: unknown): PanelRow[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const r = row as Record<string, unknown>;
    return [
      {
        analyte: String(r.analyte ?? "—"),
        result: Number(r.result ?? 0),
        unit: String(r.unit ?? ""),
        limit: Number(r.limit ?? 0),
        pass: r.pass === true,
      },
    ];
  });
}

function verdictTone(verdict: string): string {
  if (verdict === "PASS") return "PASS";
  if (verdict.startsWith("FAIL")) return "FAIL";
  return verdict;
}

/* ── Panel table (analyte / result / limit / pass) ────────────────────────── */

function PanelTable({ panel }: { panel: PanelRow[] }) {
  if (!panel.length) {
    return <p className="text-xs text-muted-foreground">No panel rows in the payload.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/40 text-left text-[11px] tracking-wide text-muted-foreground uppercase">
            <th className="px-3 py-2 font-medium">Analyte</th>
            <th className="px-3 py-2 font-medium">Result</th>
            <th className="px-3 py-2 font-medium">Limit</th>
            <th className="px-3 py-2 font-medium">Pass</th>
          </tr>
        </thead>
        <tbody>
          {panel.map((row) => (
            <tr key={row.analyte} className="border-b border-border/60 last:border-0">
              <td className="px-3 py-2 font-medium">{row.analyte}</td>
              <td className="px-3 py-2 font-mono text-xs tabular-nums">
                {row.result} {row.unit}
              </td>
              <td className="px-3 py-2 font-mono text-xs tabular-nums text-muted-foreground">
                {row.limit} {row.unit}
              </td>
              <td className="px-3 py-2">
                {row.pass ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-success" title="Within limit">
                    <Check className="size-3.5" aria-hidden />
                    Pass
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-destructive" title="Exceeds limit">
                    <X className="size-3.5" aria-hidden />
                    Fail
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ── Sample requests — lab engagements across the tenant's cases ─────────── */

export function LabRequests() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  const engagements = graphs.flatMap((g) =>
    g.case.engagements
      .filter((e) => e.provider.id === session.tenantId)
      .map((e) => ({ engagement: e, graph: g })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Sample requests"
        description="Service engagements where your laboratory is the contracted provider. The panel is locked at request time — results must cover every agreed analyte (G1U4)."
      />

      <SectionCard
        title="Lab engagements"
        description="Scope, quote and due date as accepted by the customer."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={3} />
        ) : engagements.length === 0 ? (
          <EmptyState
            title="No lab engagements"
            description="Engagements appear here once a buyer invites your laboratory into a trade case and the scope is accepted."
          />
        ) : (
          <ScrollList>
            {engagements.map(({ engagement, graph }) => (
              <div
                key={engagement.id}
                className="rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-sm font-semibold">{humanize(engagement.serviceType)} engagement</span>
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

/* ── Samples — chain-of-custody timeline from evidence records ───────────── */

export function LabSamples() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  /* Chain-of-custody evidence grouped per case — one timeline per case. */
  const custodyGroups = graphs
    .map((g) => ({
      caseRef: g.case.caseRef,
      caseId: g.case.id,
      events: g.evidence
        .filter(
          (e) => e.evidenceType === "SAMPLE_RECEIPT" || e.evidenceType === "CUSTODY_EVENT",
        )
        .sort((a, b) => a.eventTime.localeCompare(b.eventTime)),
    }))
    .filter((grp) => grp.events.length > 0);

  const totalEvents = custodyGroups.reduce((n, grp) => n + grp.events.length, 0);

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Samples & chain of custody"
        description="Sealed-cooler transport and sample receipt events recorded by your lab, with custodian and temperature at every hand-off."
      />

      <SectionCard
        title="Custody trail"
        description="SAMPLE_RECEIPT and CUSTODY_EVENT evidence records, oldest first — one trail per case."
      >
        {isLoading ? (
          <ListSkeleton rows={4} height="h-16" />
        ) : totalEvents === 0 ? (
          <EmptyState
            title="No custody events yet"
            description="Receipt and custody evidence appears here once samples are logged against a case your lab serves."
          />
        ) : (
          <ScrollList className="space-y-5">
            {custodyGroups.map((grp) => (
              <div key={grp.caseId} className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-foreground">
                    {grp.caseRef}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {grp.events.length} custody event{grp.events.length > 1 ? "s" : ""}
                  </span>
                  <span className="ml-auto">
                    <CaseLinkButton caseId={grp.caseId} label="View" size="sm" variant="ghost" />
                  </span>
                </div>
                <Timeline
                  events={grp.events.map((evidence) => {
                    const p = parsePayload(evidence);
                    const sampleRef = typeof p.sampleRef === "string" ? p.sampleRef : null;
                    const custodian = typeof p.custodian === "string" ? p.custodian : null;
                    const receivedBy = typeof p.receivedBy === "string" ? p.receivedBy : null;
                    const tempC = typeof p.tempC === "number" ? `${p.tempC.toFixed(1)} °C` : null;
                    const sealed = typeof p.sealed === "boolean" ? p.sealed : null;
                    const eventText = typeof p.event === "string" ? p.event : null;
                    const lotBatch = typeof p.lotBatch === "string" ? p.lotBatch : null;

                    const bits = [
                      eventText,
                      custodian ? `custodian ${custodian}` : null,
                      receivedBy ? `received by ${receivedBy}` : null,
                      lotBatch ? `lot ${lotBatch}` : null,
                      tempC ? `recorded ${tempC}` : null,
                      sealed === null ? null : sealed ? "seal intact" : "seal broken",
                    ].filter(Boolean) as string[];

                    return {
                      at: evidence.eventTime,
                      title: `${humanize(evidence.evidenceType)}${sampleRef ? ` — ${sampleRef}` : ""}`,
                      description: bits.join(" · ") || "No payload details recorded.",
                      by: custodian ?? evidence.sourceSystem,
                      tone:
                        evidence.evidenceType === "SAMPLE_RECEIPT" ? ("info" as const) : ("neutral" as const),
                    };
                  })}
                />
              </div>
            ))}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Results — latest LAB_REPORT per case + retest v2 issuance ───────────── */

function buildRetestPayload(current: Record<string, unknown>): Record<string, unknown> {
  const panel = Array.isArray(current.panel)
    ? current.panel.map((row) => {
        if (row && typeof row === "object") {
          const r = row as Record<string, unknown>;
          if (r.analyte === "Thiabendazole") {
            return { ...r, result: 0.008, pass: true };
          }
        }
        return row;
      })
    : [];
  return {
    ...current,
    sampleRef:
      typeof current.sampleRef === "string" ? `${current.sampleRef}-R1` : current.sampleRef,
    verdict: "PASS",
    panel,
  };
}

export function LabResults() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(3);

  if (!session) return <NoSessionState />;

  const reports = graphs
    .map((graph) => ({ graph, doc: LatestDocOfType(graph, "LAB_REPORT") }))
    .filter((r): r is { graph: CaseGraphData; doc: NonNullable<typeof r.doc> } => !!r.doc);

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Results"
        description="The latest lab report per case. A retest is issued as a new linked version that supersedes v1 — the source document is never edited (§9.2)."
      />

      <SectionCard
        title="Issued lab reports"
        description="Verdict and full analyte panel as issued by your laboratory."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-48" />
        ) : reports.length === 0 ? (
          <EmptyState
            title="No lab reports issued"
            description="Issue a LAB_REPORT from an engagement to see it here with its panel and verdict."
          />
        ) : (
          <ScrollList>
            {reports.map(({ graph, doc }) => {
              const p = parsePayload(doc);
              const verdict = typeof p.verdict === "string" ? p.verdict : "—";
              const sampleRef = typeof p.sampleRef === "string" ? p.sampleRef : "—";
              const sampledAt = typeof p.sampledAt === "string" ? p.sampledAt : null;
              const panel = asPanel(p.panel);
              const retestPayload = buildRetestPayload(p);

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
                      Verdict
                      <StatusBadge status={verdictTone(verdict)} compact />
                      {verdict !== "PASS" && verdict !== "FAIL" ? (
                        <span className="font-mono text-[11px] text-muted-foreground">{verdict}</span>
                      ) : null}
                    </span>
                    <span className="text-muted-foreground">
                      Sample <span className="font-mono text-foreground">{sampleRef}</span>
                    </span>
                    <span className="text-muted-foreground">
                      Sampled {formatDate(sampledAt)}
                    </span>
                    <span className="text-muted-foreground">
                      Case <span className="font-mono text-foreground">{graph.case.caseRef}</span>
                    </span>
                  </div>

                  <div className="mt-3">
                    <PanelTable panel={panel} />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-border/60 pt-3">
                    <p className="text-[11px] leading-relaxed text-muted-foreground">
                      Retest v{doc.version + 1} prefilled: verdict PASS, Thiabendazole 0.008 mg/kg
                      (within the 0.01 MRL), sample {sampleRef}-R1.
                    </p>
                    <SupersedeVersionDialog
                      caseId={graph.case.id}
                      currentDoc={doc}
                      buildPayload={buildRetestPayload}
                      triggerLabel="Issue retest report v2"
                      dialogTitle={`Retest report — ${doc.nativeRef ?? doc.type}`}
                      dialogDescription="Issue the retest as a new LAB_REPORT version that supersedes the current one, then run reconciliation to close the driven findings."
                      preview={
                        <div className="space-y-2">
                          <p className="text-xs font-medium">Prefilled v{doc.version + 1} panel</p>
                          <PanelTable panel={asPanel(retestPayload.panel)} />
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

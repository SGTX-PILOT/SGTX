"use client";

import * as React from "react";
import { Download, Gavel, History } from "lucide-react";
import { toast } from "sonner";
import { humanize, timeAgo, useAuditExport } from "@/hooks/use-sgtx";
import {
  EmptyState,
  SectionCard,
  StatusBadge,
  Timeline,
} from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Skeleton } from "@/components/ui/skeleton";
import {
  parseJson,
  shortDateTime,
  tenantNameResolver,
  type CaseTabProps,
} from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   AuditTab — the full decision history for one case (MVP-11). Every event
   carries its actor and detail; the export reconstructs events, evidence,
   findings, governor decisions and exceptions into a single JSON artifact.
   ═══════════════════════════════════════════════════════════════════════════ */

interface AuditExportBody {
  generatedAt?: string;
  caseRef?: string;
  ustn?: string | null;
  events?: unknown[];
  evidence?: unknown[];
  findings?: unknown[];
  governorDecisions?: unknown[];
  exceptions?: unknown[];
}

export function AuditTab({ caseId, tenantId, graph }: CaseTabProps) {
  const c = graph.case;
  const tenantName = tenantNameResolver(c);
  const auditQ = useAuditExport(caseId, tenantId);
  const [exporting, setExporting] = React.useState(false);

  const exportAudit = async () => {
    setExporting(true);
    try {
      const res = await auditQ.refetch();
      /* The endpoint returns { export: {...} } inside the data envelope. */
      const raw = res.data as unknown as AuditExportBody | { export: AuditExportBody } | null;
      const body: AuditExportBody | null =
        raw && typeof raw === "object" && "export" in raw
          ? (raw as { export: AuditExportBody }).export
          : (raw as AuditExportBody | null);
      if (!body) {
        toast.error("No audit evidence available for export.");
        return;
      }
      const blob = new Blob([JSON.stringify(body, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `sgtx-audit-${c.caseRef}.json`;
      a.click();
      URL.revokeObjectURL(url);
      const count = Array.isArray(body.events) ? body.events.length : 0;
      toast.success(`Audit evidence exported (sgtx-audit-${c.caseRef}.json) — ${count} event(s), ${body.findings?.length ?? 0} finding(s).`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionCard
        title="Audit trail"
        description={`Latest ${c.auditEvents.length} audited events for this case — every state change carries its actor and detail.`}
        action={
          <Button variant="outline" className="h-11" onClick={exportAudit} disabled={exporting || auditQ.isFetching}>
            <Download className="size-4" aria-hidden />
            {exporting || auditQ.isFetching ? "Exporting…" : "Export audit evidence (MVP-11)"}
          </Button>
        }
        contentClassName="max-h-96 overflow-y-auto pr-1"
      >
        {c.auditEvents.length === 0 ? (
          <EmptyState
            icon={History}
            title="No audit events yet"
            description="Actions on this case are recorded here with actor, target and detail."
          />
        ) : (
          <ol className="relative space-y-4 border-l border-border/70 pl-5">
            {c.auditEvents.map((a) => {
              const detail = parseJson<Record<string, unknown> | null>(a.detail, null);
              const eventId = `audit-detail-${a.id}`;
              return (
                <li key={a.id} className="relative">
                  <span
                    className="status-dot absolute top-1 -left-[26px] border border-background"
                    data-tone="info"
                    aria-hidden
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className="text-sm font-medium">
                      {humanize(a.action)}
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        {humanize(a.targetType)}
                      </span>
                    </p>
                    <span className="font-mono text-[11px] text-muted-foreground" title={a.createdAt}>
                      {timeAgo(a.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    by {tenantName(a.actorTenantId)} · {shortDateTime(a.createdAt)}
                  </p>
                  {detail ? (
                    <Collapsible className="mt-1.5">
                      <CollapsibleTrigger
                        className="cursor-pointer text-[11px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                        aria-controls={eventId}
                      >
                        Detail JSON
                      </CollapsibleTrigger>
                      <CollapsibleContent id={eventId}>
                        <pre className="mt-2 max-h-56 overflow-auto rounded-lg border border-border/70 bg-muted/30 p-3 font-mono text-[11px] leading-relaxed">
                          {JSON.stringify(detail, null, 2)}
                        </pre>
                      </CollapsibleContent>
                    </Collapsible>
                  ) : null}
                </li>
              );
            })}
          </ol>
        )}
      </SectionCard>

      <SectionCard
        title="Governor decisions"
        description="Gate decisions under the frozen rule snapshot — the HOW and WHY of every authorization."
      >
        {c.governorDecisions.length === 0 ? (
          <EmptyState icon={Gavel} title="No governor decisions yet" />
        ) : (
          <div className="max-h-96 overflow-y-auto pr-1">
            <Timeline
              events={c.governorDecisions.map((d) => ({
                at: d.createdAt,
                title: `${humanize(d.decision)} · ${d.gateId}`,
                description: d.reason,
                tone: d.decision === "ALLOW" ? "success" : d.decision === "CONDITIONAL" ? "warning" : "danger",
              }))}
            />
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Exception ledger"
        description="Every exception with its current state — resolution trails are exported verbatim."
      >
        {c.exceptions.length === 0 ? (
          <EmptyState title="No exceptions on this case" />
        ) : (
          <ol className="space-y-2">
            {c.exceptions.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5 text-xs"
              >
                <StatusBadge status={e.severity} compact />
                <span className="min-w-0 flex-1 truncate font-medium">{e.title}</span>
                <span className="text-muted-foreground">{tenantName(e.ownerTenantId)}</span>
                <StatusBadge status={e.status} compact />
              </li>
            ))}
          </ol>
        )}
      </SectionCard>

      {auditQ.isLoading ? <Skeleton className="h-16 rounded-xl" /> : null}
    </div>
  );
}

"use client";

import * as React from "react";
import { ArrowRight, FilePlus2, FileText, ShieldAlert } from "lucide-react";
import { humanize, type CaseDoc } from "@/hooks/use-sgtx";
import {
  DataTableLite,
  EmptyState,
  SectionCard,
  StatusBadge,
  VersionBadge,
} from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { IssueDocumentDialog } from "../components/issue-document-dialog";
import { ISSUE_MATRIX, shortDate, type CaseTabProps } from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   DocumentsTab — every document type with its full version chain (§9.2:
   versions never overwrite — v1 SUPERSEDED flows into v2 ISSUED). The
   per-type "Issue new version" button is issuer-matrix aware (§9.1).
   ═══════════════════════════════════════════════════════════════════════════ */

function VersionChain({ docs }: { docs: CaseDoc[] }) {
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label="Version chain">
      {docs.map((d, i) => (
        <React.Fragment key={d.id}>
          {i > 0 ? <ArrowRight className="size-3.5 text-muted-foreground" aria-hidden /> : null}
          <span
            className={
              "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium " +
              (d.status === "SUPERSEDED"
                ? "border-border bg-muted/50 text-muted-foreground line-through"
                : d.status === "ISSUED"
                  ? "border-info/40 bg-info/10 text-info"
                  : "border-success/40 bg-success/10 text-success")
            }
            title={`${d.nativeRef ?? d.title} · ${humanize(d.status)}`}
          >
            v{d.version}
            <span className="font-mono text-[10px] opacity-80">{d.nativeRef ?? ""}</span>
          </span>
        </React.Fragment>
      ))}
    </div>
  );
}

export function DocumentsTab({ caseId, tenantId, graph }: CaseTabProps) {
  const c = graph.case;
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [dialogType, setDialogType] = React.useState<string | undefined>(undefined);

  const allowedFor = (type: string) => (ISSUE_MATRIX[type] ?? []).includes(graph.viewerRole);

  const docGroups = React.useMemo(() => {
    const groups = new Map<string, CaseDoc[]>();
    for (const d of c.documents) {
      const arr = groups.get(d.type) ?? [];
      arr.push(d);
      groups.set(d.type, arr);
    }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [c.documents]);

  const issueButton = (type: string, size: "sm" | "default" = "sm") => {
    const permitted = allowedFor(type);
    const btn = (
      <Button
        variant="outline"
        size={size}
        className="h-11"
        disabled={!permitted}
        onClick={() => {
          setDialogType(type);
          setDialogOpen(true);
        }}
      >
        <FilePlus2 className="size-4" aria-hidden />
        Issue new version
      </Button>
    );
    if (permitted) return btn;
    return (
      <TooltipProvider delayDuration={120}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">{btn}</span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-64">
            Only the source owner ({(ISSUE_MATRIX[type] ?? []).map(humanize).join(", ")}) may issue this
            document type (§9.1). Corrections arrive as a new version from the source.
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  };

  return (
    <SectionCard
      title="Documents"
      description="Versioned at source — issued documents are never overwritten (§9.2)."
      action={
        Object.values(ISSUE_MATRIX).some((p) => p.includes(graph.viewerRole)) ? (
          <Button
            className="h-11"
            onClick={() => {
              setDialogType(undefined);
              setDialogOpen(true);
            }}
          >
            <FilePlus2 className="size-4" aria-hidden />
            Issue document
          </Button>
        ) : (
          <TooltipProvider delayDuration={120}>
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button className="h-11" disabled>
                    <ShieldAlert className="size-4" aria-hidden />
                    Issue document
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="left" className="max-w-64">
                Your portal ({humanize(graph.viewerRole)}) is not a source owner for any document type
                on this case (§9.1). Issuing is restricted to the matrix owners.
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )
      }
      contentClassName="space-y-6"
    >
      {docGroups.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No documents yet"
          description="Commercial, statutory and evidence documents appear here as their source owners issue them."
        />
      ) : (
        docGroups.map(([type, docs]) => (
          <div key={type} className="rounded-xl border border-border/70 bg-card/40 p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-semibold">{humanize(type)}</h3>
                <span className="rounded-full bg-muted/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {docs.length} version{docs.length > 1 ? "s" : ""}
                </span>
                <VersionChain docs={docs} />
              </div>
              {issueButton(type)}
            </div>
            <DataTableLite
              columns={[
                {
                  key: "version",
                  header: "Version",
                  render: (r) => <VersionBadge version={r.version} superseded={r.status === "SUPERSEDED"} />,
                },
                {
                  key: "nativeRef",
                  header: "Native ref",
                  render: (r) => <span className="font-mono text-xs">{r.nativeRef ?? "—"}</span>,
                },
                { key: "issuer", header: "Issuer", render: (r) => r.issuer.name },
                { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} compact /> },
                {
                  key: "issueDate",
                  header: "Issued",
                  render: (r) => <span className="text-xs text-muted-foreground">{shortDate(r.issueDate)}</span>,
                },
              ]}
              rows={docs}
              rowKey={(r) => r.id}
              emptyLabel="No documents"
            />
          </div>
        ))
      )}

      <IssueDocumentDialog
        caseId={caseId}
        tenantId={tenantId}
        graph={graph}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        defaultType={dialogType}
      />
    </SectionCard>
  );
}

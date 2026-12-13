"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  BookOpen,
  ClipboardList,
} from "lucide-react";
import { useAppStore, type SessionUser } from "@/store/app-store";
import { timeAgo, useCaseGraph, type CaseGraphData } from "@/hooks/use-sgtx";
import {
  CopyText,
  EmptyState,
  MoneyText,
  PhaseIndicator,
  StatMini,
  StatusBadge,
  SyntheticChip,
} from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { OverviewTab } from "./tabs/overview-tab";
import { DocumentsTab } from "./tabs/documents-tab";
import { QualityTab } from "./tabs/quality-tab";
import { LogisticsTab } from "./tabs/logistics-tab";
import { FinanceTab } from "./tabs/finance-tab";
import { ExceptionsTab } from "./tabs/exceptions-tab";
import { AuditTab } from "./tabs/audit-tab";
import { DEMO_GUIDE_STEPS, type CaseTabProps } from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   CaseWorkspace — the governed transaction context for one USTN.
   Shell: header (identity, status, phase, KPIs), the golden-path demo guide
   (§23.2), a live findings chip from the latest reconciliation run, and the
   tabbed workspace (overview / documents / quality / logistics / finance /
   exceptions / audit).
   ═══════════════════════════════════════════════════════════════════════════ */

export function CaseWorkspace({
  caseId,
  tenantId,
  session,
}: {
  caseId: string;
  tenantId: string;
  session: SessionUser;
}) {
  const selectCase = useAppStore((s) => s.selectCase);
  const q = useCaseGraph(caseId, tenantId);
  const [guideOpen, setGuideOpen] = React.useState(false);

  if (q.isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-8 w-64 rounded-lg" />
        <Skeleton className="h-40 rounded-2xl" />
        <div className="grid gap-4 sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-12 rounded-xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    );
  }

  if (q.isError || !q.data) {
    return (
      <EmptyState
        title="Trade case unavailable"
        description={q.error?.message ?? "Could not load the case graph for your role."}
        action={
          <Button variant="outline" className="h-11" onClick={() => selectCase(null)}>
            <ArrowLeft className="size-4" aria-hidden /> Back to dashboard
          </Button>
        }
      />
    );
  }

  const g: CaseGraphData = q.data;
  const c = g.case;

  const buyerParty = c.parties.find((p) => p.participantRole === "BUYER");
  const sellerParty = c.parties.find((p) => p.participantRole === "SELLER");
  const openExceptions = c.exceptions.filter(
    (e) => !["CLOSED", "ACCEPTED_BY_AUTHORITY"].includes(e.status),
  ).length;
  const obligationsDue = c.obligations.filter((o) => o.status === "DUE").length;

  /* Latest reconciliation run (API orders desc by startedAt). */
  const latestRun = c.reconRuns[0] ?? null;
  const openFindings = latestRun ? latestRun.findings.filter((f) => f.status === "OPEN").length : 0;

  const tabProps: CaseTabProps = { caseId, tenantId, session, graph: g };

  return (
    <div className="space-y-5">
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            className="size-11"
            onClick={() => selectCase(null)}
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="font-mono text-xl font-bold tracking-tight">{c.caseRef}</h1>
              {c.ustn ? (
                <CopyText
                  text={c.ustn}
                  className="font-mono text-xs text-muted-foreground hover:text-primary"
                  title="Copy USTN"
                >
                  {c.ustn}
                </CopyText>
              ) : (
                <span className="font-mono text-xs text-muted-foreground">no USTN yet</span>
              )}
              <StatusBadge status={c.status} />
            </div>
            <p className="mt-1 truncate text-sm text-muted-foreground">{c.commodity}</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2.5">
            {latestRun ? (
              <span
                className={
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold " +
                  (openFindings > 0
                    ? "border-warning/35 bg-warning/12 text-warning"
                    : "border-success/30 bg-success/12 text-success")
                }
                title={`Latest reconciliation run — ${openFindings} open finding(s) (§10)`}
              >
                <ClipboardList className="size-3" aria-hidden />
                Findings: {openFindings} open
              </span>
            ) : null}
            <Button variant="outline" className="h-11" onClick={() => setGuideOpen(true)}>
              <BookOpen className="size-4" aria-hidden />
              Demo guide
            </Button>
            <SyntheticChip />
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-4 shadow-soft">
          <PhaseIndicator phase={c.phase} />
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatMini label="Total value" value={<MoneyText amount={c.totalValue} currency={c.currency} />} />
            <StatMini label="Documents" value={c.documents.length} />
            <StatMini
              label="Open exceptions"
              value={openExceptions}
              className={openExceptions > 0 ? "text-warning" : undefined}
            />
            <StatMini label="Obligations due" value={obligationsDue} />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border/70 pt-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-2">
              <span className="text-foreground">{buyerParty?.tenant.name ?? "—"}</span>
              <span className="text-primary" aria-hidden>→</span>
              <span className="text-foreground">{sellerParty?.tenant.name ?? "—"}</span>
            </span>
            <span>
              {c.originCountry} → {c.destinationCountry} · {c.incoterm}
            </span>
            {c.portLoad ? (
              <span>
                {c.portLoad} → {c.portDischarge ?? "—"}
              </span>
            ) : null}
            <span className="ml-auto">Updated {timeAgo(c.updatedAt)}</span>
          </div>
        </div>
      </motion.div>

      {/* ── Tabs ───────────────────────────────────────────────────────────── */}
      <Tabs defaultValue="overview" className="gap-5">
        <TabsList className="h-[52px] w-full max-w-full overflow-x-auto no-scrollbar rounded-xl p-1">
          <TabsTrigger value="overview" className="min-h-11 flex-1">Overview</TabsTrigger>
          <TabsTrigger value="documents" className="min-h-11 flex-1">Documents</TabsTrigger>
          <TabsTrigger value="quality" className="min-h-11 flex-1">Quality</TabsTrigger>
          <TabsTrigger value="logistics" className="min-h-11 flex-1">Logistics</TabsTrigger>
          <TabsTrigger value="finance" className="min-h-11 flex-1">Finance</TabsTrigger>
          <TabsTrigger value="exceptions" className="min-h-11 flex-1">
            Exceptions
            {openExceptions > 0 ? (
              <span className="ml-1.5 rounded-full bg-warning/15 px-1.5 text-[10px] font-bold text-warning">
                {openExceptions}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="audit" className="min-h-11 flex-1">Audit</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="mt-0">
          <OverviewTab {...tabProps} />
        </TabsContent>
        <TabsContent value="documents" className="mt-0">
          <DocumentsTab {...tabProps} />
        </TabsContent>
        <TabsContent value="quality" className="mt-0">
          <QualityTab {...tabProps} />
        </TabsContent>
        <TabsContent value="logistics" className="mt-0">
          <LogisticsTab {...tabProps} />
        </TabsContent>
        <TabsContent value="finance" className="mt-0">
          <FinanceTab {...tabProps} />
        </TabsContent>
        <TabsContent value="exceptions" className="mt-0">
          <ExceptionsTab {...tabProps} />
        </TabsContent>
        <TabsContent value="audit" className="mt-0">
          <AuditTab {...tabProps} />
        </TabsContent>
      </Tabs>

      {/* ── Golden-path demo guide (§23.2) ────────────────────────────────── */}
      <Dialog open={guideOpen} onOpenChange={setGuideOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="size-4 text-primary" aria-hidden />
              Golden-path demo guide
            </DialogTitle>
            <DialogDescription>
              The canonical demonstration script (§23.2) — walk these ten steps across the portal
              roles to see the governed loop close end-to-end. All data is synthetic (MVP-01).
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-2.5">
            {DEMO_GUIDE_STEPS.map((step) => (
              <li
                key={step.n}
                className="flex gap-3 rounded-xl border border-border/70 bg-muted/30 p-3.5"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full border border-primary/40 bg-primary/10 font-mono text-xs font-bold text-primary">
                  {step.n}
                </span>
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {step.title}
                    <span className="rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wide text-muted-foreground">
                      {step.role}
                    </span>
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </div>
  );
}

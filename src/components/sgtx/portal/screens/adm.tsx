"use client";

import * as React from "react";
import { useQueries } from "@tanstack/react-query";
import { Check, ChevronDown, Download, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  api,
  humanize,
  timeAgo,
  useAuditExport,
  useBootstrap,
} from "@/hooks/use-sgtx";
import {
  DataTableLite,
  EmptyState,
  SectionCard,
  StatMini,
  StatusBadge,
} from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  CaseLinkButton,
  ListSkeleton,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  formatDate,
  type PortalCase,
  usePortalSession,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   ADM (platform operator) portal screens — audit trail, connector registry,
   readiness. Scoped permissions only: the operator observes and governs,
   never originates trade content.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Audit export shapes (GET /api/sgtx/audit) ───────────────────────────── */

interface AuditExportEvent {
  id: string;
  action: string;
  actorTenantId: string | null;
  actorTenantName?: string | null;
  actorTenantPortalType?: string | null;
  targetType: string;
  targetId?: string | null;
  detail: Record<string, unknown> | string | null;
  traceId?: string | null;
  createdAt: string;
}

interface AuditExportFinding {
  id: string;
  ruleId?: string | null;
  findingCode: string;
  severity: string;
  fieldPath?: string | null;
  expectedValue?: string | null;
  actualValue?: string | null;
  message: string;
}

interface AuditExportException {
  id: string;
  category: string;
  severity: string;
  title: string;
  status: string;
  detail?: string | null;
  createdAt?: string | null;
}

interface AuditExport {
  generatedAt: string;
  caseRef: string;
  ustn: string | null;
  events: AuditExportEvent[];
  evidence: { id: string; evidenceType: string; eventTime: string }[];
  findings: AuditExportFinding[];
  governorDecisions: {
    id: string;
    gateId: string;
    decision: string;
    reason: string;
    createdAt?: string | null;
  }[];
  exceptions: AuditExportException[];
}

/* ── Platform-wide case list (ADM is not a party on any case) ────────────── */

/**
 * The operator tenant is not a party on trade cases, so /cases?tenantId=ADM is
 * empty. Derive the platform case list by querying every bootstrap tenant and
 * deduping by case id — reuses the shared ["cases", tenantId] cache.
 */
function useAllPlatformCases() {
  const boot = useBootstrap();
  const tenantIds = React.useMemo(
    () => (boot.data?.tenants ?? []).map((t) => t.id),
    [boot.data],
  );
  const queries = useQueries({
    queries: tenantIds.map((tenantId) => ({
      queryKey: ["cases", tenantId],
      queryFn: () => api<unknown[]>(`/api/sgtx/cases?tenantId=${tenantId}`),
      enabled: boot.isSuccess,
      staleTime: 30_000,
    })),
  });
  const cases = React.useMemo(() => {
    const byId = new Map<string, PortalCase>();
    for (const q of queries) {
      for (const c of (q.data ?? []) as PortalCase[]) byId.set(c.id, c);
    }
    return [...byId.values()];
  }, [queries]);
  const isLoading =
    boot.isLoading || (tenantIds.length > 0 && queries.some((q) => q.isLoading));
  return { cases, isLoading };
}

/* ── Tone badge (lifecycle states, severities, maturity levels) ──────────── */

type BadgeTone = "success" | "info" | "warning" | "danger" | "neutral";

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: "border-success/30 bg-success/12 text-success",
  info: "border-info/35 bg-info/12 text-info",
  warning: "border-warning/35 bg-warning/12 text-warning",
  danger: "border-destructive/35 bg-destructive/12 text-destructive",
  neutral: "border-border bg-muted/70 text-muted-foreground",
};

function ToneBadge({ label, tone }: { label: string; tone: BadgeTone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
        TONE_CLASSES[tone],
      )}
      title={label}
    >
      {label}
    </span>
  );
}

/* ── Audit trail ─────────────────────────────────────────────────────────── */

export function AdmAudit() {
  const session = usePortalSession();
  const { cases, isLoading } = useAllPlatformCases();
  const [caseId, setCaseId] = React.useState("");
  const selected = cases.find((c) => c.id === caseId) ?? cases[0] ?? null;
  const audit = useAuditExport(selected?.id ?? null, session?.tenantId);

  if (!session) return <NoSessionState />;

  const exportData = (audit.data as unknown as { export: AuditExport } | undefined)
    ?.export;

  const download = () => {
    if (!exportData) return;
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sgtx-audit-${exportData.caseRef}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`Audit export downloaded — sgtx-audit-${exportData.caseRef}.json`);
  };

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Audit trail"
        description="Full evidence-chain export for any case on the platform: events, findings, governor decisions and the exceptions ledger."
      />

      <SectionCard
        title="Case selector"
        description="Pick a trade case to generate its audit export."
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="audit-case">Trade case</Label>
            {isLoading ? (
              <ListSkeleton rows={1} height="h-11" />
            ) : cases.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No trade cases exist on the platform yet.
              </p>
            ) : (
              <Select
                value={selected?.id ?? ""}
                onValueChange={setCaseId}
              >
                <SelectTrigger id="audit-case" className="h-11 w-full sm:w-80">
                  <SelectValue placeholder="Choose a case" />
                </SelectTrigger>
                <SelectContent>
                  {cases.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="min-h-10">
                      {c.caseRef} — {c.commodity}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {audit.isLoading ? (
            <ListSkeleton rows={3} height="h-20" />
          ) : exportData ? (
            <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="font-mono text-sm font-semibold">
                  {exportData.caseRef}
                </span>
                {exportData.ustn ? (
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {exportData.ustn}
                  </span>
                ) : null}
                <span className="ml-auto flex items-center gap-2">
                  {selected ? <CaseLinkButton caseId={selected.id} label="Open case" /> : null}
                  <Button type="button" size="sm" className="h-11" onClick={download}>
                    <Download className="size-3.5" aria-hidden />
                    Download JSON
                  </Button>
                </span>
              </div>
              <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
                <DetailRowInline label="Generated" value={`${formatDate(exportData.generatedAt)} · ${timeAgo(exportData.generatedAt)}`} />
                <DetailRowInline label="Events" value={`${exportData.events.length}`} />
                <DetailRowInline label="Findings" value={`${exportData.findings.length}`} />
                <DetailRowInline label="Evidence records" value={`${exportData.evidence.length}`} />
              </div>
            </div>
          ) : (
            <EmptyState
              title="No export available"
              description="The audit export could not be generated for this case."
            />
          )}
        </div>
      </SectionCard>

      {exportData ? (
        <>
          <SectionCard
            title="Event timeline"
            description={`${exportData.events.length} audited events — expand any row for its verbatim JSON detail.`}
          >
            <ScrollList>
              {exportData.events.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-border/70 bg-card/60 p-3.5"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {humanize(ev.action)}
                    </p>
                    <span
                      className="font-mono text-[11px] text-muted-foreground"
                      title={ev.createdAt}
                    >
                      {timeAgo(ev.createdAt)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    by {ev.actorTenantName ?? ev.actorTenantId?.slice(0, 8) ?? "system"} ·{" "}
                    {humanize(ev.targetType)}
                    {ev.actorTenantPortalType ? ` · ${humanize(ev.actorTenantPortalType)}` : ""}
                  </p>
                  <Collapsible className="mt-2">
                    <CollapsibleTrigger asChild>
                      <Button type="button" size="sm" variant="ghost" className="h-11 gap-1 text-xs">
                        Detail
                        <ChevronDown className="size-3.5" aria-hidden />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-border bg-muted/50 p-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
{JSON.stringify(
  {
    detail: ev.detail,
    traceId: ev.traceId ?? null,
    targetId: ev.targetId ?? null,
  },
  null,
  2,
)}
                      </pre>
                    </CollapsibleContent>
                  </Collapsible>
                </div>
              ))}
            </ScrollList>
          </SectionCard>

          <SectionCard
            title="Reconciliation findings"
            description="Deterministic rule findings attached to the case's reconciliation runs."
          >
            <DataTableLite
              columns={[
                {
                  key: "findingCode",
                  header: "Code",
                  render: (r) => (
                    <span className="font-mono text-xs">{r.findingCode}</span>
                  ),
                },
                {
                  key: "severity",
                  header: "Severity",
                  render: (r) => (
                    <ToneBadge
                      label={r.severity}
                      tone={
                        r.severity === "HIGH"
                          ? "danger"
                          : r.severity === "MEDIUM"
                            ? "warning"
                            : "neutral"
                      }
                    />
                  ),
                },
                {
                  key: "ruleId",
                  header: "Rule",
                  render: (r) => (
                    <span className="font-mono text-xs">{r.ruleId ?? "—"}</span>
                  ),
                },
                {
                  key: "message",
                  header: "Message",
                  render: (r) => (
                    <span className="text-xs text-muted-foreground">{r.message}</span>
                  ),
                },
                {
                  key: "expected",
                  header: "Expected / actual",
                  render: (r) => (
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {r.expectedValue ?? "—"} / {r.actualValue ?? "—"}
                    </span>
                  ),
                },
              ]}
              rows={exportData.findings}
              rowKey={(r) => r.id}
              emptyLabel="No findings recorded."
            />
          </SectionCard>

          <SectionCard
            title="Governor decisions"
            description="Gate decisions recorded by the rule governor on this case."
            contentClassName="space-y-2.5"
          >
            {exportData.governorDecisions.length === 0 ? (
              <EmptyState title="No governor decisions" description="No gates were evaluated on this case." />
            ) : (
              <ScrollList>
                {exportData.governorDecisions.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-lg border border-border/70 bg-card/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="font-mono text-xs font-semibold">{d.gateId}</span>
                      <StatusBadge status={d.decision} compact />
                      {d.createdAt ? (
                        <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                          {timeAgo(d.createdAt)}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {d.reason}
                    </p>
                  </div>
                ))}
              </ScrollList>
            )}
          </SectionCard>

          <SectionCard
            title="Exceptions ledger"
            description="Every exception raised on the case, with its current state."
          >
            <DataTableLite
              columns={[
                {
                  key: "category",
                  header: "Category",
                  render: (r) => (
                    <span className="font-mono text-xs">{r.category}</span>
                  ),
                },
                {
                  key: "severity",
                  header: "Severity",
                  render: (r) => (
                    <ToneBadge
                      label={r.severity}
                      tone={
                        r.severity === "CRITICAL"
                          ? "danger"
                          : r.severity === "HIGH"
                            ? "danger"
                            : r.severity === "MEDIUM"
                              ? "warning"
                              : "neutral"
                      }
                    />
                  ),
                },
                {
                  key: "status",
                  header: "Status",
                  render: (r) => <StatusBadge status={r.status} compact />,
                },
                {
                  key: "title",
                  header: "Title",
                  render: (r) => (
                    <span className="text-xs text-muted-foreground">{r.title}</span>
                  ),
                },
              ]}
              rows={exportData.exceptions}
              rowKey={(r) => r.id}
              emptyLabel="No exceptions recorded."
            />
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}

/* ── Connectors ──────────────────────────────────────────────────────────── */

interface ConnectorRow {
  name: string;
  state: string;
  note: string;
  tone: BadgeTone;
}

const CONNECTORS: ConnectorRow[] = [
  {
    name: "AIS Live Feed",
    state: "OPERATIONALLY_VALIDATED",
    note: "Live vessel positions, I-15 provisional",
    tone: "success",
  },
  {
    name: "Bank Simulator (Alexandria Trade Bank)",
    state: "SYNTHETIC_CONFORMANCE_TESTED",
    note: "Mock order creation",
    tone: "info",
  },
  {
    name: "PSP Simulator (CairoPay)",
    state: "SYNTHETIC_CONFORMANCE_TESTED",
    note: "PIS consent fixtures",
    tone: "info",
  },
  {
    name: "Egypt Gov Evidence Adapter",
    state: "SPECIFICATION_REVIEWED",
    note: "Evidence-only, no live Nafeza writes",
    tone: "warning",
  },
  {
    name: "eBL Platform",
    state: "UNASSESSED",
    note: "DISABLED (§2.4)",
    tone: "neutral",
  },
];

export function AdmConnectors() {
  const session = usePortalSession();

  if (!session) return <NoSessionState />;

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Connectors"
        description="Connector lifecycle registry. Every entry is clearly synthetic — no production integration exists in this environment."
      />

      <SectionCard
        title="Connector lifecycle registry"
        description="Assessment state per connector, with its functional note."
        contentClassName="space-y-3"
      >
        <ScrollList>
          {CONNECTORS.map((c) => (
            <div
              key={c.name}
              className="rounded-xl border border-border bg-card/60 p-4"
            >
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <span className="text-sm font-semibold">{c.name}</span>
                <ToneBadge label={c.state} tone={c.tone} />
              </div>
              <p className="mt-1.5 text-xs text-muted-foreground">{c.note}</p>
              <p className="mt-2.5 border-t border-border/60 pt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                PRODUCTION_AUTHORIZED is a separate governance decision (Part 34.6).
              </p>
            </div>
          ))}
        </ScrollList>
      </SectionCard>

      <SectionCard
        title="Fee engine"
        description="Platform charging is recorded in the blueprint but never activated in this environment."
      >
        <p className="flex items-start gap-2.5 rounded-lg border border-warning/35 bg-warning/10 px-3.5 py-3 text-xs leading-relaxed text-warning">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Fee engine DISABLED — D-1 recorded-not-activated, MVP-12. No fees are
          calculated, quoted or charged anywhere in this demo.
        </p>
      </SectionCard>
    </div>
  );
}

/* ── Readiness ───────────────────────────────────────────────────────────── */

const MATURITY_LEVELS: { level: string; label: string; badge: string; tone: BadgeTone }[] = [
  { level: "L1", label: "Synthetic MVP", badge: "ACTIVE", tone: "success" },
  { level: "L2", label: "Controlled real-data", badge: "SEPARATE AUTHORIZATION", tone: "warning" },
  { level: "L4/L5", label: "Bank / PSP routes", badge: "NOT AUTHORIZED", tone: "danger" },
];

const RELEASE_GATES: { id: string; label: string }[] = [
  { id: "MVP-01", label: "Synthetic data only — no real-world references" },
  { id: "MVP-02", label: "No identity or binding-contract inference" },
  { id: "MVP-03", label: "No open marketplace, ranking or RFQ broadcast" },
  { id: "MVP-04", label: "Read-only regulator channel" },
  { id: "MVP-05", label: "Provider simulator owns order creation" },
  { id: "MVP-06", label: "Source statuses recorded verbatim" },
  { id: "MVP-07", label: "Exact-match reconciliation — no fuzzy matching" },
  { id: "MVP-08", label: "Idempotent mutations — replay-safe" },
  { id: "MVP-09", label: "Jurisdiction pack frozen per case" },
  { id: "MVP-10", label: "Exceptions surface only to their owners" },
  { id: "MVP-11", label: "Evidence digest + provenance class recorded" },
  { id: "MVP-12", label: "Fee engine recorded, not activated" },
  { id: "MVP-13", label: "PIS consent fixtures — never real credentials" },
  { id: "MVP-14", label: "eBL stays with authorized issuers" },
  { id: "MVP-15", label: "AIS corroboration provisional only (I-15)" },
];

export function AdmReadiness() {
  const session = usePortalSession();
  const boot = useBootstrap();
  const { cases, isLoading } = useAllPlatformCases();
  const firstCaseId = cases[0]?.id ?? null;
  const audit = useAuditExport(firstCaseId, session?.tenantId);

  if (!session) return <NoSessionState />;

  const exportData = (audit.data as unknown as { export: AuditExport } | undefined)
    ?.export;

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Readiness"
        description="Preparation and controlled proof of concept; not production-authorized."
      />

      <SectionCard
        title="Capability maturity"
        description="Which maturity levels this environment is authorized to operate."
        contentClassName="space-y-2.5"
      >
        {MATURITY_LEVELS.map((m) => (
          <div
            key={m.level}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg border border-border bg-card/60 px-3.5 py-3"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                <span className="mr-2 font-mono text-xs text-muted-foreground">
                  {m.level}
                </span>
                {m.label}
              </p>
            </div>
            <ToneBadge label={m.badge} tone={m.tone} />
          </div>
        ))}
      </SectionCard>

      <SectionCard
        title="Platform stats"
        description="Synthetic L1 environment totals (audit count is for the latest case export)."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatMini
            label="Tenants"
            value={isLoading || boot.isLoading ? "…" : (boot.data?.tenants.length ?? 0)}
          />
          <StatMini label="Cases" value={isLoading ? "…" : cases.length} />
          <StatMini
            label="Audit events"
            value={
              audit.isLoading || !exportData ? "…" : exportData.events.length
            }
          />
        </div>
        {exportData ? (
          <p className="mt-3 text-[11px] text-muted-foreground">
            Latest case export: {exportData.caseRef} · generated{" "}
            {timeAgo(exportData.generatedAt)}.
          </p>
        ) : null}
      </SectionCard>

      <SectionCard
        title="Release gates"
        description="Blueprint MVP gates the demo enforces. Every gate is checked in code, not policy prose."
        contentClassName="grid gap-2.5 sm:grid-cols-2"
      >
        {RELEASE_GATES.map((g) => (
          <div
            key={g.id}
            className="flex items-start gap-2.5 rounded-lg border border-border bg-card/60 px-3.5 py-3"
          >
            <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success/15 text-success">
              <Check className="size-3" aria-hidden />
            </span>
            <p className="min-w-0 text-xs leading-relaxed">
              <span className="mr-1.5 font-mono text-[11px] font-semibold text-foreground">
                {g.id}
              </span>
              <span className="text-muted-foreground">{g.label}</span>
            </p>
          </div>
        ))}
      </SectionCard>
    </div>
  );
}

/* ── Small local detail row (keeps adm.tsx self-contained) ───────────────── */

function DetailRowInline({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-border/60 py-2 last:border-0">
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right text-sm text-foreground">{value ?? "—"}</span>
    </div>
  );
}

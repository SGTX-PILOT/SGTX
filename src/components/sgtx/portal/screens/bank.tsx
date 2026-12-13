"use client";

import * as React from "react";
import { Check, PlayCircle, RadioTower, X } from "lucide-react";
import { toast } from "sonner";
import {
  humanize,
  timeAgo,
  useEmitProviderStatus,
  useIngestAccountReport,
  useSimulateHandoff,
  type CaseGraphData,
} from "@/hooks/use-sgtx";
import {
  DataTableLite,
  DetailRow,
  EmptyState,
  MoneyText,
  SectionCard,
  StatusBadge,
} from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import {
  CaseLinkButton,
  ListSkeleton,
  NoSessionState,
  ScrollList,
  ScreenHeader,
  formatDate,
  parsePayload,
  usePortalCases,
  usePortalGraphs,
  usePortalSession,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   BANK portal screens — handoff inbox, provider batches, account reports.
   The bank simulator owns its order creation and source statuses (MVP-05,
   §14.5); SGTX records references verbatim and never constructs them.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Runtime-widened graph shapes (API returns more than the hook type) ──── */

interface StatusEventExt {
  id: string;
  nativeStatus: string;
  sourceEventTime?: string | null;
  receivedAt?: string | null;
  payload?: string | null;
  sourceEventId?: string | null;
  matchedObligationId?: string | null;
}

interface ExternalOrderExt {
  id: string;
  providerInstructionRef: string | null;
  providerBatchRef: string | null;
  endToEndId: string | null;
  uetr?: string | null;
  nativeStatus: string;
  nativeStatusLabel: string | null;
  linkedObligationId?: string | null;
  statusEvents: StatusEventExt[];
}

interface HandoffExt {
  id: string;
  providerTenantId: string;
  routeType: string;
  providerRef: string | null;
  status: string;
  openedAt: string;
  externalOrders: ExternalOrderExt[];
}

/* ── §14.5 / §25.11 6.7 shared logic ─────────────────────────────────────── */

const FINAL_SOURCE_STATUSES = new Set(["settled", "rejected", "returned", "reversed"]);

/** True once any recorded source status is final — the order is closed for good. */
function orderIsFinal(order: ExternalOrderExt): boolean {
  if (FINAL_SOURCE_STATUSES.has(order.nativeStatus)) return true;
  return order.statusEvents.some((ev) => FINAL_SOURCE_STATUSES.has(ev.nativeStatus));
}

/** Latest append-only status event on the order. */
function latestEvent(order: ExternalOrderExt): StatusEventExt | null {
  return order.statusEvents.length
    ? order.statusEvents[order.statusEvents.length - 1]!
    : null;
}

const EMIT_STATUSES: { value: string; label: string; final: boolean }[] = [
  { value: "received", label: "Received by provider", final: false },
  { value: "accepted", label: "Accepted", final: false },
  { value: "pending", label: "Pending", final: false },
  { value: "processing", label: "Processing", final: false },
  { value: "settled", label: "Settled (source-reported)", final: true },
  { value: "rejected", label: "Rejected by provider", final: true },
  { value: "returned", label: "Returned", final: true },
];

/**
 * Obligation behind an order. Simulator-created orders link the OBLIGATION id,
 * seeded fixture orders link the financial-obligation id — resolve both.
 */
function resolveObligation(
  graph: CaseGraphData,
  linkedId: string | null | undefined,
): { type: string } | null {
  if (!linkedId) return null;
  const direct = graph.case.obligations.find((o) => o.id === linkedId);
  if (direct) return direct;
  for (const pg of graph.case.payableGroups) {
    for (const item of pg.items) {
      const fo = item.financialObligation as unknown as
        | { id?: string; obligationId?: string; obligation?: { type: string } | null }
        | null;
      if (fo && (fo.id === linkedId || fo.obligationId === linkedId)) {
        return fo.obligation ?? null;
      }
    }
  }
  return null;
}

/** Flat bank-led handoff rows across the tenant's case graphs. */
function bankHandoffRows(graphs: CaseGraphData[]) {
  return graphs.flatMap((graph) =>
    graph.case.payableGroups.flatMap((pg) =>
      (pg.handoffRefs as unknown as HandoffExt[])
        .filter((h) => h.routeType === "BANK_LED")
        .map((handoff) => ({ graph, handoff, group: pg })),
    ),
  );
}

/* ── Emit-status control (§14.5, §25.11 6.6–6.7) ─────────────────────────── */

function EmitStatusControl({
  caseId,
  order,
}: {
  caseId: string;
  order: ExternalOrderExt;
}) {
  const session = usePortalSession();
  const emit = useEmitProviderStatus();
  const [value, setValue] = React.useState("");

  const submit = () => {
    if (!session || !value) return;
    emit.mutate(
      {
        caseId,
        actorTenantId: session.tenantId,
        orderId: order.id,
        nativeStatus: value,
      },
      {
        onSuccess: () => {
          toast.success(`Source status "${value}" recorded verbatim — mapped per §14.5.`);
          setValue("");
        },
      },
    );
  };

  if (orderIsFinal(order)) {
    return (
      <TooltipProvider delayDuration={120}>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex" aria-label="Emit status locked">
              <Select disabled>
                <SelectTrigger className="h-11 min-w-52">
                  <SelectValue placeholder="Emit status" />
                </SelectTrigger>
                <SelectContent>
                  {EMIT_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value} className="min-h-10">
                      {s.value}
                      {s.final ? " (final)" : ""} — {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </span>
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-72">
            Final source status recorded (§25.11 6.7) — no status mutation after
            finality.
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Label htmlFor={`emit-${order.id}`} className="sr-only">
        Emit status for order {order.providerInstructionRef}
      </Label>
      <Select value={value} onValueChange={setValue}>
        <SelectTrigger
          id={`emit-${order.id}`}
          className="h-11 min-w-52"
          aria-label={`Emit status for ${order.providerInstructionRef ?? "order"}`}
        >
          <SelectValue placeholder="Select source status" />
        </SelectTrigger>
        <SelectContent>
          {EMIT_STATUSES.map((s) => (
            <SelectItem key={s.value} value={s.value} className="min-h-10">
              {s.value}
              {s.final ? " (final)" : ""} — {s.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-11"
        disabled={emit.isPending || !value}
        onClick={submit}
      >
        <RadioTower
          className={cn("size-3.5", emit.isPending && "animate-pulse")}
          aria-hidden
        />
        {emit.isPending ? "Emitting…" : "Emit"}
      </Button>
    </div>
  );
}

/* ── Handoff inbox ───────────────────────────────────────────────────────── */

export function BankHandoffs() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(6);
  const simulate = useSimulateHandoff();
  const [processingId, setProcessingId] = React.useState<string | null>(null);

  if (!session) return <NoSessionState />;

  const rows = bankHandoffRows(graphs);

  const process = (graph: CaseGraphData, handoff: HandoffExt) => {
    setProcessingId(handoff.id);
    simulate.mutate(
      { caseId: graph.case.id, actorTenantId: session.tenantId, handoffId: handoff.id },
      {
        onSuccess: (data) => {
          const res = data as
            | { batchRef: string; orders: { instructionRef: string; initialStatus: string }[] }
            | null;
          const refs = (res?.orders ?? [])
            .map((o) => o.instructionRef)
            .filter(Boolean)
            .join(", ");
          const replayed = handoff.externalOrders.length > 0;
          toast.success(
            `Batch ${res?.batchRef ?? "—"} — ${(res?.orders ?? []).length} order(s) ${
              replayed ? "replayed (idempotent, MVP-08)" : "created by the bank simulator"
            }${refs ? `: ${refs}` : ""}.`,
          );
        },
        onSettled: () => setProcessingId(null),
      },
    );
  };

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Handoff inbox"
        description="Bank-led handoffs opened by payers across your cases. The bank simulator creates its own batches and instruction references — SGTX constructs none of them (MVP-05)."
      />

      <SectionCard
        title="Bank-led handoffs"
        description="Each handoff is a payer-opened channel to this bank (§15.1). Process it to create provider-owned payment orders."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No bank-led handoffs opened by payers yet."
            description="Handoffs appear here once a payer opens a BANK_LED channel on a payable group."
          />
        ) : (
          <ScrollList>
            {rows.map(({ graph, handoff, group }) => {
              const routedItems = group.items.filter(
                (i) => i.routeType === "BANK_LED",
              ).length;
              return (
                <div
                  key={handoff.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold">
                      {graph.case.caseRef}
                    </span>
                    <StatusBadge status={handoff.status} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>

                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow label="Provider reference" value={handoff.providerRef ?? "—"} mono />
                    <DetailRow
                      label="Opened"
                      value={`${formatDate(handoff.openedAt)} · ${timeAgo(handoff.openedAt)}`}
                    />
                    <DetailRow label="Routed items (BANK_LED)" value={String(routedItems)} />
                    <DetailRow label="Orders created" value={String(handoff.externalOrders.length)} />
                  </div>

                  <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                    {handoff.externalOrders.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No orders yet — process the batch to create provider-owned
                        payment orders.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {handoff.externalOrders.map((order) => {
                          const obligation = resolveObligation(graph, order.linkedObligationId);
                          const lastEv = latestEvent(order);
                          return (
                            <li
                              key={order.id}
                              className="rounded-lg border border-border/70 bg-muted/30 p-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                                <div className="min-w-0">
                                  <p className="font-mono text-xs font-semibold">
                                    {order.providerInstructionRef ?? "—"}
                                    <span className="ml-2 font-normal text-muted-foreground">
                                      e2e {order.endToEndId ?? "—"}
                                      {order.uetr ? ` · UETR ${order.uetr}` : ""}
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                                    batch {order.providerBatchRef ?? "—"} · obligation{" "}
                                    {obligation?.type ?? "—"} · last event{" "}
                                    {lastEv ? humanize(lastEv.nativeStatus) : "—"}
                                  </p>
                                </div>
                                <StatusBadge status={order.nativeStatus} compact />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="max-w-md text-[11px] leading-relaxed text-muted-foreground">
                        The bank simulator owns batch and instruction references
                        (MVP-05). Replay is idempotent — never duplicates (MVP-08).
                      </p>
                      <Button
                        type="button"
                        size="sm"
                        className="h-11"
                        disabled={processingId !== null}
                        onClick={() => process(graph, handoff)}
                      >
                        <PlayCircle className="size-3.5" aria-hidden />
                        {processingId === handoff.id ? "Processing…" : "Process batch"}
                      </Button>
                    </div>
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

/* ── Batches ─────────────────────────────────────────────────────────────── */

export function BankBatches() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(6);

  if (!session) return <NoSessionState />;

  const batchesMap = new Map<
    string,
    { graph: CaseGraphData; batchRef: string; orders: ExternalOrderExt[] }
  >();
  for (const { graph, handoff } of bankHandoffRows(graphs)) {
    for (const order of handoff.externalOrders) {
      const key = order.providerBatchRef ?? "—";
      const entry = batchesMap.get(key) ?? { graph, batchRef: key, orders: [] };
      entry.orders.push(order);
      batchesMap.set(key, entry);
    }
  }
  const batches = [...batchesMap.values()].sort((a, b) =>
    a.batchRef.localeCompare(b.batchRef),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Batches"
        description="Provider-owned payment orders grouped by the bank simulator's own batch references. Emit source statuses verbatim — SGTX maps them per §14.5 and never infers a stronger state."
      />

      <SectionCard
        title="Provider batches"
        description="One card per provider batch reference, with the orders it contains."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : batches.length === 0 ? (
          <EmptyState
            title="No provider batches yet"
            description="Process a handoff from the handoff inbox to create bank-owned payment orders."
          />
        ) : (
          <ScrollList>
            {batches.map(({ graph, batchRef, orders }) => (
              <div
                key={batchRef}
                className="rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="font-mono text-sm font-semibold">{batchRef}</span>
                  <span className="rounded-full border border-border bg-muted/70 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {orders.length} order{orders.length === 1 ? "" : "s"}
                  </span>
                  <span className="ml-auto">
                    <CaseLinkButton caseId={graph.case.id} />
                  </span>
                </div>

                <ul className="mt-3 space-y-2.5">
                  {orders.map((order) => {
                    const obligation = resolveObligation(graph, order.linkedObligationId);
                    return (
                      <li
                        key={order.id}
                        className="space-y-2.5 rounded-lg border border-border/70 bg-muted/30 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-semibold">
                              {order.providerInstructionRef ?? "—"}
                              <span className="ml-2 font-normal text-muted-foreground">
                                e2e {order.endToEndId ?? "—"}
                                {order.uetr ? ` · UETR ${order.uetr}` : ""}
                              </span>
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              obligation {obligation?.type ?? "—"} ·{" "}
                              {order.nativeStatusLabel ?? humanize(order.nativeStatus)}
                            </p>
                          </div>
                          <StatusBadge status={order.nativeStatus} compact />
                        </div>
                        <EmitStatusControl caseId={graph.case.id} order={order} />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

/* ── Account reports ─────────────────────────────────────────────────────── */

const FIXTURE_LINES = [
  { instructionRef: "INS-9KM4XTZ6PD", amount: 2400, currency: "USD", status: "settled" },
];

interface AccountReportResult {
  matched: string[];
  unmatched: string[];
  evidenceId?: string;
  summary?: string;
}

interface ReportLine {
  instructionRef?: string;
  amount?: number;
  currency?: string;
  status?: string;
}

export function BankReports() {
  const session = usePortalSession();
  const { cases, isLoading } = usePortalCases();
  const { graphs } = usePortalGraphs(6);
  const ingest = useIngestAccountReport();
  const [caseId, setCaseId] = React.useState("");
  const [text, setText] = React.useState(() => JSON.stringify(FIXTURE_LINES, null, 2));
  const [result, setResult] = React.useState<AccountReportResult | null>(null);

  if (!session) return <NoSessionState />;

  const selected = cases.find((c) => c.id === caseId) ?? cases[0] ?? null;

  const evidenceReports = graphs.flatMap((g) =>
    g.evidence
      .filter((e) => e.evidenceType === "ACCOUNT_REPORT")
      .map((e) => ({ graph: g, evidence: e })),
  );

  const submit = () => {
    if (!selected) return;
    let lines: unknown;
    try {
      lines = JSON.parse(text);
    } catch (e) {
      toast.error(`Invalid JSON — ${e instanceof Error ? e.message : "parse error"}`);
      return;
    }
    if (!Array.isArray(lines) || lines.length === 0) {
      toast.error("Provide at least one account-report line.");
      return;
    }
    if (lines.some((l) => typeof l !== "object" || l === null || Array.isArray(l))) {
      toast.error("Each account-report line must be a JSON object.");
      return;
    }
    ingest.mutate(
      { caseId: selected.id, actorTenantId: session.tenantId, lines },
      {
        onSuccess: (data) => {
          const res = data as AccountReportResult;
          setResult(res);
          toast.success(res.summary ?? "Account report ingested.");
        },
      },
    );
  };

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="Account reports"
        description="Bank-side account statements matched against provider instruction references by exact match only — unmatched lines are quarantined for review, never fuzzy-matched (MVP-07)."
      />

      <SectionCard
        title="Ingest console"
        description="Pick a case, edit the fixture statement, then ingest it as evidence."
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="report-case">Trade case</Label>
            {isLoading ? (
              <ListSkeleton rows={1} height="h-11" />
            ) : cases.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No cases in scope for this bank yet.
              </p>
            ) : (
              <Select
                value={selected?.id ?? ""}
                onValueChange={(v) => {
                  setCaseId(v);
                  setResult(null);
                }}
              >
                <SelectTrigger id="report-case" className="h-11 w-full sm:w-80">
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

          <div className="space-y-2">
            <Label htmlFor="report-lines">Account statement lines (JSON array)</Label>
            <Textarea
              id="report-lines"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={8}
              spellCheck={false}
              className="font-mono text-xs"
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Matching is by exact provider instruction reference only. Unmatched
              lines become REVIEW_REQUIRED findings — there is no fuzzy matching
              (MVP-07).
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="max-w-md text-[11px] leading-relaxed text-muted-foreground">
              The fixture line references an instruction the bank simulator created;
              edit the JSON to try unmatched (decoy) lines.
            </p>
            <Button
              type="button"
              size="sm"
              className="h-11"
              disabled={ingest.isPending || !selected}
              onClick={submit}
            >
              {ingest.isPending ? "Ingesting…" : "Ingest account report"}
            </Button>
          </div>

          {result ? (
            <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
              <p className="text-xs leading-relaxed text-muted-foreground">
                {result.summary}
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Matched ({result.matched.length})
                  </p>
                  {result.matched.length === 0 ? (
                    <p className="text-xs text-muted-foreground">—</p>
                  ) : (
                    <ul className="space-y-1">
                      {result.matched.map((ref) => (
                        <li key={ref} className="flex items-center gap-2 text-xs">
                          <Check className="size-3.5 shrink-0 text-success" aria-hidden />
                          <span className="font-mono">{ref}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    Unmatched ({result.unmatched.length})
                  </p>
                  {result.unmatched.length === 0 ? (
                    <p className="text-xs text-muted-foreground">—</p>
                  ) : (
                    <ul className="space-y-1">
                      {result.unmatched.map((ref) => (
                        <li
                          key={ref}
                          className="flex flex-wrap items-baseline gap-x-2 text-xs"
                        >
                          <X className="size-3.5 shrink-0 translate-y-0.5 text-destructive" aria-hidden />
                          <span className="font-mono">{ref}</span>
                          <span className="text-destructive">
                            REVIEW_REQUIRED — no fuzzy matching (MVP-07)
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </SectionCard>

      <SectionCard
        title="Ingested account reports"
        description="ACCOUNT_REPORT evidence records ingested on your cases, with their parsed statement lines."
        contentClassName="space-y-3"
      >
        {evidenceReports.length === 0 ? (
          <EmptyState
            title="No account reports ingested yet"
            description="Ingest a statement above — the evidence record appears here with its lines."
          />
        ) : (
          <ScrollList>
            {evidenceReports.map(({ graph, evidence }) => {
              const p = parsePayload(evidence) as {
                reportRef?: string;
                lines?: ReportLine[];
                note?: string;
              };
              const lines = Array.isArray(p.lines) ? p.lines : [];
              return (
                <div
                  key={evidence.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold">
                      {typeof p.reportRef === "string" ? p.reportRef : "ACCOUNT_REPORT"}
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {formatDate(evidence.eventTime)}
                    </span>
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>
                  {typeof p.note === "string" ? (
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      {p.note}
                    </p>
                  ) : null}
                  <div className="mt-3">
                    <DataTableLite
                      columns={[
                        {
                          key: "instructionRef",
                          header: "Instruction",
                          render: (r) => (
                            <span className="font-mono text-xs">
                              {r.instructionRef ?? "—"}
                            </span>
                          ),
                        },
                        {
                          key: "amount",
                          header: "Amount",
                          render: (r) =>
                            typeof r.amount === "number" ? (
                              <MoneyText amount={r.amount} currency={r.currency} />
                            ) : (
                              "—"
                            ),
                        },
                        {
                          key: "status",
                          header: "Status",
                          render: (r) => <StatusBadge status={r.status} compact />,
                        },
                      ]}
                      rows={lines}
                      rowKey={(r, i) => r.instructionRef ?? String(i)}
                      emptyLabel="No parsed lines in this report."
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

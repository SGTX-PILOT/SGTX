"use client";

import * as React from "react";
import { PlayCircle, RadioTower, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  humanize,
  timeAgo,
  useEmitProviderStatus,
  useSimulateHandoff,
  type CaseGraphData,
} from "@/hooks/use-sgtx";
import {
  DetailRow,
  EmptyState,
  SectionCard,
  StatusBadge,
  Timeline,
  type TimelineEvent,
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
  usePortalGraphs,
  usePortalSession,
} from "./shared";

/* ═══════════════════════════════════════════════════════════════════════════
   PFI (licensed PSP) portal screens — PIS inbox, consents, outcomes.
   The PSP simulator owns its initiation journey; PIS consents are fixtures —
   never real credentials (MVP-13).
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Runtime-widened graph shapes (API returns more than the hook type) ──── */

interface StatusEventExt {
  id: string;
  nativeStatus: string;
  sourceEventTime?: string | null;
  payload?: string | null;
}

interface ExternalOrderExt {
  id: string;
  providerInstructionRef: string | null;
  providerBatchRef: string | null;
  endToEndId: string | null;
  uetr?: string | null;
  nativeStatus: string;
  nativeStatusLabel: string | null;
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

/* ── Payload helpers ─────────────────────────────────────────────────────── */

function parseJsonEvent(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Consent fixture reference from any status-event payload (MVP-13). */
function consentRefOf(order: ExternalOrderExt): string | null {
  for (const ev of order.statusEvents) {
    const p = parseJsonEvent(ev.payload);
    const c = p.consent;
    if (typeof c === "string" && c) return c;
  }
  return null;
}

/* ── §14.5 / §25.11 6.7 shared logic ─────────────────────────────────────── */

const FINAL_SOURCE_STATUSES = new Set(["settled", "rejected", "returned", "reversed"]);

function orderIsFinal(order: ExternalOrderExt): boolean {
  if (FINAL_SOURCE_STATUSES.has(order.nativeStatus)) return true;
  return order.statusEvents.some((ev) => FINAL_SOURCE_STATUSES.has(ev.nativeStatus));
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

/** Flat licensed-PSP-led handoff rows across the tenant's case graphs. */
function pspHandoffRows(graphs: CaseGraphData[]) {
  return graphs.flatMap((graph) =>
    graph.case.payableGroups.flatMap((pg) =>
      (pg.handoffRefs as unknown as HandoffExt[])
        .filter((h) => h.routeType === "LICENSED_PSP_LED")
        .map((handoff) => ({ graph, handoff, group: pg })),
    ),
  );
}

/* ── Note chip (MVP-13) ──────────────────────────────────────────────────── */

function ConsentFixtureNote({ className }: { className?: string }) {
  return (
    <p
      className={cn(
        "flex items-start gap-2 rounded-lg border border-info/30 bg-info/10 px-3.5 py-2.5 text-xs leading-relaxed text-info",
        className,
      )}
    >
      <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      PIS consent fixture — payer authorization simulated, never real credentials
      (MVP-13).
    </p>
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

/* ── PIS inbox ───────────────────────────────────────────────────────────── */

export function PfiHandoffs() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(6);
  const simulate = useSimulateHandoff();
  const [processingId, setProcessingId] = React.useState<string | null>(null);

  if (!session) return <NoSessionState />;

  const rows = pspHandoffRows(graphs);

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
              replayed ? "replayed (idempotent, MVP-08)" : "created by the PSP simulator"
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
        title="PIS inbox"
        description="Licensed-PSP-led handoffs opened by payers across your cases. The PSP simulator creates its own batch and instruction references (MVP-05)."
      />

      <ConsentFixtureNote />

      <SectionCard
        title="Licensed-PSP-led handoffs"
        description="Each handoff is a payer-opened channel to this PSP (§15.1). Process it to create provider-owned PIS orders."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No PSP-led handoffs opened by payers yet."
            description="Handoffs appear here once a payer opens a LICENSED_PSP_LED channel on a payable group."
          />
        ) : (
          <ScrollList>
            {rows.map(({ graph, handoff, group }) => {
              const routedItems = group.items.filter(
                (i) => i.routeType === "LICENSED_PSP_LED",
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
                    <DetailRow label="Routed items (PSP)" value={String(routedItems)} />
                    <DetailRow label="Orders created" value={String(handoff.externalOrders.length)} />
                  </div>

                  <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
                    {handoff.externalOrders.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No orders yet — process the batch to create provider-owned PIS
                        orders.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {handoff.externalOrders.map((order) => {
                          const consent = consentRefOf(order);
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
                                    </span>
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                                    batch {order.providerBatchRef ?? "—"} ·{" "}
                                    {order.nativeStatusLabel ?? humanize(order.nativeStatus)}
                                  </p>
                                </div>
                                <StatusBadge status={order.nativeStatus} compact />
                              </div>
                              {consent ? (
                                <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                                  consent {consent}
                                </p>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p className="max-w-md text-[11px] leading-relaxed text-muted-foreground">
                        The PSP simulator owns batch and instruction references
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
                        {processingId === handoff.id ? "Processing…" : "Process PIS batch"}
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

/* ── Consents ────────────────────────────────────────────────────────────── */

export function PfiConsents() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(6);

  if (!session) return <NoSessionState />;

  const orders = pspHandoffRows(graphs).flatMap(({ graph, handoff }) =>
    handoff.externalOrders.map((order) => ({ graph, handoff, order })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="PIS consents"
        description="Consent fixtures attached to the PSP-routed orders, with the full initiation journey as recorded by the source."
      />

      <ConsentFixtureNote />

      <SectionCard
        title="Consent status"
        description="One card per PSP-routed order — consent reference and the PIS journey timeline."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : orders.length === 0 ? (
          <EmptyState
            title="No PSP-routed orders yet"
            description="Process a handoff from the PIS inbox to create orders with consent fixtures."
          />
        ) : (
          <ScrollList>
            {orders.map(({ graph, handoff, order }) => {
              const consent = consentRefOf(order);
              const journey: TimelineEvent[] = order.statusEvents.map((ev, idx) => {
                const p = parseJsonEvent(ev.payload);
                const note = typeof p.note === "string" ? p.note : undefined;
                const isFirst = idx === 0;
                const tone: TimelineEvent["tone"] =
                  ev.nativeStatus === "settled"
                    ? "success"
                    : ev.nativeStatus === "rejected" || ev.nativeStatus === "returned"
                      ? "danger"
                      : "info";
                return {
                  at: ev.sourceEventTime ?? null,
                  title: isFirst
                    ? "PIS initiation (consent fixture)"
                    : humanize(ev.nativeStatus),
                  description: note,
                  tone,
                };
              });
              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-border bg-card/60 p-4"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold">
                      {order.providerInstructionRef ?? "—"}
                    </span>
                    <StatusBadge status={order.nativeStatus} compact />
                    <span className="ml-auto">
                      <CaseLinkButton caseId={graph.case.id} />
                    </span>
                  </div>

                  <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                    <DetailRow label="Consent fixture" value={consent ?? "—"} mono />
                    <DetailRow label="Consent state" value={
                      consent ? (
                        <StatusBadge status="ACTIVE" compact />
                      ) : (
                        <StatusBadge status="PENDING" compact />
                      )
                    } />
                    <DetailRow label="End-to-end" value={order.endToEndId ?? "—"} mono />
                    <DetailRow label="Batch" value={order.providerBatchRef ?? "—"} mono />
                    <DetailRow label="Case" value={graph.case.caseRef} mono />
                    <DetailRow label="Provider ref" value={handoff.providerRef ?? "—"} mono />
                  </div>

                  <div className="mt-3 border-t border-border/60 pt-3">
                    <p className="mb-3 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                      PIS journey
                    </p>
                    <Timeline events={journey} />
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

/* ── Outcomes ────────────────────────────────────────────────────────────── */

export function PfiOutcomes() {
  const session = usePortalSession();
  const { graphs, isLoading } = usePortalGraphs(6);

  if (!session) return <NoSessionState />;

  const orders = pspHandoffRows(graphs).flatMap(({ graph, handoff }) =>
    handoff.externalOrders.map((order) => ({ graph, handoff, order })),
  );

  return (
    <div className="space-y-6">
      <ScreenHeader
        title="PIS outcomes"
        description="Per-order source outcomes for the PSP-routed instructions. Emit a source status and SGTX maps it verbatim per §14.5 — never inferring a stronger state."
      />

      <SectionCard
        title="Order outcomes"
        description="One card per PSP order with its outcome badge and the emit-status control."
        contentClassName="space-y-3"
      >
        {isLoading ? (
          <ListSkeleton rows={2} height="h-24" />
        ) : orders.length === 0 ? (
          <EmptyState
            title="No PSP-routed orders yet"
            description="Process a handoff from the PIS inbox to create orders whose outcomes appear here."
          />
        ) : (
          <ScrollList>
            {orders.map(({ graph, handoff, order }) => (
              <div
                key={order.id}
                className="rounded-xl border border-border bg-card/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="font-mono text-sm font-semibold">
                    {order.providerInstructionRef ?? "—"}
                  </span>
                  <StatusBadge status={order.nativeStatus} compact />
                  <span className="ml-auto">
                    <CaseLinkButton caseId={graph.case.id} />
                  </span>
                </div>

                <div className="mt-2.5 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                  <DetailRow label="Handoff" value={handoff.providerRef ?? "—"} mono />
                  <DetailRow label="End-to-end" value={order.endToEndId ?? "—"} mono />
                  <DetailRow label="Batch" value={order.providerBatchRef ?? "—"} mono />
                  <DetailRow
                    label="Source label"
                    value={order.nativeStatusLabel ?? humanize(order.nativeStatus)}
                  />
                </div>

                <div className="mt-3 border-t border-border/60 pt-3">
                  <EmitStatusControl caseId={graph.case.id} order={order} />
                </div>
              </div>
            ))}
          </ScrollList>
        )}
      </SectionCard>
    </div>
  );
}

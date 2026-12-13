"use client";

import * as React from "react";
import {
  AlertTriangle,
  Banknote,
  Check,
  ChevronDown,
  CreditCard,
  Landmark,
  Layers,
  PlayCircle,
  RadioTower,
  ScrollText,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  humanize,
  useAssemblePayableGroup,
  useBootstrap,
  useEmitProviderStatus,
  useIngestAccountReport,
  useOpenHandoff,
  useSimulateHandoff,
} from "@/hooks/use-sgtx";
import {
  DataTableLite,
  EmptyState,
  MoneyText,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  NATIVE_STATUSES,
  obligationsOf,
  orderIsFinal,
  payableGroupsOf,
  parseJson,
  shortDate,
  shortDateTime,
  tenantNameResolver,
  type CaseTabProps,
  type ExternalOrderExt,
  type HandoffExt,
  type ObligationExt,
} from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   FinanceTab — THE CENTERPIECE (§13–§14.5).
     1. Obligation graph            — who owes what, per-obligation statuses.
     2. Payable group               — payer assembles a NON-SUBMITTABLE bundle
                                      and opens payer-controlled handoffs.
     3. Provider simulator          — the mock bank / PSP owns order creation,
                                      batch refs, instruction refs, statuses.
     4. Independent outcomes        — mixed batch results never aggregate.
   ═══════════════════════════════════════════════════════════════════════════ */

const ROUTE_TYPES = ["BANK_LED", "LICENSED_PSP_LED", "MANUAL_EXTERNAL"] as const;
type RouteChoice = (typeof ROUTE_TYPES)[number];

const DEFAULT_ACCOUNT_REPORT = JSON.stringify(
  [{ instructionRef: "INS-9KM4XTZ6PD", amount: 2400, currency: "USD", status: "settled" }],
  null,
  2,
);

interface AccountReportResult {
  matched: string[];
  unmatched: string[];
  evidenceId?: string;
  summary?: string;
}

export function FinanceTab({ caseId, tenantId, session, graph }: CaseTabProps) {
  const c = graph.case;
  const tenantName = tenantNameResolver(c);
  const portal = session.portalType;

  const obligations = obligationsOf(c);
  const financialObligations = obligations.filter((o): o is ObligationExt & { financial: NonNullable<ObligationExt["financial"]> } => o.financial != null);
  const groups = payableGroupsOf(c);
  const latestGroup = groups[0] ?? null;

  const bootstrap = useBootstrap();
  const assemble = useAssemblePayableGroup();
  const openHandoff = useOpenHandoff();
  const simulate = useSimulateHandoff();
  const emitStatus = useEmitProviderStatus();
  const ingest = useIngestAccountReport();

  const isPayer = portal === "BUYER";
  const isSimulator = portal === "BANK" || portal === "PFI" || portal === "ADM";

  /* ── Builder state ─────────────────────────────────────────────────────── */
  const [routes, setRoutes] = React.useState<Record<string, RouteChoice>>({});
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [reportText, setReportText] = React.useState<string>(DEFAULT_ACCOUNT_REPORT);
  const [reportResult, setReportResult] = React.useState<AccountReportResult | null>(null);
  const [simResult, setSimResult] = React.useState<{ batchRef: string; orders: { instructionRef: string; initialStatus: string }[] } | null>(null);
  const [emitValue, setEmitValue] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    const initial: Record<string, RouteChoice> = {};
    for (const o of financialObligations) {
      const permitted = o.financial.permittedRoutes.split("|").filter((r): r is RouteChoice =>
        (ROUTE_TYPES as readonly string[]).includes(r),
      );
      initial[o.financial.id ?? o.id] = permitted.includes("BANK_LED") ? "BANK_LED" : (permitted[0] ?? "BANK_LED");
    }
    setRoutes(initial);
  }, [c.payableGroups.length, c.obligations.length]);

  const permittedFor = (o: ObligationExt): RouteChoice[] =>
    (o.financial?.permittedRoutes ?? "").split("|").filter((r): r is RouteChoice =>
      (ROUTE_TYPES as readonly string[]).includes(r),
    );

  /* ── Handoff providers from the registry ───────────────────────────────── */
  const bankProvider = bootstrap.data?.tenants.find((t) => t.portalType === "BANK") ?? null;
  const pspProvider = bootstrap.data?.tenants.find((t) => t.portalType === "PFI") ?? null;

  const bankItemCount = latestGroup?.items.filter((i) => i.routeType === "BANK_LED").length ?? 0;
  const pspItemCount = latestGroup?.items.filter((i) => i.routeType === "LICENSED_PSP_LED").length ?? 0;
  const canOpenHandoffs =
    latestGroup != null &&
    (latestGroup.status === "READY_FOR_PROVIDER_HANDOFF" || latestGroup.status === "VALIDATED");

  const handoffsForViewer: { handoff: HandoffExt; groupName: string }[] = [];
  if (isSimulator && latestGroup) {
    for (const h of latestGroup.handoffRefs as unknown as HandoffExt[]) {
      const isMine = h.providerTenantId === tenantId;
      const isMyRoute = (portal === "BANK" && h.routeType === "BANK_LED") ||
        (portal === "PFI" && h.routeType === "LICENSED_PSP_LED");
      if (portal === "ADM" || (isMyRoute && isMine)) {
        handoffsForViewer.push({ handoff: h, groupName: latestGroup.id });
      }
    }
  }

  /* ── Independent outcomes ──────────────────────────────────────────────── */
  const finStatuses = financialObligations.map((o) => o.financial.status);
  const hasSettled = finStatuses.includes("SETTLED_REPORTED");
  const mixedOutcomes = hasSettled && finStatuses.some((s) => s !== "SETTLED_REPORTED");

  /* ── Actions ───────────────────────────────────────────────────────────── */
  const confirmAssemble = () => {
    const routeList = financialObligations
      .map((o) => ({ financialObligationId: o.financial.id ?? o.id, routeType: routes[o.financial.id ?? o.id] ?? "BANK_LED" }))
      .filter((r) => r.financialObligationId);
    if (!routeList.length) return;
    assemble.mutate(
      { caseId, actorTenantId: tenantId, routes: routeList },
      {
        onSuccess: (data) => {
          const res = data as { groupId: string; created: boolean; status: string };
          setConfirmOpen(false);
          toast.success(
            res.created
              ? `Payable group assembled — ${res.status}. Non-submittable package only (§13).`
              : `Idempotent replay — existing group returned (${res.status}, MVP-08).`,
          );
        },
      },
    );
  };

  const openFor = (routeType: "BANK_LED" | "LICENSED_PSP_LED", providerTenantId: string) => {
    openHandoff.mutate(
      { caseId, actorTenantId: tenantId, providerTenantId, routeType },
      {
        onSuccess: (data) => {
          const res = data as { handoffId: string };
          toast.success(
            `Provider handoff recorded (${humanize(routeType)}) — ${res.handoffId.slice(0, 8)}. The payer opens the provider channel itself; SGTX creates no session (§15.1).`,
          );
        },
      },
    );
  };

  const processBatch = (handoffId: string) => {
    setSimResult(null);
    simulate.mutate(
      { caseId, actorTenantId: tenantId, handoffId },
      {
        onSuccess: (data) => {
          const res = data as { batchRef: string; orders: { instructionRef: string; initialStatus: string }[] };
          setSimResult(res);
          toast.success(
            `Batch ${res.batchRef} — ${res.orders.length} order(s) created by the provider simulator (idempotent, MVP-08).`,
          );
        },
      },
    );
  };

  const emit = (order: ExternalOrderExt) => {
    const status = emitValue[order.id];
    if (!status) return;
    emitStatus.mutate(
      { caseId, actorTenantId: tenantId, orderId: order.id, nativeStatus: status },
      {
        onSuccess: () => {
          toast.success(`Source status "${status}" recorded verbatim — mapped per §14.5.`);
          setEmitValue((prev) => ({ ...prev, [order.id]: "" }));
        },
      },
    );
  };

  const ingestReport = () => {
    let lines: unknown;
    try {
      lines = JSON.parse(reportText);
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
      { caseId, actorTenantId: tenantId, lines },
      {
        onSuccess: (data) => {
          const res = data as AccountReportResult;
          setReportResult(res);
          toast.success(res.summary ?? "Account report ingested.");
        },
      },
    );
  };

  /* ── Render ────────────────────────────────────────────────────────────── */
  return (
    <div className="space-y-6">
      {/* 1 ── Obligations ─────────────────────────────────────────────────── */}
      <SectionCard
        title="Obligations"
        description="Who owes what — the commercial obligation graph (§13). Statuses are per obligation, never aggregated."
      >
        <DataTableLite
          columns={[
            { key: "type", header: "Type", render: (r) => humanize(r.type) },
            { key: "beneficiary", header: "Payee", render: (r) => <span className="font-medium">{r.beneficiary.name}</span> },
            {
              key: "amount",
              header: "Amount",
              render: (r) =>
                r.financial ? <MoneyText amount={r.financial.amount} currency={r.financial.currency} /> : "—",
            },
            {
              key: "dueDate",
              header: "Due",
              render: (r) => <span className="text-xs text-muted-foreground">{shortDate(r.dueDate)}</span>,
            },
            { key: "status", header: "Obligation", render: (r) => <StatusBadge status={r.status} compact /> },
            {
              key: "finStatus",
              header: "Financial",
              render: (r) =>
                r.financial ? (
                  <StatusBadge status={r.financial.status} compact />
                ) : (
                  <span className="text-xs text-muted-foreground">non-financial</span>
                ),
            },
          ]}
          rows={obligations}
          rowKey={(r) => r.id}
          emptyLabel="No obligations recorded"
        />
      </SectionCard>

      {/* 2 ── Payable group ──────────────────────────────────────────────── */}
      <SectionCard
        title="Payable group"
        description="Non-submittable assemblies routed to providers — idempotent by key (MVP-08)."
        contentClassName="space-y-5"
      >
        {latestGroup ? (
          <div className="rounded-xl border border-border bg-card/60 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="font-mono text-xs text-muted-foreground">
                Group {latestGroup.id.slice(0, 8)}
                {groups.length > 1 ? ` · newest of ${groups.length}` : ""}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {Object.entries(parseJson<Record<string, number>>(latestGroup.totalsByCurrency, {})).map(
                  ([cur, amt]) => (
                    <span key={cur} className="font-mono text-sm font-semibold">
                      <MoneyText amount={amt} currency={cur} />
                    </span>
                  ),
                )}
                <StatusBadge status={latestGroup.status} compact />
              </div>
            </div>
            <ul className="mt-3 space-y-2">
              {latestGroup.items.map((it) => (
                <li
                  key={it.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs"
                >
                  <span className="min-w-0 truncate">
                    {humanize(it.financialObligation.obligation.type)} —{" "}
                    {it.financialObligation.obligation.description}
                  </span>
                  <span className="flex items-center gap-2">
                    <MoneyText amount={it.financialObligation.amount} currency={it.financialObligation.currency} />
                    <StatusBadge status={it.routeType} compact />
                  </span>
                </li>
              ))}
            </ul>

            {/* Handoff refs recorded on the group */}
            {(latestGroup.handoffRefs as unknown as HandoffExt[]).length ? (
              <div className="mt-3 border-t border-border/70 pt-3">
                <p className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                  Handoffs
                </p>
                <ul className="space-y-1.5">
                  {(latestGroup.handoffRefs as unknown as HandoffExt[]).map((h) => (
                    <li key={h.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <StatusBadge status={h.routeType} compact />
                      <span className="font-medium">{tenantName(h.providerTenantId)}</span>
                      <span className="font-mono text-muted-foreground">{h.providerRef ?? "awaiting provider ref"}</span>
                      <span className="ml-auto">
                        <StatusBadge status={h.status} compact />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {isPayer && !canOpenHandoffs ? (
              <p className="mt-3 rounded-lg border border-border/70 bg-muted/30 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
                Handoffs are already recorded for this group — providers act in the simulator panel
                below. New handoffs require a group in VALIDATED / READY_FOR_PROVIDER_HANDOFF state.
              </p>
            ) : null}
          </div>
        ) : isPayer ? (
          <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Route builder — assemble your payable group
            </p>
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto pr-1">
              {financialObligations.map((o) => {
                const fid = o.financial.id ?? o.id;
                const permitted = permittedFor(o);
                return (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/70 bg-card/60 px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">
                        {humanize(o.type)} — {o.beneficiary.name}
                      </p>
                      <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                        <MoneyText amount={o.financial.amount} currency={o.financial.currency} /> · due{" "}
                        {shortDate(o.dueDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Label htmlFor={`route-${fid}`} className="sr-only">
                        Route for {humanize(o.type)} obligation
                      </Label>
                      <Select
                        value={routes[fid] ?? permitted[0] ?? "BANK_LED"}
                        onValueChange={(v) => setRoutes((prev) => ({ ...prev, [fid]: v as RouteChoice }))}
                      >
                        <SelectTrigger id={`route-${fid}`} className="h-11 min-w-44" aria-label={`Route for ${humanize(o.type)}`}>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {permitted.map((r) => (
                            <SelectItem key={r} value={r} className="min-h-10">
                              {humanize(r)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button className="h-11" disabled={assemble.isPending} onClick={() => setConfirmOpen(true)}>
                <Layers className="size-4" aria-hidden />
                Assemble payable group
              </Button>
              <span className="text-[11px] text-muted-foreground">
                Routes are fail-closed — an ineligible route is rejected, never auto-switched (§13.9, MVP-15).
              </span>
            </div>
          </div>
        ) : (
          <EmptyState
            icon={Layers}
            title="No payable group yet"
            description="The payer (buyer) assembles the payable group and selects a route per obligation (§13.2)."
          />
        )}

        {/* Payer: open provider handoffs when the group is ready */}
        {isPayer && canOpenHandoffs ? (
          <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Open provider handoffs (§15.1 — payer-controlled)
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(() => {
                const bankBtn = (
                  <Button
                    variant="outline"
                    className="h-11"
                    disabled={openHandoff.isPending || bankItemCount === 0 || !bankProvider}
                    onClick={() => bankProvider && openFor("BANK_LED", bankProvider.id)}
                  >
                    <Landmark className="size-4" aria-hidden />
                    Open bank-led handoff
                  </Button>
                );
                return bankItemCount === 0 ? (
                  <TooltipProvider delayDuration={120}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">{bankBtn}</span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-64">
                        No obligations in the payable group are routed via BANK_LED (§13.9).
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : !bankProvider ? (
                  <TooltipProvider delayDuration={120}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">{bankBtn}</span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-64">
                        No BANK provider portal registered in the capability registry.
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  bankBtn
                );
              })()}
              {(() => {
                const pspBtn = (
                  <Button
                    variant="outline"
                    className="h-11"
                    disabled={openHandoff.isPending || pspItemCount === 0 || !pspProvider}
                    onClick={() => pspProvider && openFor("LICENSED_PSP_LED", pspProvider.id)}
                  >
                    <CreditCard className="size-4" aria-hidden />
                    Open PSP-led handoff
                  </Button>
                );
                return pspItemCount === 0 ? (
                  <TooltipProvider delayDuration={120}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">{pspBtn}</span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-64">
                        No obligations in the payable group are routed via LICENSED_PSP_LED (§13.9).
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : !pspProvider ? (
                  <TooltipProvider delayDuration={120}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="inline-flex">{pspBtn}</span>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="max-w-64">
                        No licensed-PSP portal registered in the capability registry.
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ) : (
                  pspBtn
                );
              })()}
            </div>
            {bootstrap.isLoading ? (
              <Skeleton className="mt-3 h-4 w-56" />
            ) : (
              <p className="mt-3 text-[11px] text-muted-foreground">
                Providers: {bankProvider?.name ?? "no bank registered"} · {pspProvider?.name ?? "no PSP registered"}.
                SGTX records the handoff only — the payer opens the provider channel itself.
              </p>
            )}
          </div>
        ) : null}

        {/* Assembly confirmation dialog */}
        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent className="sm:max-w-lg">
            <DialogHeader>
              <DialogTitle>Assemble payable group</DialogTitle>
              <DialogDescription>
                The group is a non-submittable package of payable data + evidence references — never a
                payment batch (§13).
              </DialogDescription>
            </DialogHeader>
            <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {financialObligations.map((o) => {
                const fid = o.financial.id ?? o.id;
                return (
                  <li
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate">
                      {humanize(o.type)} — {o.beneficiary.name}
                    </span>
                    <span className="flex items-center gap-2">
                      <MoneyText amount={o.financial.amount} currency={o.financial.currency} />
                      <StatusBadge status={routes[fid] ?? "BANK_LED"} compact />
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="rounded-lg border border-warning/40 bg-warning/10 px-3.5 py-2.5 text-xs leading-relaxed text-warning">
              Non-submittable package: SGTX assembles payable data only. Payment orders are created
              solely by the provider simulators (§13). No automatic failover (MVP-15).
            </p>
            <DialogFooter className="gap-2">
              <Button variant="outline" className="h-11" onClick={() => setConfirmOpen(false)}>
                Cancel
              </Button>
              <Button className="h-11" disabled={assemble.isPending} onClick={confirmAssemble}>
                {assemble.isPending ? "Assembling…" : "Confirm assembly"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </SectionCard>

      {/* 3 ── Provider simulator ─────────────────────────────────────────── */}
      {isSimulator ? (
        <SectionCard
          title="Provider simulator"
          description={
            portal === "ADM"
              ? "Platform-authority view over every provider batch (MVP-05 — providers own their orders)."
              : "Your route's handoffs. The simulator owns order creation, batch refs, instruction refs and statuses (MVP-05)."
          }
          contentClassName="space-y-5"
        >
          {handoffsForViewer.length === 0 ? (
            <EmptyState
              icon={RadioTower}
              title={`No ${portal === "PFI" ? "PSP-led" : "bank-led"} handoffs for you yet`}
              description="The payer opens handoffs from the payable group (§15.1); your batches appear here afterwards."
            />
          ) : (
            handoffsForViewer.map(({ handoff }) => (
              <div key={handoff.id} className="rounded-xl border border-border bg-card/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StatusBadge status={handoff.routeType} compact />
                    <span className="text-sm font-medium">{tenantName(handoff.providerTenantId)}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {handoff.providerRef ?? "awaiting provider ref"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={handoff.status} compact />
                    <TooltipProvider delayDuration={120}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex">
                            <Button
                              size="sm"
                              className="h-11"
                              disabled={simulate.isPending}
                              onClick={() => processBatch(handoff.id)}
                            >
                              <PlayCircle className="size-4" aria-hidden />
                              {handoff.externalOrders.length ? "Replay batch (idempotent)" : "Process batch"}
                            </Button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-72">
                          The provider simulator creates its own batch and instruction references. Replay
                          is idempotent — it returns the previously created orders, never duplicates (MVP-08).
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  </div>
                </div>

                {handoff.externalOrders.length === 0 ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    No orders yet — process the batch to create provider-owned payment orders.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {handoff.externalOrders.map((order) => {
                      const final = orderIsFinal(order);
                      return (
                        <li key={order.id} className="rounded-lg border border-border/70 bg-muted/30 p-3">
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
                                batch {order.providerBatchRef ?? "—"} ·{" "}
                                {order.nativeStatusLabel ?? humanize(order.nativeStatus)}
                              </p>
                            </div>
                            <StatusBadge status={order.nativeStatus} compact />
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            {final ? (
                              <TooltipProvider delayDuration={120}>
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span className="inline-flex">
                                      <Button size="sm" variant="outline" className="h-11" disabled>
                                        <ShieldCheck className="size-3.5" aria-hidden />
                                        Emit status
                                      </Button>
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent side="top" className="max-w-72">
                                    Final source status recorded (§25.11 6.7) — no status mutation after
                                    finality.
                                  </TooltipContent>
                                </Tooltip>
                              </TooltipProvider>
                            ) : (
                              <>
                                <div className="flex items-center gap-2">
                                  <Label htmlFor={`emit-${order.id}`} className="sr-only">
                                    Emit status for order {order.providerInstructionRef}
                                  </Label>
                                  <Select
                                    value={emitValue[order.id] ?? ""}
                                    onValueChange={(v) => setEmitValue((prev) => ({ ...prev, [order.id]: v }))}
                                  >
                                    <SelectTrigger
                                      id={`emit-${order.id}`}
                                      className="h-11 min-w-52"
                                      aria-label={`Emit status for ${order.providerInstructionRef ?? "order"}`}
                                    >
                                      <SelectValue placeholder="Select source status" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {NATIVE_STATUSES.map((s) => (
                                        <SelectItem key={s.value} value={s.value} className="min-h-10">
                                          {s.value}
                                          {s.final ? " (final)" : ""} — {s.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-11"
                                    disabled={emitStatus.isPending || !emitValue[order.id]}
                                    onClick={() => emit(order)}
                                  >
                                    <RadioTower className="size-3.5" aria-hidden />
                                    Emit
                                  </Button>
                                </div>
                              </>
                            )}
                            <Collapsible className="ml-auto">
                              <CollapsibleTrigger asChild>
                                <Button size="sm" variant="ghost" className="h-11 gap-1 text-xs">
                                  {order.statusEvents.length} status event
                                  {order.statusEvents.length === 1 ? "" : "s"}
                                  <ChevronDown className="size-3.5" aria-hidden />
                                </Button>
                              </CollapsibleTrigger>
                              <CollapsibleContent>
                                <div className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-border/70 bg-card/60 px-3 py-2.5">
                                  <Timeline
                                    events={order.statusEvents.map((ev) => ({
                                      at: ev.sourceEventTime ?? null,
                                      title: humanize(ev.nativeStatus),
                                      description: parseJson<{ note?: string } | null>(ev.payload, null)?.note ?? undefined,
                                      by: tenantName(handoff.providerTenantId),
                                    }))}
                                  />
                                </div>
                              </CollapsibleContent>
                            </Collapsible>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))
          )}

          {/* Batch result panel */}
          {simResult ? (
            <div className="rounded-xl border border-info/40 bg-info/10 p-4">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-info uppercase">
                Simulator batch result
              </p>
              <p className="mt-1.5 font-mono text-xs font-semibold">{simResult.batchRef}</p>
              <ul className="mt-2 space-y-1">
                {simResult.orders.map((o) => (
                  <li key={o.instructionRef} className="flex items-center gap-2 text-xs">
                    <span className="font-mono">{o.instructionRef}</span>
                    <StatusBadge status={o.initialStatus} compact />
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
                Idempotent replay (MVP-08): calling &quot;Process batch&quot; again returns these same
                orders — never a duplicate batch.
              </p>
            </div>
          ) : null}

          {/* Bank-only account report ingestion (§23.2 step 10) */}
          {portal === "BANK" ? (
            <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                Account report ingestion (§23.2 step 10)
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                Submit fictional account-statement lines. Matching is by EXACT provider instruction
                reference only — unmatched lines are quarantined as REVIEW_REQUIRED, never fuzzy-matched (MVP-07).
              </p>
              <div className="mt-3 grid gap-1.5">
                <Label htmlFor="account-report">Statement lines (JSON)</Label>
                <Textarea
                  id="account-report"
                  className="max-h-56 min-h-28 font-mono text-xs leading-relaxed"
                  spellCheck={false}
                  value={reportText}
                  onChange={(e) => setReportText(e.target.value)}
                />
              </div>
              <Button className="mt-3 h-11" disabled={ingest.isPending} onClick={ingestReport}>
                <ScrollText className="size-4" aria-hidden />
                {ingest.isPending ? "Ingesting…" : "Ingest account report"}
              </Button>

              {reportResult ? (
                <div className="mt-4 space-y-2">
                  <div className="rounded-lg border border-success/40 bg-success/10 px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                      <Check className="size-3.5" aria-hidden />
                      Matched by exact instruction reference ({reportResult.matched.length})
                    </p>
                    {reportResult.matched.length ? (
                      <p className="mt-1 font-mono text-[11px] text-foreground">{reportResult.matched.join(", ")}</p>
                    ) : (
                      <p className="mt-1 text-[11px] text-muted-foreground">None</p>
                    )}
                  </div>
                  <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-destructive">
                      <X className="size-3.5" aria-hidden />
                      Unmatched — REVIEW_REQUIRED ({reportResult.unmatched.length})
                    </p>
                    {reportResult.unmatched.length ? (
                      <>
                        <p className="mt-1 font-mono text-[11px] text-foreground">{reportResult.unmatched.join(", ")}</p>
                        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                          No exact instruction-reference match — quarantined for review. SGTX never
                          guesses a match (no fuzzy matching, MVP-07).
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-[11px] text-muted-foreground">None</p>
                    )}
                  </div>
                  {reportResult.summary ? (
                    <p className="text-[11px] leading-relaxed text-muted-foreground">{reportResult.summary}</p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </SectionCard>
      ) : null}

      {/* 4 ── Independent outcomes ───────────────────────────────────────── */}
      <SectionCard
        title="Independent outcomes"
        description="Each obligation keeps its own source-reported status — a batch is never settled as a whole (MVP-06)."
        contentClassName="space-y-4"
      >
        {mixedOutcomes ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 px-4 py-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
            <p className="text-xs leading-relaxed text-foreground">
              Mixed batch outcomes are preserved per obligation — the batch is never marked settled as a
              whole (MVP-06, §23.2 step 9).
            </p>
          </div>
        ) : null}
        <div className="grid gap-3 sm:grid-cols-2">
          {financialObligations.map((o) => (
            <div key={o.id} className="rounded-xl border border-border/70 bg-card/60 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{humanize(o.type)}</p>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                    Obligation
                  </span>
                  <StatusBadge status={o.status} compact />
                  <span className="text-[10px] font-medium tracking-wide text-muted-foreground uppercase">
                    Financial
                  </span>
                  <StatusBadge status={o.financial.status} compact />
                </div>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Payee {o.beneficiary.name} · <MoneyText amount={o.financial.amount} currency={o.financial.currency} />
              </p>
              {o.financial.payeeAccountMask ? (
                <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                  Account {o.financial.payeeAccountMask}
                </p>
              ) : null}
            </div>
          ))}
          {financialObligations.length === 0 ? (
            <div className="sm:col-span-2">
              <EmptyState
                icon={Banknote}
                title="No financial obligations"
                description="Non-financial obligations have no provider-routed settlement path."
              />
            </div>
          ) : null}
        </div>
      </SectionCard>

      {/* 5 ── Boundary footer ────────────────────────────────────────────── */}
      <p className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        SGTX assembles non-submittable payable data only. Payment orders are created solely by the
        provider simulators (§13). No automatic failover (MVP-15).
      </p>
    </div>
  );
}

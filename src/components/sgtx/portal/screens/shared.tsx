"use client";

import * as React from "react";
import { useQueries } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { useAppStore } from "@/store/app-store";
import {
  api,
  humanize,
  timeAgo,
  useAdvanceMilestone,
  useCases,
  useIssueDocument,
  useRunReconciliation,
  type CaseDoc,
  type CaseGraphData,
  type VesselPosition,
} from "@/hooks/use-sgtx";
import { SHIPMENT_MILESTONE_ORDER, canAdvanceMilestone } from "@/lib/sgtx/states";
import { DetailRow, EmptyState, SyntheticChip } from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════════════
   Provider portal screens — shared plumbing.
   Every screen reads its session from the app store, scopes queries by
   session.tenantId and links back into the case workspace via selectCase.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Shapes of GET /api/sgtx/cases rows (Prisma TradeCase + relations) ────── */

export interface PortalShipment {
  id: string;
  mode: string;
  vesselName: string | null;
  imo: string | null;
  mmsi: string | null;
  voyage: string | null;
  bookingRef: string | null;
  blRef: string | null;
  containerCount: number;
  containerType: string | null;
  portLoad: string | null;
  portDischarge: string | null;
  etd: string | null;
  eta: string | null;
  status: string;
  statusDetail: string | null;
  events: string | null;
}

export interface PortalObligation {
  id: string;
  type: string;
  description: string;
  status: string;
  dueDate: string | null;
  ownerTenantId?: string;
  beneficiaryTenantId?: string;
  financial: {
    amount: number;
    currency: string;
    status: string;
    payeeAccountMask: string | null;
    permittedRoutes: string;
  } | null;
}

export interface PortalCase {
  id: string;
  caseRef: string;
  ustn: string | null;
  commodity: string;
  status: string;
  phase: number;
  totalValue: number;
  currency: string;
  incoterm: string;
  updatedAt: string;
  buyer: { id: string; name: string; gtid: string } | null;
  seller: { id: string; name: string; gtid: string } | null;
  shipments: PortalShipment[];
  obligations: PortalObligation[];
  exceptions: { id: string; status: string; severity: string; category: string; title: string }[];
}

export interface ShipmentEvent {
  status: string;
  at: string;
  by?: string;
  note?: string;
}

/* ── Session ─────────────────────────────────────────────────────────────── */

/** Session guard for portal screens — the store is the source of truth. */
export function usePortalSession() {
  return useAppStore((s) => s.session);
}

/* ── Case link ───────────────────────────────────────────────────────────── */

/** Button that opens the governed case workspace via selectCase(caseId). */
export function CaseLinkButton({
  caseId,
  label = "Open case",
  size = "sm",
  variant = "outline",
  className,
}: {
  caseId: string;
  label?: string;
  size?: "sm" | "default" | "lg" | "icon";
  variant?: "default" | "outline" | "ghost" | "secondary" | "destructive" | "link";
  className?: string;
}) {
  const selectCase = useAppStore((s) => s.selectCase);
  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      className={cn("shrink-0", className)}
      onClick={() => selectCase(caseId)}
    >
      <ArrowRight className="size-3.5" aria-hidden />
      {label}
    </Button>
  );
}

/* ── Payload helpers ─────────────────────────────────────────────────────── */

/** Parse a document/evidence payload JSON string, never throwing. */
export function parsePayload(doc: { payload: string }): Record<string, unknown> {
  try {
    const parsed = JSON.parse(doc.payload);
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Latest non-superseded document of a type on a case graph (max version). */
export function LatestDocOfType(graph: CaseGraphData, type: string): CaseDoc | null {
  const docs = graph.case.documents.filter((d) => d.type === type);
  if (!docs.length) return null;
  const live = docs.filter((d) => d.status !== "SUPERSEDED");
  const pool = live.length ? live : docs;
  return pool.reduce((best, d) => (d.version > best.version ? d : best), pool[0]!);
}

/** Parse a shipment's immutable event trail (JSON string → events). */
export function parseEvents(events: string | null | undefined): ShipmentEvent[] {
  if (!events) return [];
  try {
    const parsed = JSON.parse(events);
    return Array.isArray(parsed) ? (parsed as ShipmentEvent[]) : [];
  } catch {
    return [];
  }
}

/** Tenant-id → display-name lookup built from a case graph's relations. */
export function tenantLabelMap(graph: CaseGraphData): Map<string, string> {
  const m = new Map<string, string>();
  for (const p of graph.case.parties) m.set(p.tenant.id, p.tenant.name);
  for (const e of graph.case.engagements) {
    m.set(e.provider.id, e.provider.name);
    m.set(e.customer.id, e.customer.name);
  }
  for (const o of graph.case.obligations) {
    m.set(o.owner.id, o.owner.name);
    m.set(o.beneficiary.id, o.beneficiary.name);
  }
  return m;
}

/* ── Formatting helpers ──────────────────────────────────────────────────── */

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

/** Live AIS rows carry `name`; synthetic rows carry `vesselName`. */
export function vesselLabel(v: VesselPosition): string {
  const rec = v as unknown as Record<string, unknown>;
  const live = typeof rec.name === "string" ? rec.name.trim() : "";
  if (live) return live;
  return v.vesselName?.trim() || `MMSI ${v.mmsi}`;
}

export function vesselHeading(v: VesselPosition): string {
  const rec = v as unknown as { headingDeg?: number | null };
  return typeof rec.headingDeg === "number" ? `${Math.round(rec.headingDeg)}°` : "—";
}

/* ── Data hooks ──────────────────────────────────────────────────────────── */

/** useCases, typed for the portal list shape. */
export function usePortalCases() {
  const session = usePortalSession();
  const query = useCases(session?.tenantId);
  const cases = React.useMemo(
    () => (query.data ?? []) as unknown as PortalCase[],
    [query.data],
  );
  return { ...query, cases, session };
}

/**
 * Case graphs for the tenant's first N cases (useCases → up to N × useCaseGraph).
 * Reuses the ["case", id, tenantId] query cache so mutations invalidate it.
 */
export function usePortalGraphs(limit = 3) {
  const { cases, isLoading: casesLoading, session } = usePortalCases();
  const tenantId = session?.tenantId;
  const caseIds = React.useMemo(
    () => cases.slice(0, limit).map((c) => c.id),
    [cases, limit],
  );
  const graphQueries = useQueries({
    queries: caseIds.map((caseId) => ({
      queryKey: ["case", caseId, tenantId],
      queryFn: () => api<CaseGraphData>(`/api/sgtx/cases/${caseId}?tenantId=${tenantId}`),
      enabled: !!tenantId,
      staleTime: 30_000,
    })),
  });
  const graphs = React.useMemo(
    () =>
      graphQueries
        .map((g) => g.data)
        .filter((g): g is CaseGraphData => !!g),
    [graphQueries],
  );
  const isLoading =
    casesLoading || (caseIds.length > 0 && graphQueries.some((g) => g.isLoading));
  return { graphs, isLoading, caseCount: cases.length, cases, session };
}

/* ── Issue-version → reconciliation chain (§9.2 + §10) ───────────────────── */

/** Issue-version mutation payload (feeds useIssueDocument). */
export type IssueVersionVars = {
  caseId: string;
  actorTenantId: string;
  type: string;
  payload: Record<string, unknown>;
  supersedesId?: string;
  nativeRef?: string;
  title?: string;
};

/**
 * Issue a new document version, then immediately run reconciliation.
 * Toasts both steps: issuance (with the new version) and the run result
 * (findings + exceptions closed by the correction).
 */
export function useIssueVersionAndReconcile() {
  const issue = useIssueDocument();
  const recon = useRunReconciliation();
  const run = (vars: IssueVersionVars, onDone?: () => void) => {
    issue.mutate(vars, {
      onSuccess: (res) => {
        const r = res as { version?: number } | null;
        toast.success(
          `${humanize(vars.type)} v${r?.version ?? 2} issued — supersession recorded (§9.2). Running reconciliation…`,
        );
        recon.mutate(
          { caseId: vars.caseId, actorTenantId: vars.actorTenantId },
          {
            onSuccess: (rres) => {
              const rr = rres as { findings?: unknown[]; exceptionsClosed?: number } | null;
              const findings = rr?.findings?.length ?? 0;
              const closed = rr?.exceptionsClosed ?? 0;
              toast.success(
                `Reconciliation finished — ${findings} finding(s), ${closed} exception(s) closed.`,
              );
              onDone?.();
            },
            onError: () => onDone?.(),
          },
        );
      },
    });
  };
  return { run, isPending: issue.isPending || recon.isPending };
}

/* ── Supersede-version dialog (LAB retest / QC corrective action) ────────── */

/**
 * Dialog for issuing a corrected document version prefilled from the current
 * document's payload. The JSON stays editable; supersedesId links v2 to v1
 * and reconciliation runs automatically after issuance.
 */
export function SupersedeVersionDialog({
  caseId,
  currentDoc,
  buildPayload,
  preview,
  triggerLabel,
  dialogTitle,
  dialogDescription,
  submitLabel = "Issue version & run reconciliation",
}: {
  caseId: string;
  currentDoc: CaseDoc;
  buildPayload: (parsed: Record<string, unknown>) => Record<string, unknown>;
  preview?: React.ReactNode;
  triggerLabel: string;
  dialogTitle: string;
  dialogDescription: string;
  submitLabel?: string;
}) {
  const session = usePortalSession();
  const [open, setOpen] = React.useState(false);
  const chain = useIssueVersionAndReconcile();
  const nextVersion = currentDoc.version + 1;
  const [text, setText] = React.useState(() =>
    JSON.stringify(buildPayload(parsePayload(currentDoc)), null, 2),
  );

  const submit = () => {
    if (!session) return;
    let payload: Record<string, unknown>;
    try {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("not an object");
      payload = parsed as Record<string, unknown>;
    } catch {
      toast.error("Payload is not valid JSON — fix it before issuing.");
      return;
    }
    chain.run(
      {
        caseId,
        actorTenantId: session.tenantId,
        type: currentDoc.type,
        payload,
        supersedesId: currentDoc.id,
        nativeRef: currentDoc.nativeRef ?? undefined,
        title: `${currentDoc.nativeRef ?? currentDoc.type} v${nextVersion} (synthetic)`,
      },
      () => setOpen(false),
    );
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" className="shrink-0">
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{dialogTitle}</DialogTitle>
          <DialogDescription>{dialogDescription}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 px-3.5 py-3">
            <DetailRow label="Supersedes" value={`${currentDoc.nativeRef ?? currentDoc.type} v${currentDoc.version}`} mono />
            <DetailRow label="New version" value={`v${nextVersion} (linked, immutable — §9.2)`} mono />
          </div>
          {preview}

          <div className="space-y-2">
            <Label htmlFor={`payload-${currentDoc.id}`}>
              Payload (JSON, prefilled from v{currentDoc.version})
            </Label>
            <Textarea
              id={`payload-${currentDoc.id}`}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={12}
              spellCheck={false}
              className="font-mono text-xs"
            />
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              The source owner owns the content — SGTX records the reference and
              links the version. The predecessor is retired, never edited.
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={submit} disabled={chain.isPending || !session}>
            {chain.isPending ? "Issuing…" : submitLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── Milestone advancer (§5.2.3 sequence + authority matrix) ─────────────── */

export const AIS_CORROBORATION_NOTE =
  "AIS position observed — provisional corroboration only (I-15). Carrier remains the authority.";

const SEQUENCE_LOCK_NOTE = "Milestones advance one step at a time (§5.2.3 sequence).";

/**
 * Select + confirm control for the next valid shipment milestone. Only
 * milestones the acting portal is authorized to confirm are selectable;
 * everything else is locked with the authority note.
 */
export function MilestoneAdvancer({
  caseId,
  shipmentId,
  currentStatus,
  allowed,
  lockNote = "Carrier authority required (§5.2.3)",
}: {
  caseId: string;
  shipmentId: string;
  currentStatus: string;
  allowed: string[];
  lockNote?: string;
}) {
  const session = usePortalSession();
  const advance = useAdvanceMilestone();
  const [milestone, setMilestone] = React.useState("");
  const [note, setNote] = React.useState("");

  const idx = SHIPMENT_MILESTONE_ORDER.indexOf(currentStatus);
  const future =
    idx >= 0
      ? SHIPMENT_MILESTONE_ORDER.slice(idx + 1).filter((m) => m !== "CANCELLED")
      : [];
  const next = future[0] ?? null;
  const chosen = milestone || next || "";
  const chosenIsNext = !!next && chosen === next;
  const chosenAuthorized = allowed.includes(chosen);
  const lockedReason = !chosen
    ? null
    : !chosenIsNext
      ? SEQUENCE_LOCK_NOTE
      : chosenAuthorized
        ? null
        : lockNote;
  const canSubmit =
    !!session && !!chosen && chosenIsNext && chosenAuthorized && !advance.isPending;

  const submit = () => {
    if (!session || !canSubmit) return;
    const finalNote =
      note.trim() || (chosen === "IN_TRANSIT" ? AIS_CORROBORATION_NOTE : undefined);
    advance.mutate(
      {
        caseId,
        actorTenantId: session.tenantId,
        shipmentId,
        milestone: chosen,
        note: finalNote,
      },
      {
        onSuccess: (res) => {
          const r = res as { obligationsReleased?: number } | null;
          const released = r?.obligationsReleased ?? 0;
          toast.success(
            `Milestone ${chosen} confirmed${released > 0 ? ` — ${released} obligation(s) released` : ""}.`,
          );
          setMilestone("");
          setNote("");
        },
      },
    );
  };

  if (!future.length) {
    return (
      <p className="text-xs text-muted-foreground">
        No further milestone — sequence complete for this shipment.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="min-w-0">
              <Select value={chosen} onValueChange={(v) => {
                setMilestone(v);
                if (v === "IN_TRANSIT" && !note.trim()) setNote(AIS_CORROBORATION_NOTE);
              }}>
                <SelectTrigger className="h-9 w-[200px]" aria-label="Next milestone">
                  <SelectValue placeholder="Select milestone" />
                </SelectTrigger>
                <SelectContent>
                  {future.map((m) => {
                    const sequenceOk = canAdvanceMilestone(currentStatus, m);
                    const authorityOk = allowed.includes(m);
                    const why = !sequenceOk ? SEQUENCE_LOCK_NOTE : lockNote;
                    return (
                      <SelectItem
                        key={m}
                        value={m}
                        disabled={!(sequenceOk && authorityOk)}
                        title={sequenceOk && authorityOk ? undefined : why}
                      >
                        {humanize(m)}
                        {sequenceOk && authorityOk ? "" : " — locked"}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          </TooltipTrigger>
          {lockedReason ? <TooltipContent>{lockedReason}</TooltipContent> : null}
        </Tooltip>
      </TooltipProvider>

      <Input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Optional note (recorded on the event trail)"
        aria-label="Milestone note"
        className="h-9 w-full sm:w-64"
      />

      <Button
        type="button"
        size="sm"
        onClick={submit}
        disabled={!canSubmit}
        className="shrink-0"
      >
        {advance.isPending ? "Confirming…" : "Confirm milestone"}
      </Button>
    </div>
  );
}

/* ── Screen chrome ───────────────────────────────────────────────────────── */

export function ScreenHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>
      <SyntheticChip />
    </header>
  );
}

export function ListSkeleton({
  rows = 3,
  height = "h-28",
  className,
}: {
  rows?: number;
  height?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3", className)}>
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className={cn(height, "rounded-xl")} />
      ))}
    </div>
  );
}

export function NoSessionState() {
  return (
    <EmptyState
      title="No active session"
      description="Pick a participant from the demo access screen to use this workspace."
    />
  );
}

export function ScrollList({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("max-h-96 space-y-3 overflow-y-auto pr-1", className)}>
      {children}
    </div>
  );
}

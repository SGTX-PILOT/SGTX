"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { Check, Info, Inbox, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { timeAgo } from "@/hooks/use-sgtx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

/* ═══════════════════════════════════════════════════════════════════════════
   SGTX UI kit — small, typed, premium building blocks shared by every screen.
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── Status tones ─────────────────────────────────────────────────────────── */

export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

const STATUS_TONES: Record<string, StatusTone> = {};
for (const s of [
  "ACTIVE", "ACCEPTED", "SETTLED_REPORTED", "PASS", "MATCHED", "COMPLETED",
  "SATISFIED_RECORDED", "ALLOW", "ACCEPTED_SCOPE", "SOURCE_CONFIRMED",
  "ACCEPTED_BY_AUTHORITY", "REPORT_ISSUED", "LICENSED_PSP_LED",
]) STATUS_TONES[s] = "success";
for (const s of [
  "PROPOSED", "PENDING", "PROCESSING", "DUE", "OPEN", "CONDITIONAL", "REVIEW_REQUIRED",
  "QUOTED", "INVITED", "ACKNOWLEDGED", "INVESTIGATING", "EVIDENCE_PENDING",
  "RESOLUTION_PROPOSED", "IN_PROGRESS", "SUBMITTED", "PAYABLE_DRAFT",
  "PAYABLE_VALIDATED", "READY_FOR_HANDOFF", "HANDOFF_OPENED", "READY_FOR_PROVIDER_HANDOFF",
]) STATUS_TONES[s] = "warning";
for (const s of [
  "REJECTED", "RETURNED", "DISPUTED", "EXCEPTION", "DENY", "CRITICAL", "UNKNOWN",
  "FAIL", "FAILED", "OUT_OF_LIMIT", "RECONCILIATION_REQUIRED",
]) STATUS_TONES[s] = "danger";
for (const s of [
  "IN_TRANSIT", "DELIVERED", "ISSUED", "SOURCE_STATUS_RECEIVED",
  "PROVIDER_REFERENCE_LINKED", "BOOKED", "LOADED", "DEPARTED", "ARRIVED",
  "CUSTOMS_IMPORT", "BANK_LED",
]) STATUS_TONES[s] = "info";
for (const s of [
  "DRAFT", "CLOSED", "SUPERSEDED", "CANCELLED", "WITHDRAWN", "WAIVED_BY_AUTHORITY",
  "CANCELLED_BY_AUTHORITY", "DECLINED", "NONE", "INITIATED", "MANUAL_EXTERNAL",
]) STATUS_TONES[s] = "neutral";

export function statusTone(status: string | null | undefined): StatusTone {
  if (!status) return "neutral";
  return STATUS_TONES[status.toUpperCase()] ?? "neutral";
}

const TONE_BADGE: Record<StatusTone, string> = {
  success: "border-success/30 bg-success/12 text-success",
  warning: "border-warning/35 bg-warning/12 text-warning",
  danger: "border-destructive/35 bg-destructive/12 text-destructive",
  info: "border-info/35 bg-info/12 text-info",
  neutral: "border-border bg-muted/70 text-muted-foreground",
};

/** Colored status pill with a live dot — the workhorse badge of the app. */
export function StatusBadge({
  status,
  compact = false,
  className,
}: {
  status: string | null | undefined;
  compact?: boolean;
  className?: string;
}) {
  const tone = statusTone(status);
  const label = (status ?? "—").replace(/[_-]+/g, " ");
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold tracking-wide uppercase",
        TONE_BADGE[tone],
        compact && "px-1.5 text-[10px] gap-1",
        className,
      )}
      title={label}
    >
      <span className="status-dot" data-tone={tone === "danger" ? "danger" : tone === "info" ? "info" : tone === "warning" ? "warning" : tone === "success" ? "success" : "neutral"} />
      {label}
    </span>
  );
}

/* ── Synthetic marker (Blueprint MVP-01) ──────────────────────────────────── */

export function SyntheticChip({ className }: { className?: string }) {
  return (
    <TooltipProvider delayDuration={120}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className={cn("synthetic-chip", className)} data-testid="synthetic-chip">
            <Info className="size-2.5" aria-hidden />
            Synthetic
          </span>
        </TooltipTrigger>
        <TooltipContent side="bottom">
          All records in this demo are fabricated (Blueprint MVP-01)
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

/* ── KPI card ─────────────────────────────────────────────────────────────── */

const KPI_TONE_TILE: Record<string, string> = {
  default: "bg-primary/10 text-primary",
  success: "bg-success/12 text-success",
  warning: "bg-warning/12 text-warning",
  destructive: "bg-destructive/12 text-destructive",
  info: "bg-info/12 text-info",
};

export function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: LucideIcon;
  tone?: "default" | "success" | "warning" | "destructive" | "info";
  className?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn("min-w-0", className)}
    >
      <Card className="card-hover h-full gap-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              {label}
            </p>
            <div className="mt-1 truncate font-display text-2xl leading-none font-bold text-foreground">
              {value}
            </div>
            {sub ? <p className="mt-1.5 text-xs text-muted-foreground">{sub}</p> : null}
          </div>
          {Icon ? (
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", KPI_TONE_TILE[tone])}>
              <Icon className="size-4.5" aria-hidden />
            </span>
          ) : null}
        </div>
      </Card>
    </motion.div>
  );
}

/* ── Section card ─────────────────────────────────────────────────────────── */

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: "easeOut" }}
      className={cn("min-w-0", className)}
    >
      <Card className="grid gap-0">
        <CardHeader className="gap-1.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <CardTitle className="text-base">{title}</CardTitle>
              {description ? (
                <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
              ) : null}
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </div>
        </CardHeader>
        <CardContent className={cn("min-w-0", contentClassName)}>{children}</CardContent>
      </Card>
    </motion.section>
  );
}

/* ── Empty state ──────────────────────────────────────────────────────────── */

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      <span className="grid size-10 place-items-center rounded-full bg-muted/70 text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

/* ── Phase indicator — the 10 canonical workflow phases (§4.1) ───────────── */

export const CANONICAL_PHASES = [
  "Initiate",
  "Agree",
  "Prepare",
  "Engage",
  "Test & Inspect",
  "Reconcile",
  "Execute",
  "Authorize",
  "Bank Processing",
  "Close",
] as const;

export function PhaseIndicator({ phase, className }: { phase: number; className?: string }) {
  const current = Math.min(Math.max(phase, 0), 9);
  return (
    <div
      className={cn("w-full min-w-0 overflow-x-auto", className)}
      aria-label={`Workflow phase ${current} of 9`}
    >
      <ol className="flex min-w-max items-center gap-1.5">
        {CANONICAL_PHASES.map((label, i) => {
          const done = i < current;
          const isCurrent = i === current;
          return (
            <li key={label} className="flex items-center gap-1.5">
              <span
                className={cn(
                  "grid size-5 shrink-0 place-items-center rounded-full border text-[10px] font-bold",
                  done && "border-primary/40 bg-primary/15 text-primary",
                  isCurrent &&
                    "border-transparent bg-primary text-primary-foreground shadow-[0_0_0_4px_color-mix(in_srgb,var(--primary)_18%,transparent)]",
                  !done && !isCurrent && "border-border bg-muted/60 text-muted-foreground",
                )}
                title={`Phase ${i}: ${label}`}
              >
                {done ? <Check className="size-3" aria-hidden /> : i}
              </span>
              <span
                className={cn(
                  "whitespace-nowrap text-[11px] leading-none",
                  isCurrent ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {label}
              </span>
              {i < CANONICAL_PHASES.length - 1 ? (
                <span
                  className={cn(
                    "mx-0.5 h-px w-5 rounded",
                    done ? "bg-primary/40" : "bg-border",
                  )}
                  aria-hidden
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ── Vertical timeline ────────────────────────────────────────────────────── */

export interface TimelineEvent {
  at: string | null | undefined;
  title: React.ReactNode;
  description?: React.ReactNode;
  by?: string | null;
  tone?: StatusTone;
}

export function Timeline({ events, className }: { events: TimelineEvent[]; className?: string }) {
  if (!events.length) {
    return <EmptyState title="No events yet" description="Activity will appear here as the trade progresses." />;
  }
  return (
    <ol className={cn("relative space-y-4 border-l border-border/70 pl-5", className)}>
      {events.map((e, i) => (
        <li key={i} className="relative">
          <span
            className="status-dot absolute top-1 -left-[26px] border border-background"
            data-tone={e.tone ?? "neutral"}
            aria-hidden
          />
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
            <p className="text-sm font-medium text-foreground">{e.title}</p>
            <span className="font-mono text-[11px] text-muted-foreground" title={e.at ?? undefined}>
              {timeAgo(e.at)}
            </span>
          </div>
          {e.description ? (
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{e.description}</p>
          ) : null}
          {e.by ? (
            <p className="mt-0.5 text-[11px] text-muted-foreground/80">by {e.by}</p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

/* ── Version badge ────────────────────────────────────────────────────────── */

export function VersionBadge({ version, superseded = false }: { version: number | string; superseded?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium",
        superseded
          ? "border-border bg-muted/50 text-muted-foreground line-through"
          : "border-border bg-muted/60 text-foreground",
      )}
    >
      v{version}
    </span>
  );
}

/* ── Money text ───────────────────────────────────────────────────────────── */

export function MoneyText({
  amount,
  currency,
  className,
}: {
  amount: number | null | undefined;
  currency?: string | null;
  className?: string;
}) {
  const value = amount ?? 0;
  let formatted: string;
  try {
    formatted = new Intl.NumberFormat("en-US", {
      style: currency ? "currency" : "decimal",
      currency: currency ?? "USD",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    formatted = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value);
  }
  return <span className={cn("font-mono text-inherit tabular-nums", className)}>{formatted}</span>;
}

/* ── Lightweight data table ───────────────────────────────────────────────── */

export interface LiteColumn<T> {
  key: string;
  header: React.ReactNode;
  render?: (row: T) => React.ReactNode;
  className?: string;
}

export function DataTableLite<T extends object>({
  columns,
  rows,
  onRowClick,
  emptyLabel = "No records",
  rowKey,
  className,
}: {
  columns: LiteColumn<T>[];
  rows: T[];
  onRowClick?: (row: T) => void;
  emptyLabel?: string;
  rowKey?: (row: T, index: number) => string;
  className?: string;
}) {
  return (
    <div className={cn("max-h-96 overflow-y-auto rounded-lg border", className)}>
      <Table className="w-full">
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow className="hover:bg-transparent">
            {columns.map((c) => (
              <TableHead key={c.key} className={cn("h-9 text-[11px] tracking-wide uppercase", c.className)}>
                {c.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="py-8 text-center text-xs text-muted-foreground">
                {emptyLabel}
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row, i) => (
              <TableRow
                key={rowKey ? rowKey(row, i) : ((row as unknown as { id?: string }).id ?? String(i))}
                className={cn(
                  "border-border/60 last:border-0",
                  onRowClick && "cursor-pointer hover:bg-muted/50",
                )}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
              >
                {columns.map((c) => (
                  <TableCell key={c.key} className="py-2.5 align-middle text-sm">
                    {c.render ? c.render(row) : (((row as unknown as Record<string, unknown>)[c.key] as React.ReactNode) ?? "—")}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

/* ── Detail row / stat mini / copyable mono text ──────────────────────────── */

export function DetailRow({
  label,
  value,
  mono = false,
  className,
}: {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 border-b border-border/60 py-2 last:border-0",
        className,
      )}
    >
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span className={cn("min-w-0 text-right text-sm text-foreground", mono && "font-mono text-xs")}>
        {value ?? "—"}
      </span>
    </div>
  );
}

export function StatMini({
  label,
  value,
  className,
}: {
  label: string;
  value: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 rounded-lg border bg-muted/30 px-3 py-2.5", className)}>
      <p className="text-[10px] font-medium tracking-[0.12em] text-muted-foreground uppercase">{label}</p>
      <p className="mt-0.5 truncate font-display text-lg leading-tight font-bold text-foreground">{value}</p>
    </div>
  );
}

export function CopyText({
  text,
  children,
  className,
  title = "Copy",
}: {
  text: string;
  children?: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const [copied, setCopied] = React.useState(false);
  return (
    <button
      type="button"
      title={title}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 text-left transition-colors hover:text-primary",
        className,
      )}
      onClick={async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          /* clipboard unavailable — non-fatal in the demo */
        }
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
      }}
    >
      {children}
      {copied ? <Check className="size-3 shrink-0 text-success" aria-hidden /> : null}
    </button>
  );
}

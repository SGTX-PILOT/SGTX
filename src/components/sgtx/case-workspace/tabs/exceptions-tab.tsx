"use client";

import * as React from "react";
import { AlertOctagon, BadgeCheck, Clock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { humanize, timeAgo, useExceptionAction } from "@/hooks/use-sgtx";
import {
  EmptyState,
  SectionCard,
  StatusBadge,
  Timeline,
} from "@/components/sgtx/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  exceptionActionsFor,
  parseJson,
  shortDateTime,
  tenantNameResolver,
  type CaseTabProps,
  type ExceptionAction,
  type ResolutionTrail,
} from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   ExceptionsTab — the separate exception state machine (§4.2). Forward-only
   transitions; the owner drives the case up to RESOLUTION_PROPOSED, only the
   contracting parties (buyer/seller) or the platform authority may accept or
   close. Every transition lands in the resolution trail + audit (MVP-11).
   ═══════════════════════════════════════════════════════════════════════════ */

const ACTION_LABELS: Record<ExceptionAction, string> = {
  OPEN: "Open",
  ACKNOWLEDGED: "Acknowledge",
  INVESTIGATING: "Start investigating",
  RESPONSE_RECEIVED: "Record response received",
  RESOLUTION_PROPOSED: "Propose resolution",
  ACCEPTED_BY_AUTHORITY: "Accept (authority)",
  CLOSED: "Close",
};

export function ExceptionsTab({ caseId, tenantId, session, graph }: CaseTabProps) {
  const c = graph.case;
  const tenantName = tenantNameResolver(c);
  const action = useExceptionAction();

  const [pendingAction, setPendingAction] = React.useState<{ exceptionId: string; action: ExceptionAction } | null>(null);
  const [note, setNote] = React.useState("");

  const isAuthority =
    session.portalType === "BUYER" || session.portalType === "SELLER" || session.portalType === "ADM";

  const openCount = c.exceptions.filter((e) => !["CLOSED", "ACCEPTED_BY_AUTHORITY"].includes(e.status)).length;

  const submitAction = (exceptionId: string, act: ExceptionAction) => {
    action.mutate(
      {
        caseId,
        actorTenantId: tenantId,
        exceptionId,
        action: act,
        note: note.trim() || undefined,
      },
      {
        onSuccess: () => {
          toast.success(
            `Exception transitioned to ${humanize(act)} — recorded in the resolution trail and audit (MVP-11).`,
          );
          setPendingAction(null);
          setNote("");
        },
        onError: () => {
          setPendingAction(null);
        },
      },
    );
  };

  return (
    <SectionCard
      title="Exceptions"
      description="A separate state machine (§4.2) — never one universal trade status. Forward-only; skipping ahead is allowed, going back never."
      action={
        <span className="text-xs font-medium text-muted-foreground">
          {openCount} open / {c.exceptions.length} total
        </span>
      }
      contentClassName="space-y-4"
    >
      {c.exceptions.length === 0 ? (
        <EmptyState
          icon={BadgeCheck}
          title="No exceptions"
          description="Reconciliation and gate checks found nothing to escalate."
        />
      ) : (
        c.exceptions.map((e) => {
          const owner = tenantName(e.ownerTenantId);
          const isOwner = e.ownerTenantId === tenantId;
          const actions = exceptionActionsFor(e.status, isOwner, isAuthority);
          const trail = parseJson<ResolutionTrail | null>(e.resolution, null);
          const isPendingHere = pendingAction?.exceptionId === e.id;
          const slaOverdue =
            e.slaDueAt != null && new Date(e.slaDueAt).getTime() < Date.now() && !["CLOSED", "ACCEPTED_BY_AUTHORITY"].includes(e.status);

          return (
            <div key={e.id} className="rounded-xl border border-border bg-card/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={e.severity} compact />
                <StatusBadge status={e.status} compact />
                <span className="rounded-full bg-muted/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  {humanize(e.category)}
                </span>
                <span
                  className={
                    "ml-auto inline-flex items-center gap-1 font-mono text-[11px] " +
                    (slaOverdue ? "font-semibold text-destructive" : "text-muted-foreground")
                  }
                >
                  <Clock className="size-3" aria-hidden />
                  SLA {shortDateTime(e.slaDueAt)}
                  {slaOverdue ? " — overdue" : ""}
                </span>
              </div>

              <h3 className="mt-2 text-sm font-semibold">{e.title}</h3>
              {e.detail ? (
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{e.detail}</p>
              ) : null}
              <p className="mt-2 text-[11px] text-muted-foreground">
                Owner <span className="font-medium text-foreground">{owner}</span> · opened {timeAgo(e.createdAt)}
              </p>

              {/* Authority-accepted resolution summary */}
              {e.status === "ACCEPTED_BY_AUTHORITY" && trail ? (
                <div className="mt-3 rounded-lg border border-success/40 bg-success/10 px-3 py-2.5">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-success">
                    <ShieldCheck className="size-3.5" aria-hidden />
                    Accepted by authority — {humanize(trail.outcome ?? "RESOLVED")}
                  </p>
                  {trail.note ? (
                    <p className="mt-1 text-xs leading-relaxed text-foreground">{trail.note}</p>
                  ) : null}
                  {trail.authority ? (
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Authority: {trail.authority} · {shortDateTime(trail.closedAt)}
                    </p>
                  ) : null}
                </div>
              ) : null}

              {/* Resolution trail */}
              {trail?.transitions?.length ? (
                <div className="mt-3 max-h-56 overflow-y-auto rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
                  <p className="mb-2 text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
                    Resolution trail
                  </p>
                  <Timeline
                    events={trail.transitions.map((t) => ({
                      at: t.at,
                      title: humanize(t.action),
                      description: t.note ?? undefined,
                      by: tenantName(t.by),
                    }))}
                  />
                </div>
              ) : null}

              {/* Role-scoped actions with optional note */}
              {actions.length > 0 ? (
                <div className="mt-3 border-t border-border/70 pt-3">
                  {isPendingHere && pendingAction ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={`note-${e.id}`} className="sr-only">
                        Optional note for {ACTION_LABELS[pendingAction.action]}
                      </label>
                      <Input
                        id={`note-${e.id}`}
                        className="h-11 min-w-56 flex-1"
                        placeholder={`Optional note — ${ACTION_LABELS[pendingAction.action]}`}
                        value={note}
                        onChange={(ev) => setNote(ev.target.value)}
                      />
                      <Button
                        className="h-11"
                        disabled={action.isPending}
                        onClick={() => submitAction(e.id, pendingAction.action)}
                      >
                        Confirm {humanize(pendingAction.action).toLowerCase()}
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-11"
                        onClick={() => {
                          setPendingAction(null);
                          setNote("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {actions.map((a) => (
                        <Button
                          key={a}
                          size="sm"
                          variant={a === "ACCEPTED_BY_AUTHORITY" || a === "CLOSED" ? "default" : "outline"}
                          className="h-11"
                          disabled={action.isPending}
                          onClick={() => {
                            setPendingAction({ exceptionId: e.id, action: a });
                            setNote("");
                          }}
                        >
                          {ACTION_LABELS[a]}
                        </Button>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    {isOwner
                      ? "You are the owner — drive the case up to RESOLUTION_PROPOSED."
                      : isAuthority
                        ? "You are an authorized party — acceptance and closure rest with the contracting parties or the platform authority (§4.2)."
                        : "Transitions are limited to the owner and authorized parties (§4.2)."}
                  </p>
                </div>
              ) : e.status !== "CLOSED" && e.status !== "ACCEPTED_BY_AUTHORITY" ? (
                <p className="mt-3 flex items-center gap-1.5 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
                  <AlertOctagon className="size-3.5" aria-hidden />
                  No transitions available for your role on this exception.
                </p>
              ) : null}
            </div>
          );
        })
      )}
    </SectionCard>
  );
}

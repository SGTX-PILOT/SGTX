"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import {
  Anchor,
  MapPin,
  Ship,
  Snowflake,
  Thermometer,
} from "lucide-react";
import { toast } from "sonner";
import { humanize, useAdvanceMilestone } from "@/hooks/use-sgtx";
import {
  DetailRow,
  EmptyState,
  SectionCard,
  StatusBadge,
  Timeline,
  statusTone,
} from "@/components/sgtx/ui-kit";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  canConfirmMilestone,
  milestoneAuthority,
  nextMilestones,
  parseJson,
  shortDate,
  tenantNameResolver,
  type CaseTabProps,
} from "../shared";

/* ═══════════════════════════════════════════════════════════════════════════
   LogisticsTab — the shipment milestone machine (§5.2.3). Milestones advance
   one step at a time and only the authority that OWNS the milestone may
   confirm it (AIS corroboration is provisional, I-15). The vessel card
   carries the commercial references; the chart mounts lazily client-side.
   ═══════════════════════════════════════════════════════════════════════════ */

const VesselMap = dynamic(() => import("@/components/sgtx/vessel-map"), {
  ssr: false,
  loading: () => <Skeleton className="h-[320px] w-full rounded-xl" />,
});

export function LogisticsTab({ caseId, tenantId, session, graph }: CaseTabProps) {
  const c = graph.case;
  const tenantName = tenantNameResolver(c);
  const advance = useAdvanceMilestone();

  const shipment = c.shipments[0];
  const shipmentEvents = shipment
    ? parseJson<{ status: string; at: string; note?: string; by?: string }[]>(shipment.events, [])
    : [];

  const party = c.parties.find((p) => p.tenant.id === tenantId);
  const participantRole = party?.participantRole ?? null;

  const [milestone, setMilestone] = React.useState<string>("");
  const [note, setNote] = React.useState<string>("");

  const options = shipment ? nextMilestones(shipment.status) : [];
  React.useEffect(() => {
    setMilestone(options[0] ?? "");
  }, [shipment?.status]);

  const selectedAuthority = milestone ? milestoneAuthority(milestone) : null;
  const mayConfirm = milestone ? canConfirmMilestone(milestone, session.portalType, participantRole) : false;

  const confirm = () => {
    if (!shipment || !milestone) return;
    advance.mutate(
      {
        caseId,
        actorTenantId: tenantId,
        shipmentId: shipment.id,
        milestone,
        note: note.trim() || undefined,
      },
      {
        onSuccess: (data) => {
          const res = data as { obligationsReleased?: number } | undefined;
          toast.success(
            milestone === "DELIVERED" && (res?.obligationsReleased ?? 0) > 0
              ? `Milestone ${humanize(milestone)} confirmed — ${res?.obligationsReleased} delivery-triggered obligation(s) fell due.`
              : `Milestone ${humanize(milestone)} confirmed — event appended to the immutable trail.`,
          );
          setNote("");
        },
      },
    );
  };

  if (!shipment) {
    return (
      <EmptyState
        icon={Ship}
        title="No shipment context yet"
        description="The shipment, its milestones and the vessel chart appear once booking is recorded on the case."
      />
    );
  }

  const showMap = shipment.status === "IN_TRANSIT" || Boolean(shipment.vesselName);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* ── Milestones + advance control ─────────────────────────────────── */}
      <div className="min-w-0 space-y-6">
        <SectionCard
          title="Milestone machine"
          description={`Current status: ${humanize(shipment.status)} — milestones advance one step at a time (§5.2.3).`}
          contentClassName="space-y-4"
        >
          <div className="max-h-96 overflow-y-auto pr-1">
            {shipmentEvents.length === 0 ? (
              <EmptyState title="No milestone events yet" description="Confirmed milestones append here as an immutable trail." />
            ) : (
              <Timeline
                events={shipmentEvents.map((ev) => ({
                  at: ev.at,
                  title: humanize(ev.status),
                  description: ev.note,
                  by: ev.by === "AIS-CORROBORATION" ? "AIS corroboration (I-15, provisional)" : tenantName(ev.by),
                  tone: statusTone(ev.status),
                }))}
              />
            )}
          </div>

          <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-muted-foreground uppercase">
              Advance milestone
            </p>
            {options.length === 0 ? (
              <p className="mt-2 text-xs text-muted-foreground">
                The shipment reached a terminal status — no further milestones can be confirmed.
              </p>
            ) : (
              <>
                <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <div className="grid gap-1.5">
                    <Label htmlFor="milestone-select">Next milestone</Label>
                    <Select value={milestone} onValueChange={setMilestone}>
                      <SelectTrigger id="milestone-select" className="h-11 w-full" aria-label="Next milestone">
                        <SelectValue placeholder="Select milestone" />
                      </SelectTrigger>
                      <SelectContent>
                        {options.map((m) => (
                          <SelectItem key={m} value={m} className="min-h-10">
                            {humanize(m)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid gap-1.5">
                    <Label htmlFor="milestone-note">Note (optional)</Label>
                    <Input
                      id="milestone-note"
                      className="h-11"
                      placeholder="e.g. gate-in confirmed at Damietta"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </div>
                </div>
                <div className="mt-3">
                  {mayConfirm ? (
                    <Button className="h-11" disabled={advance.isPending || !milestone} onClick={confirm}>
                      {advance.isPending ? "Confirming…" : `Confirm ${humanize(milestone || "milestone")}`}
                    </Button>
                  ) : (
                    <TooltipProvider delayDuration={120}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>
                            <Button className="h-11" disabled>
                              Confirm {humanize(milestone || "milestone")}
                            </Button>
                          </span>
                        </TooltipTrigger>
                        <TooltipContent side="top" className="max-w-72">
                          {selectedAuthority
                            ? `Milestone ${milestone} may only be confirmed by ${selectedAuthority.label} (§5.2.3 authority matrix). Your portal: ${session.portalType}${participantRole ? ` (case role ${participantRole})` : ""}.`
                            : "Select a milestone first."}
                        </TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </div>
              </>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Vessel & booking"
          description={`${shipment.vesselName ?? "Vessel"} · ${humanize(shipment.mode)}`}
        >
          <div className="space-y-0.5">
            <DetailRow label="Vessel" value={shipment.vesselName ?? "—"} />
            <DetailRow label="IMO / MMSI" value={`${shipment.imo ?? "—"} · ${shipment.mmsi ?? "—"}`} mono />
            <DetailRow label="Voyage" value={shipment.voyage ?? "—"} mono />
            <DetailRow label="Booking ref" value={shipment.bookingRef ?? "—"} mono />
            <DetailRow label="B/L ref" value={shipment.blRef ?? "—"} mono />
            <DetailRow label="Containers" value={`${shipment.containerCount} × ${shipment.containerType ?? "—"}`} />
            <DetailRow
              label="Reefer set point"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <Snowflake className="size-3.5 text-info" aria-hidden />
                  {c.temperatureC != null ? `${c.temperatureC} °C` : "—"}
                </span>
              }
            />
            <DetailRow
              label="Ports"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-3.5 text-muted-foreground" aria-hidden />
                  {shipment.portLoad ?? "—"} → {shipment.portDischarge ?? "—"}
                </span>
              }
            />
            <DetailRow
              label="ETD / ETA"
              value={
                <span className="inline-flex items-center gap-1.5">
                  <Thermometer className="size-3.5 text-muted-foreground" aria-hidden />
                  {shortDate(shipment.etd)} → {shortDate(shipment.eta)}
                </span>
              }
            />
            <DetailRow label="Status" value={<StatusBadge status={shipment.status} compact />} />
          </div>
          {shipment.statusDetail ? (
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{shipment.statusDetail}</p>
          ) : null}
        </SectionCard>
      </div>

      {/* ── Chart ────────────────────────────────────────────────────────── */}
      <div className="min-w-0 space-y-6">
        <SectionCard
          title="Vessel chart"
          description="Live AIS overlay where available; the carrier remains the milestone authority (I-15)."
        >
          {showMap ? (
            <VesselMap height="320px" showSyntheticTrack />
          ) : (
            <EmptyState
              icon={Anchor}
              title="No vessel to chart"
              description="The chart mounts once the shipment references a vessel."
            />
          )}
        </SectionCard>
      </div>
    </div>
  );
}

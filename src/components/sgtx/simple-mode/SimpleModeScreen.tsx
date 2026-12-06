"use client";

// ═════════════════════════════════════════════════════════════════════════════════════
// SIMPLE MODE — Workspace Screen (manual execution, automated workflow steps)
// ═════════════════════════════════════════════════════════════════════════════════════
//
// The interim mode until all government / customs / carrier / bank APIs are
// connected. Every artefact is uploaded manually by the responsible party:
//   • Exporter           → commercial invoice + packing list
//   • Customs Broker/LSP → ALL customs documents (export + import + duties)
//   • Trucking/LSP       → pickup / port arrival / delivery confirmations + CMR/POD
//   • Logistics Provider → Bill of Lading / AWB for the main carriage
//   • Importer           → payment proof
// The workflow itself (sequencing, gating, auto-advance, notifications, audit
// trail) is automated by the SGTX engine — this screen makes that visible.

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession, fetchWithAuth, setSession } from "@/lib/cockpit/session";
import { CockpitShell } from "@/components/cockpit/CockpitShell";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  ArrowLeft, CheckCircle2, Circle, Clock, FileText, FileUp, Upload, UserCheck,
  Truck, Ship, Landmark, Receipt, PackageCheck, Play, Users, Zap, Hand,
  Download, Info, ShieldCheck, PenLine, Repeat2, ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

// ── Types mirroring the API state ───────────────────────────────────────────────────

interface SimpleDoc {
  docType: string; docLabel: string; documentNumber: string | null;
  fileName: string | null; fileSizeKb: number | null; fileSha256: string | null;
  eventId: string; uploadedBy: string | null; uploadedAt: string; note: string | null; stored: boolean;
}
interface SimpleStep {
  seq: number; stepKey: string; title: string; description: string;
  category: string; responsibleRole: string; responsibleLabel: string; responsibleGtid: string | null;
  requiredDocTypes: string[]; optionalDocTypes: string[]; uploadedDocTypes: string[]; missingDocTypes: string[];
  documents: SimpleDoc[]; status: string; isCurrent: boolean; canAct: boolean;
  completedAt: string | null; completedVia: string | null;
}
interface SimpleEvent {
  id: string; stepKey: string | null; seq: number | null; action: string;
  actorGtid: string | null; actorRole: string | null; docType: string | null; docLabel: string | null;
  documentNumber: string | null; fileName: string | null; fileSizeKb: number | null;
  note: string | null; createdAt: string;
}
interface SimpleState {
  workflow: {
    ustn: string; mode: string; status: string; currentStepSeq: number;
    completedSteps: number; totalSteps: number; progressPct: number;
    createdAt: string; completedAt: string | null;
  };
  trade: any;
  parties: {
    exporter: { gtid: string; legalName: string } | null;
    importer: { gtid: string; legalName: string } | null;
    broker: { gtid: string; legalName: string } | null;
    logistics: { gtid: string; legalName: string } | null;
    trucking: { gtid: string; legalName: string } | null;
  };
  actor: {
    gtid: string | null; role: string | null; isTradeParty: boolean;
    pendingAction: { stepKey: string; title: string; kind: "CONFIRM" | "UPLOAD"; missingDocTypes: string[] } | null;
  };
  steps: SimpleStep[];
  events: SimpleEvent[];
}

const DOC_LABELS: Record<string, string> = {
  COMMERCIAL_INVOICE: "Commercial Invoice",
  PACKING_LIST: "Packing List",
  CERTIFICATE_ORIGIN: "Certificate of Origin",
  EXPORT_CUSTOMS_DECLARATION: "Export Customs Declaration",
  EXPORT_PERMIT: "Export Permit / License",
  CMR_ROAD_NOTE: "CMR / Road Waybill",
  WAREHOUSE_RECEIPT: "Warehouse / Gate-in Receipt",
  BILL_LADING: "Bill of Lading",
  AWB_AIR_WAYBILL: "Air Waybill",
  RAIL_CONSIGNMENT_NOTE: "Rail Consignment Note (CIM/SMGS)",
  BOOKING_CONFIRMATION: "Booking Confirmation",
  IMPORT_CUSTOMS_DECLARATION: "Import Customs Declaration",
  DUTY_TAX_RECEIPT: "Duty & Tax Receipt",
  PROOF_OF_DELIVERY: "Proof of Delivery (POD)",
  PAYMENT_PROOF: "Payment Proof",
};

// ── Requirement-slot helpers (mirror of definition.ts semantics) ────────────────────
// A required-doc slot is either a single docType key or a "|"-joined union
// group ("BILL_LADING|AWB_AIR_WAYBILL|…") meaning any ONE member satisfies
// the slot (used for MULTIMODAL main carriage).

function slotLabel(slot: string): string {
  if (slot.includes("|")) return slot.split("|").map((d) => DOC_LABELS[d] || d).join(" or ");
  return DOC_LABELS[slot] || slot;
}

function slotUploaded(slot: string, uploaded: string[]): boolean {
  return slot.split("|").some((d) => uploaded.includes(d));
}

function expandSlots(slots: string[]): string[] {
  return [...new Set(slots.flatMap((s) => s.split("|")))];
}

const CATEGORY_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  INIT: Zap, DOCUMENTS: FileText, CUSTOMS: Landmark, TRANSPORT: Truck, PAYMENT: Receipt, CLOSURE: ShieldCheck,
};

// Demo parties for the quick switcher (dev / demo sessions only).
const DEMO_PARTIES = [
  { portalId: "trader-seller", label: "Exporter", sub: "Strawberry Export Co." },
  { portalId: "cbr", label: "Customs Broker", sub: "Pyramid Customs Brokers" },
  { portalId: "lsp", label: "Logistics / Trucking", sub: "Delta Freight & Forwarding" },
  { portalId: "trader-buyer", label: "Importer", sub: "European Importer GmbH" },
];

// ── Screen ──────────────────────────────────────────────────────────────────────────

export function SimpleModeScreen({ ustn }: { ustn: string }) {
  const { payload, ready } = useSession();
  const qc = useQueryClient();
  const tenantGtid = payload?.tenantGtid || null;
  const isDemoSession = !!payload?.scope?.includes?.("demo") || process.env.NODE_ENV !== "production";
  const [switchingParty, setSwitchingParty] = useState<string | null>(null);

  const stateQ = useQuery<{ state?: SimpleState; error?: string; message?: string }>({
    queryKey: ["simple-mode-state", ustn, tenantGtid],
    queryFn: async () => {
      const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(ustn)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { error: data?.error || `HTTP ${res.status}`, message: data?.message };
      return { state: data as SimpleState };
    },
    enabled: ready && !!tenantGtid,
    retry: false,
    refetchInterval: 20_000,
  });

  const state = stateQ.data?.state ?? null;
  const notStarted = stateQ.data?.error === "WORKFLOW_NOT_FOUND";

  // ── Mutations ────────────────────────────────────────────────────────────────────

  const startMut = useQueryLikeMutation(async () => {
    const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    return res;
  });

  async function handleStart() {
    const r = await startMut.mutate();
    if (r?.ok) {
      toast.success("Simple Mode started", { description: "The 10-step manual workflow is now live." });
      qc.invalidateQueries({ queryKey: ["simple-mode-state", ustn] });
    } else {
      toast.error("Could not start Simple Mode", { description: r?.message || "Try again." });
    }
  }

  async function switchDemoParty(portalId: string) {
    setSwitchingParty(portalId);
    try {
      const res = await fetch("/api/v1/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ portal_id: portalId }),
      });
      const data = await res.json();
      if (!res.ok || !data.session_token) throw new Error(data?.error || `HTTP ${res.status}`);
      setSession(data.session_token, Math.floor(((data.expires_at || Date.now() + 3600_000) - Date.now()) / 1000));
      await qc.invalidateQueries();
      toast.success("Switched party", { description: `Now acting as ${DEMO_PARTIES.find((p) => p.portalId === portalId)?.label}.` });
    } catch (e: any) {
      toast.error("Party switch failed", { description: e?.message });
    } finally {
      setSwitchingParty(null);
    }
  }

  // ── Loading / auth gates ─────────────────────────────────────────────────────────

  if (!ready) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">Loading session…</div>;
  }
  if (!payload || !tenantGtid) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Card className="p-8 max-w-md text-center space-y-3">
          <p className="text-sm text-muted-foreground">Sign in to open the Simple Mode workspace.</p>
          <Button asChild><Link href={`/login?next=${encodeURIComponent(`/trades/${ustn}/simple-mode`)}`}>Sign in</Link></Button>
        </Card>
      </div>
    );
  }

  return (
    <CockpitShell roleLabel={payload.role}>
      <div className="space-y-6">
        {/* ── Header ── */}
        <header className="space-y-3">
          <div className="flex items-center gap-2 text-sm">
            <Link href={`/trades/${encodeURIComponent(ustn)}`} className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground transition min-h-[36px]">
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" /> Back to trade workspace
            </Link>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white gap-1">
              <Hand className="w-3 h-3" aria-hidden="true" /> SIMPLE MODE
            </Badge>
            <span className="font-mono text-sm text-muted-foreground">{ustn}</span>
            {state?.workflow.status === "COMPLETED" && (
              <Badge className="bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 hover:bg-emerald-500/15">Completed</Badge>
            )}
            {state?.workflow.status === "ACTIVE" && (
              <Badge variant="outline" className="gap-1"><Clock className="w-3 h-3" aria-hidden="true" /> Step {state.workflow.currentStepSeq}/10 open</Badge>
            )}
          </div>
          {state?.trade && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-medium">{state.trade.commodity}</span>
              <span className="text-muted-foreground">{state.trade.originCountry || state.trade.originPort} → {state.trade.destCountry || state.trade.destPort}</span>
              <Badge variant="secondary">{state.trade.incoterm}</Badge>
              <span className="text-muted-foreground">{state.trade.tradeValueUsd?.toLocaleString()} {state.trade.currency}</span>
            </div>
          )}
          {state && (
            <div className="space-y-1.5">
              <Progress value={state.workflow.progressPct} className="h-2" aria-label="Workflow progress" />
              <p className="text-xs text-muted-foreground">
                {state.workflow.completedSteps}/{state.workflow.totalSteps} steps complete · workflow orchestration automated by SGTX
              </p>
            </div>
          )}
        </header>

        {/* ── Mode explainer ── */}
        <Card className="p-4 border-emerald-500/25 bg-emerald-500/[0.04]">
          <div className="flex gap-3">
            <Info className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <div className="text-sm space-y-1">
              <p className="font-medium">Manual execution — automated workflow</p>
              <p className="text-muted-foreground">
                Until the customs, carrier and bank APIs are connected, every document is uploaded manually by its
                responsible party: the <strong>exporter</strong> uploads the invoice, the <strong>customs broker (or
                logistics provider)</strong> uploads all customs documents, the <strong>trucking company (or logistics
                provider)</strong> runs the road legs, and the <strong>importer</strong> confirms payment. SGTX automates
                the workflow itself — step order, gating, auto-advance, notifications and the audit trail.
              </p>
            </div>
          </div>
        </Card>

        {/* ── Demo party switcher (dev / demo sessions) ── */}
        {isDemoSession && (
          <Card className="p-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground inline-flex items-center gap-1.5 me-1">
                <Repeat2 className="w-3.5 h-3.5" aria-hidden="true" /> Act as party:
              </span>
              {DEMO_PARTIES.map((p) => {
                // Boolean(...) — the `state &&` guards otherwise leak `null | undefined` into `active`,
                // which is not a valid `aria-pressed` value.
                const active = Boolean(
                  (p.portalId === "trader-seller" && state && tenantGtid === state.parties.exporter?.gtid) ||
                  (p.portalId === "trader-buyer" && state && tenantGtid === state.parties.importer?.gtid) ||
                  (p.portalId === "cbr" && state && tenantGtid === state.parties.broker?.gtid) ||
                  (p.portalId === "lsp" && state && (tenantGtid === state.parties.logistics?.gtid || tenantGtid === state.parties.trucking?.gtid))
                );
                return (
                  <Button
                    key={p.portalId}
                    size="sm"
                    variant={active ? "default" : "outline"}
                    disabled={!!switchingParty}
                    onClick={() => switchDemoParty(p.portalId)}
                    className="h-8 text-xs"
                    aria-pressed={active}
                  >
                    {switchingParty === p.portalId ? "Switching…" : p.label}
                    {active && <span className="ms-1 w-1.5 h-1.5 rounded-full bg-current inline-block" aria-hidden="true" />}
                  </Button>
                );
              })}
            </div>
          </Card>
        )}

        {/* ── Not started ── */}
        {notStarted && (
          <Card className="p-6 max-w-xl space-y-4">
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold">Start Simple Mode for this trade</h2>
              <p className="text-sm text-muted-foreground">
                This will create the 10-step manual execution workflow: invoice (exporter) → export customs (broker) →
                pickup & port (trucking) → main carriage document (logistics — B/L, AWB, CMR or rail note per shipping
                mode) → import customs (broker) → delivery (trucking) → payment (importer) → close (SGTX).
              </p>
            </div>
            <ol className="text-sm text-muted-foreground space-y-1 list-decimal list-inside">
              <li>The exporter is asked (Smart Inbox) to upload the commercial invoice + packing list.</li>
              <li>The buyer or seller assigns the customs broker and the logistics / trucking provider.</li>
              <li>Each completed upload auto-advances the workflow and notifies the next party.</li>
            </ol>
            <Button onClick={handleStart} disabled={startMut.pending}>
              <Play className="w-4 h-4 me-1.5" aria-hidden="true" />
              {startMut.pending ? "Starting…" : "Start Simple Mode"}
            </Button>
            {startMut.error && <p className="text-sm text-destructive">{startMut.error}</p>}
          </Card>
        )}

        {/* ── Error (other than not-started) ── */}
        {stateQ.data?.error && !notStarted && (
          <Card className="p-6 space-y-2">
            <p className="font-medium text-destructive">{stateQ.data.error}</p>
            <p className="text-sm text-muted-foreground">{stateQ.data.message}</p>
          </Card>
        )}

        {/* ── Main workspace ── */}
        {state && (
          <>
            <MyActionCard state={state} />
            <PartiesRow state={state} />
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start min-w-0">
              <section className="lg:col-span-2 space-y-3 min-w-0" aria-label="Workflow steps">
                {state.steps.map((step) => (
                  <StepCard key={step.stepKey} step={step} ustn={ustn} />
                ))}
              </section>
              <EventsFeed events={state.events} ustn={ustn} />
            </div>
          </>
        )}
      </div>
    </CockpitShell>
  );
}

// ── My pending action ───────────────────────────────────────────────────────────────

function MyActionCard({ state }: { state: SimpleState }) {
  const pending = state.actor.pendingAction;
  if (!pending) return null;
  const step = state.steps.find((s) => s.stepKey === pending.stepKey);
  if (!step) return null;
  return (
    <Card className="p-4 border-primary/40 bg-primary/[0.05]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full bg-primary/15 flex items-center justify-center shrink-0">
            <UserCheck className="w-4.5 h-4.5 text-primary" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-primary">Your action — step {step.seq}/10</p>
            <p className="text-sm font-medium">{step.title}</p>
            {pending.kind === "UPLOAD" && pending.missingDocTypes.length > 0 && (
              <p className="text-xs text-muted-foreground mt-0.5">
                Still required: {pending.missingDocTypes.map((d) => slotLabel(d)).join(", ")}
              </p>
            )}
          </div>
        </div>
        <a
          href={`#step-${step.stepKey}`}
          className="text-sm inline-flex items-center gap-1 text-primary hover:underline min-h-[36px]"
        >
          Go to step <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </div>
    </Card>
  );
}

// ── Parties row + assignment ────────────────────────────────────────────────────────

function PartiesRow({ state }: { state: SimpleState }) {
  const qc = useQueryClient();
  const { payload } = useSession();
  const tenantGtid = payload?.tenantGtid || null;
  const canAssign = state.actor.isTradeParty;
  const [busy, setBusy] = useState(false);

  const candidatesQ = useQuery<{ brokers?: any[]; logisticsProviders?: any[] }>({
    queryKey: ["simple-mode-candidates", state.workflow.ustn],
    queryFn: async () => {
      const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(state.workflow.ustn)}/assign`);
      if (!res.ok) return {};
      return res.json();
    },
    enabled: canAssign,
    staleTime: 60_000,
  });

  async function assign(field: "brokerGtid" | "logisticsGtid" | "truckingGtid", gtid: string | null) {
    setBusy(true);
    try {
      const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(state.workflow.ustn)}/assign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ field, gtid }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Assignment failed", { description: data?.message || `HTTP ${res.status}` });
        return;
      }
      toast.success(gtid ? "Party assigned" : "Party unassigned");
      qc.invalidateQueries({ queryKey: ["simple-mode-state", state.workflow.ustn] });
    } finally {
      setBusy(false);
    }
  }

  const cards: { key: string; label: string; icon: React.ComponentType<{ className?: string }>; party: { gtid: string; legalName: string } | null; field?: "brokerGtid" | "logisticsGtid" | "truckingGtid"; hint?: string }[] = [
    { key: "exporter", label: "Exporter (invoice)", icon: FileText, party: state.parties.exporter },
    { key: "broker", label: "Customs Broker (customs docs)", icon: Landmark, party: state.parties.broker, field: "brokerGtid", hint: "Uploads all customs documents" },
    { key: "logistics", label: "Logistics Provider (main carriage)", icon: Ship, party: state.parties.logistics, field: "logisticsGtid", hint: "Fallback for broker + trucking" },
    { key: "trucking", label: "Trucking (road legs)", icon: Truck, party: state.parties.trucking, field: "truckingGtid", hint: "Falls back to logistics provider" },
    { key: "importer", label: "Importer (payment)", icon: Receipt, party: state.parties.importer },
  ];

  return (
    <section aria-label="Execution parties" className="space-y-2">
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide inline-flex items-center gap-1.5">
        <Users className="w-3.5 h-3.5" aria-hidden="true" /> Execution parties
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
        {cards.map((c) => {
          const Icon = c.icon;
          const isMe = c.party && c.party.gtid === tenantGtid;
          return (
            <Card key={c.key} className={cn("p-3 space-y-1.5", isMe && "border-primary/50")}>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate font-medium">{c.label}</span>
              </div>
              {c.party ? (
                <p className="text-sm font-medium truncate" title={c.party.legalName}>
                  {c.party.legalName}
                  {isMe && <span className="text-primary"> · you</span>}
                </p>
              ) : c.field && canAssign ? (
                <AssignSelect
                  field={c.field}
                  brokers={candidatesQ.data?.brokers || []}
                  lsps={candidatesQ.data?.logisticsProviders || []}
                  busy={busy}
                  onAssign={assign}
                />
              ) : (
                <p className="text-sm text-muted-foreground">
                  {c.field === "truckingGtid" ? "Via logistics provider" : c.hint || "Not assigned"}
                </p>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

function AssignSelect({
  field, brokers, lsps, busy, onAssign,
}: {
  field: "brokerGtid" | "logisticsGtid" | "truckingGtid";
  brokers: any[]; lsps: any[]; busy: boolean;
  onAssign: (field: "brokerGtid" | "logisticsGtid" | "truckingGtid", gtid: string | null) => void;
}) {
  const options = field === "brokerGtid" ? brokers : lsps;
  return (
    <Select disabled={busy} onValueChange={(v) => onAssign(field, v === "__none" ? null : v)}>
      <SelectTrigger className="h-8 text-xs w-full" aria-label={`Assign ${field}`}>
        <SelectValue placeholder={options.length ? "Assign…" : "No candidates"} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="__none" className="text-xs">— none —</SelectItem>
        {options.map((o: any) => (
          <SelectItem key={o.gtid} value={o.gtid} className="text-xs">
            {o.legalName} · {o.country} (trust {o.trustScore})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ── Step card ───────────────────────────────────────────────────────────────────────

function StepCard({ step, ustn }: { step: SimpleStep; ustn: string }) {
  const Icon = CATEGORY_ICON[step.category] ?? Circle;
  const done = step.status === "COMPLETED";
  const isPlatform = step.responsibleRole === "PLATFORM";

  return (
    <Card
      id={`step-${step.stepKey}`}
      className={cn(
        "p-0 overflow-hidden transition",
        step.isCurrent && "border-primary/50 shadow-sm",
        !step.isCurrent && !done && "opacity-75",
      )}
    >
      <div className="flex gap-0">
        {/* Rail */}
        <div className={cn("flex flex-col items-center ps-4 pe-3 py-4 border-e", step.isCurrent ? "bg-primary/[0.04] border-primary/20" : "bg-muted/30 border-border")}>
          {done ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-500" aria-hidden="true" />
          ) : step.isCurrent ? (
            <span className="relative flex h-5 w-5 items-center justify-center">
              <span className="absolute inline-flex h-full w-full rounded-full bg-primary/30 animate-ping" aria-hidden="true" />
              <span className="relative inline-flex h-5 w-5 rounded-full bg-primary text-primary-foreground text-[10px] font-bold items-center justify-center">{step.seq}</span>
            </span>
          ) : (
            <span className="inline-flex h-5 w-5 rounded-full border border-muted-foreground/40 text-muted-foreground text-[10px] font-bold items-center justify-center">{step.seq}</span>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 p-4 space-y-3 min-w-0">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Icon className="w-4 h-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <h3 className="text-sm font-semibold leading-tight">{step.title}</h3>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {done && step.completedVia && (
                <Badge variant="outline" className="text-[10px] gap-1">
                  {step.completedVia === "AUTO" ? <Zap className="w-3 h-3" aria-hidden="true" /> : step.completedVia === "CONFIRM" ? <PenLine className="w-3 h-3" aria-hidden="true" /> : <Upload className="w-3 h-3" aria-hidden="true" />}
                  {step.completedVia === "AUTO" ? "auto" : step.completedVia === "CONFIRM" ? "confirmed" : "uploads"}
                </Badge>
              )}
              <Badge variant={done ? "secondary" : step.isCurrent ? "default" : "outline"} className="text-[10px]">
                {done ? "done" : step.isCurrent ? "current" : "locked"}
              </Badge>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">{step.description}</p>

          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline" className="text-[10px] font-normal">
              {isPlatform ? "SGTX (automated)" : step.responsibleLabel}
            </Badge>
            {!isPlatform && !step.responsibleGtid && (
              <Badge variant="outline" className="text-[10px] font-normal text-amber-600 border-amber-500/40">
                awaiting assignment
              </Badge>
            )}
          </div>

          {/* Required docs checklist */}
          {(step.requiredDocTypes.length > 0 || step.optionalDocTypes.length > 0) && (
            <ul className="space-y-1 text-xs">
              {step.requiredDocTypes.map((dt) => {
                const uploaded = slotUploaded(dt, step.uploadedDocTypes);
                return (
                  <li key={dt} className="flex items-center gap-1.5">
                    {uploaded ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-muted-foreground/50 shrink-0" aria-hidden="true" />
                    )}
                    <span className={uploaded ? "text-foreground" : "text-muted-foreground"}>
                      {slotLabel(dt)}
                      <span className="text-muted-foreground/70">{uploaded ? "" : " — required"}</span>
                    </span>
                  </li>
                );
              })}
              {step.optionalDocTypes.map((dt) => {
                const uploaded = step.uploadedDocTypes.includes(dt);
                return (
                  <li key={dt} className="flex items-center gap-1.5">
                    {uploaded ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" aria-hidden="true" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-muted-foreground/30 shrink-0" aria-hidden="true" />
                    )}
                    <span className="text-muted-foreground/80">{DOC_LABELS[dt] || dt} — optional</span>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Uploaded documents */}
          {step.documents.length > 0 && (
            <div className="space-y-1.5">
              {step.documents.map((d) => (
                <div key={d.eventId} className="flex items-center gap-2 rounded-md border border-border bg-muted/30 px-2.5 py-1.5 text-xs">
                  <FileText className="w-3.5 h-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <span className="font-medium truncate">{d.docLabel}</span>
                  <span className="text-muted-foreground truncate">№ {d.documentNumber}</span>
                  {d.fileSizeKb != null && <span className="text-muted-foreground/70 shrink-0">{d.fileSizeKb} KB</span>}
                  {d.stored && (
                    <a
                      href={`/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/attachment/${d.eventId}`}
                      onClick={(e) => {
                        // Bypass the SPA fetch pipeline — direct navigation
                        // carries no auth headers; fetch + object URL instead.
                        e.preventDefault();
                        downloadAttachment(ustn, d.eventId, d.fileName || `${d.docType}.pdf`);
                      }}
                      className="ms-auto inline-flex items-center gap-1 text-primary hover:underline min-h-[32px]"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" /> file
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Action area */}
          {step.canAct && <StepActionArea step={step} ustn={ustn} />}
        </div>
      </div>
    </Card>
  );
}

async function downloadAttachment(ustn: string, eventId: string, fileName: string) {
  try {
    const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/attachment/${eventId}`);
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      toast.error("Download failed", { description: data?.message || `HTTP ${res.status}` });
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  } catch (e: any) {
    toast.error("Download failed", { description: e?.message });
  }
}

// ── Step action area (upload / confirm) ─────────────────────────────────────────────

function StepActionArea({ step, ustn }: { step: SimpleStep; ustn: string }) {
  const qc = useQueryClient();
  const isConfirm = step.requiredDocTypes.length === 0; // confirmationOnly steps
  const [docType, setDocType] = useState<string>("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [note, setNote] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);

  const selectableDocs = useMemo(
    () =>
      expandSlots([
        ...step.missingDocTypes,
        ...step.optionalDocTypes.filter((d) => !step.uploadedDocTypes.includes(d)),
      ]),
    [step],
  );

  async function submitUpload() {
    if (!docType) { toast.error("Select a document type"); return; }
    if (!documentNumber.trim()) { toast.error("Enter the document number"); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("stepKey", step.stepKey);
      form.set("docType", docType);
      form.set("documentNumber", documentNumber.trim());
      if (note.trim()) form.set("note", note.trim());
      if (file) form.set("file", file);
      const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/upload`, {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Upload rejected", { description: data?.message || `HTTP ${res.status}` });
        return;
      }
      toast.success("Document registered", { description: data?.message });
      setDocType(""); setDocumentNumber(""); setNote(""); setFile(null);
      qc.invalidateQueries({ queryKey: ["simple-mode-state", ustn] });
    } catch (e: any) {
      toast.error("Upload failed", { description: e?.message });
    } finally {
      setBusy(false);
    }
  }

  async function submitConfirm() {
    setBusy(true);
    try {
      const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stepKey: step.stepKey, reference: reference.trim() || undefined, note: note.trim() || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error("Confirmation rejected", { description: data?.message || `HTTP ${res.status}` });
        return;
      }
      toast.success("Milestone confirmed", { description: data?.message });
      setReference(""); setNote("");
      qc.invalidateQueries({ queryKey: ["simple-mode-state", ustn] });
    } catch (e: any) {
      toast.error("Confirmation failed", { description: e?.message });
    } finally {
      setBusy(false);
    }
  }

  if (isConfirm) {
    return (
      <div className="rounded-lg border border-primary/25 bg-primary/[0.04] p-3 space-y-2.5">
        <p className="text-xs font-medium text-primary inline-flex items-center gap-1.5">
          <UserCheck className="w-3.5 h-3.5" aria-hidden="true" /> You are responsible — confirm this milestone
        </p>
        <div className="grid sm:grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <Label htmlFor={`ref-${step.stepKey}`} className="text-xs text-muted-foreground">Reference (optional)</Label>
            <Input id={`ref-${step.stepKey}`} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. truck plate / docket no." className="h-9 text-sm" />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`cnote-${step.stepKey}`} className="text-xs text-muted-foreground">Note (optional)</Label>
            <Input id={`cnote-${step.stepKey}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 14 pallets picked up" className="h-9 text-sm" />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={submitConfirm} disabled={busy}>
            <PackageCheck className="w-3.5 h-3.5 me-1.5" aria-hidden="true" />
            {busy ? "Confirming…" : "Confirm milestone"}
          </Button>
          {step.optionalDocTypes.length > 0 && (
            <p className="text-xs text-muted-foreground self-center">
              Optionally upload: {step.optionalDocTypes.map((d) => DOC_LABELS[d] || d).join(", ")}
            </p>
          )}
        </div>
        {step.optionalDocTypes.length > 0 && (
          <OptionalUpload step={step} ustn={ustn} selectableDocs={step.optionalDocTypes.filter((d) => !step.uploadedDocTypes.includes(d))} />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-primary/25 bg-primary/[0.04] p-3 space-y-2.5">
      <p className="text-xs font-medium text-primary inline-flex items-center gap-1.5">
        <FileUp className="w-3.5 h-3.5" aria-hidden="true" /> You are responsible — upload the required document{step.missingDocTypes.length > 1 ? "s" : ""}
      </p>
      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <Label htmlFor={`dt-${step.stepKey}`} className="text-xs text-muted-foreground">Document type</Label>
          <Select value={docType} onValueChange={setDocType}>
            <SelectTrigger id={`dt-${step.stepKey}`} className="h-9 text-sm w-full">
              <SelectValue placeholder="Select document" />
            </SelectTrigger>
            <SelectContent>
              {selectableDocs.map((d) => (
                <SelectItem key={d} value={d} className="text-sm">
                  {DOC_LABELS[d] || d}{slotUploaded(d, step.uploadedDocTypes) || step.optionalDocTypes.includes(d) ? " (optional)" : " (required)"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor={`dn-${step.stepKey}`} className="text-xs text-muted-foreground">Document number</Label>
          <Input id={`dn-${step.stepKey}`} value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} placeholder="e.g. INV-2026-0417" className="h-9 text-sm" />
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-2.5">
        <div className="space-y-1">
          <Label htmlFor={`file-${step.stepKey}`} className="text-xs text-muted-foreground">File (optional — PDF/PNG/JPEG, ≤1MB stored)</Label>
          <Input
            id={`file-${step.stepKey}`}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.json"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="h-9 text-sm file:text-xs"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`unote-${step.stepKey}`} className="text-xs text-muted-foreground">Note (optional)</Label>
          <Textarea id={`unote-${step.stepKey}`} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. issued 2026-04-15, original to follow by courier" className="min-h-9 text-sm resize-none" rows={1} />
        </div>
      </div>
      <Button size="sm" onClick={submitUpload} disabled={busy}>
        <Upload className="w-3.5 h-3.5 me-1.5" aria-hidden="true" />
        {busy ? "Uploading…" : "Upload document"}
      </Button>
    </div>
  );
}

// Optional-doc upload strip for confirmation steps (CMR etc.)
function OptionalUpload({ step, ustn, selectableDocs }: { step: SimpleStep; ustn: string; selectableDocs: string[] }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [docType, setDocType] = useState("");
  const [documentNumber, setDocumentNumber] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  if (selectableDocs.length === 0) return null;

  async function submit() {
    if (!docType || !documentNumber.trim()) { toast.error("Document type + number required"); return; }
    setBusy(true);
    try {
      const form = new FormData();
      form.set("stepKey", step.stepKey);
      form.set("docType", docType);
      form.set("documentNumber", documentNumber.trim());
      if (file) form.set("file", file);
      const res = await fetchWithAuth(`/api/sgtx/simple-mode/${encodeURIComponent(ustn)}/upload`, { method: "POST", body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { toast.error("Upload rejected", { description: data?.message }); return; }
      toast.success("Supporting document added");
      setOpen(false); setDocType(""); setDocumentNumber(""); setFile(null);
      qc.invalidateQueries({ queryKey: ["simple-mode-state", ustn] });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {!open ? (
        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setOpen(true)}>
          <Upload className="w-3 h-3 me-1.5" aria-hidden="true" /> Add supporting document
        </Button>
      ) : (
        <div className="space-y-2 rounded-md border border-border bg-background p-2.5">
          <Select value={docType} onValueChange={setDocType}>
            <SelectTrigger className="h-8 text-xs w-full"><SelectValue placeholder="Document type" /></SelectTrigger>
            <SelectContent>
              {selectableDocs.map((d) => <SelectItem key={d} value={d} className="text-xs">{DOC_LABELS[d] || d}</SelectItem>)}
            </SelectContent>
          </Select>
          <Input value={documentNumber} onChange={(e) => setDocumentNumber(e.target.value)} placeholder="Document number" className="h-8 text-xs" />
          <Input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.json" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="h-8 text-xs file:text-xs" />
          <div className="flex gap-2">
            <Button size="sm" className="h-8 text-xs" onClick={submit} disabled={busy}>{busy ? "Uploading…" : "Upload"}</Button>
            <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setOpen(false)}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Events feed ─────────────────────────────────────────────────────────────────────

const ACTION_ICON: Record<string, React.ComponentType<{ className?: string }>> = {
  WORKFLOW_STARTED: Zap,
  STEP_OPENED: ChevronRight,
  DOC_UPLOADED: Upload,
  STEP_CONFIRMED: PenLine,
  STEP_COMPLETED: CheckCircle2,
  PARTY_ASSIGNED: Users,
  WORKFLOW_COMPLETED: ShieldCheck,
};

function EventsFeed({ events, ustn }: { events: SimpleEvent[]; ustn: string }) {
  const reversed = [...events].reverse();
  return (
    <Card className="p-4 lg:sticky lg:top-20">
      <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide mb-3">Audit trail</h2>
      <div className="max-h-[70vh] overflow-y-auto pe-1 space-y-3" role="log" aria-label="Workflow events">
        {reversed.length === 0 && <p className="text-xs text-muted-foreground">No events yet.</p>}
        {reversed.map((ev) => {
          const Icon = ACTION_ICON[ev.action] ?? Circle;
          return (
            <div key={ev.id} className="flex gap-2.5 text-xs">
              <div className="w-6 h-6 rounded-full bg-muted flex items-center justify-center shrink-0 mt-0.5">
                <Icon className="w-3 h-3 text-muted-foreground" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-medium leading-tight">
                  {ev.action === "DOC_UPLOADED" && (ev.docLabel || ev.docType)}
                  {ev.action === "STEP_CONFIRMED" && `Confirmed: ${ev.note?.slice(0, 60) || "milestone"}`}
                  {ev.action === "STEP_COMPLETED" && (ev.note || "Step completed")}
                  {ev.action === "STEP_OPENED" && (ev.note || "Step opened")}
                  {ev.action === "WORKFLOW_STARTED" && "Workflow started"}
                  {ev.action === "WORKFLOW_COMPLETED" && "Workflow completed"}
                  {ev.action === "PARTY_ASSIGNED" && (ev.note || "Party assigned")}
                </p>
                <p className="text-muted-foreground text-[11px] mt-0.5">
                  {ev.actorRole ? `${ev.actorRole} · ` : "SGTX · "}
                  {new Date(ev.createdAt).toLocaleString()}
                  {ev.documentNumber ? ` · № ${ev.documentNumber}` : ""}
                  {ev.fileSizeKb ? ` · ${ev.fileSizeKb}KB` : ""}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

// ── Tiny mutation helper (loading + error without react-query mutation plumbing) ────

function useQueryLikeMutation(fn: () => Promise<Response>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mutate = async () => {
    setPending(true);
    setError(null);
    try {
      const res = await fn();
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = data?.message || data?.error || `HTTP ${res.status}`;
        setError(msg);
        return { ok: false, message: msg };
      }
      return { ok: true, data };
    } catch (e: any) {
      setError(e?.message);
      return { ok: false, message: e?.message };
    } finally {
      setPending(false);
    }
  };
  return { mutate, pending, error };
}

"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Landmark,
  Radar,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useAppStore, type SessionUser, type PortalType } from "@/store/app-store";
import {
  useBootstrap,
  useOverview,
  useCreateCase,
  useRunReconciliation,
  humanize,
  timeAgo,
} from "@/hooks/use-sgtx";
import { getPortalMeta } from "@/components/sgtx/shell/nav-config";
import { LabRequests, LabSamples, LabResults } from "@/components/sgtx/portal/screens/lab";
import { QcInspections, QcVerdicts } from "@/components/sgtx/portal/screens/qc";
import { LspBookings, LspFleet, LspInvoices } from "@/components/sgtx/portal/screens/lsp";
import { ShipFleet, ShipTracking, ShipVoyages } from "@/components/sgtx/portal/screens/ship";
import { CbrDeclarations, CbrReferences } from "@/components/sgtx/portal/screens/cbr";
import { BankHandoffs, BankBatches, BankReports } from "@/components/sgtx/portal/screens/bank";
import { PfiHandoffs, PfiConsents, PfiOutcomes } from "@/components/sgtx/portal/screens/pfi";
import { GovMonitor, GovRegistry } from "@/components/sgtx/portal/screens/gov";
import { AdmAudit, AdmConnectors, AdmReadiness } from "@/components/sgtx/portal/screens/adm";
import { MpContacts, MpCapabilities } from "@/components/sgtx/portal/screens/mp";
import {
  DataTableLite,
  DetailRow,
  EmptyState,
  KpiCard,
  MoneyText,
  SectionCard,
  StatMini,
  StatusBadge,
  SyntheticChip,
  Timeline,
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
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* ═══════════════════════════════════════════════════════════════════════════
   PortalHome — the data-driven workhorse dashboard for all 12 portals.
   ═══════════════════════════════════════════════════════════════════════════ */

/* Provider-portal screens keyed by "<PORTAL>|<nav key>". Screens read their
   session from the app store; anything not listed falls through to the
   role-flavoured dashboard below. */
const PROVIDER_SCREENS: Record<string, React.ComponentType> = {
  "LAB|requests": LabRequests,
  "LAB|samples": LabSamples,
  "LAB|results": LabResults,
  "QC|inspections": QcInspections,
  "QC|verdicts": QcVerdicts,
  "LSP|bookings": LspBookings,
  "LSP|fleet": LspFleet,
  "LSP|invoices": LspInvoices,
  "SHIP|fleet": ShipFleet,
  "SHIP|voyages": ShipVoyages,
  "SHIP|tracking": ShipTracking,
  "CBR|declarations": CbrDeclarations,
  "CBR|references": CbrReferences,
  "BANK|handoffs": BankHandoffs,
  "BANK|batches": BankBatches,
  "BANK|reports": BankReports,
  "PFI|handoffs": PfiHandoffs,
  "PFI|consents": PfiConsents,
  "PFI|outcomes": PfiOutcomes,
  "GOV|monitor": GovMonitor,
  "GOV|registry": GovRegistry,
  "ADM|audit": AdmAudit,
  "ADM|connectors": AdmConnectors,
  "ADM|readiness": AdmReadiness,
  "MP|contacts": MpContacts,
  "MP|capabilities": MpCapabilities,
};

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export function PortalHome({
  portal,
  session,
  activeNav,
}: {
  portal: PortalType;
  session: SessionUser;
  activeNav: string;
}) {
  const selectCase = useAppStore((s) => s.selectCase);
  const setActiveNav = useAppStore((s) => s.setActiveNav);
  const meta = getPortalMeta(portal);

  const overview = useOverview(session.tenantId);
  const boot = useBootstrap();
  const recon = useRunReconciliation();

  const data = overview.data;
  const canReconcile =
    portal === "BUYER" || portal === "SELLER" || portal === "ADM";
  const firstCase = data?.cases[0];

  const runRecon = () => {
    if (!firstCase) return;
    recon.mutate(
      { caseId: firstCase.id, actorTenantId: session.tenantId },
      {
        onSuccess: (res) => {
          const r = res as { findings?: { status: string }[] } | null;
          const findings = r?.findings ?? [];
          const open = findings.filter((f) => f.status === "OPEN").length;
          toast.success(
            `Reconciliation finished on ${firstCase.caseRef} — ${findings.length} finding(s), ${open} open.`,
          );
        },
      },
    );
  };

  /* Special nav targets */
  if (activeNav === "new-trade" && portal === "BUYER") {
    return <NewTradeWizard session={session} />;
  }
  const ProviderScreen = PROVIDER_SCREENS[`${portal}|${activeNav}`];
  if (ProviderScreen) {
    return <ProviderScreen />;
  }

  const today = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="space-y-6">
      {/* ── Header ───────────────────────────────────────────────────────── */}
      <motion.header
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-wrap items-start justify-between gap-4"
      >
        <div className="min-w-0">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {today}
          </p>
          <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
            {greeting()}, {session.userName.split(" ")[0]}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            <span className="font-medium text-foreground">{meta.label}</span>
            {overview.data?.tenant.roleLabel ? ` · ${overview.data.tenant.roleLabel}` : ""} —{" "}
            {overview.data?.tenant.description ?? meta.blurb}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <SyntheticChip />
          {canReconcile ? (
            <Button
              onClick={runRecon}
              disabled={!firstCase || recon.isPending}
              className="h-11"
            >
              <RefreshCw
                className={cn("size-4", recon.isPending && "animate-spin")}
                aria-hidden
              />
              {recon.isPending ? "Running…" : "Run reconciliation"}
            </Button>
          ) : null}
        </div>
      </motion.header>

      {/* ── KPI row ─────────────────────────────────────────────────────── */}
      {overview.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : data ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard label="Active cases" value={data.stats.activeCases} sub={`${data.stats.totalCases} total in scope`} icon={Activity} tone="info" />
          <KpiCard label="Open exceptions" value={data.stats.openExceptions} sub="Awaiting owner response" icon={AlertTriangle} tone={data.stats.openExceptions > 0 ? "warning" : "default"} />
          <KpiCard label="Pending findings" value={data.stats.pendingFindings} sub="Reconciliation rules" icon={Radar} tone="destructive" />
          <KpiCard
            label="Obligations value"
            value={<MoneyText amount={data.stats.obligationValue} currency="USD" />}
            sub={`${data.stats.obligationsDue} due now`}
            icon={Wallet}
            tone="success"
          />
        </div>
      ) : (
        <EmptyState
          title="Overview unavailable"
          description="Could not load the role-scoped overview. Retry in a moment."
        />
      )}

      {/* ── Two-column: cases + inbox/activity ──────────────────────────── */}
      {data ? (
        <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          {/* Trade cases */}
          <SectionCard
            title="Trade cases"
            description="Click a case to open the governed transaction context."
            contentClassName="space-y-2.5"
          >
            {data.cases.length === 0 ? (
              <EmptyState
                title="No trade cases in scope"
                description="Cases appear here once your tenant joins one as buyer, seller or provider."
              />
            ) : (
              data.cases.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCase(c.id)}
                  className="card-hover block w-full cursor-pointer rounded-xl border border-border bg-card/60 p-4 text-left"
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <span className="font-mono text-sm font-semibold text-foreground">
                      {c.caseRef}
                    </span>
                    {c.ustn ? (
                      <span className="truncate font-mono text-[11px] text-muted-foreground">
                        {c.ustn}
                      </span>
                    ) : null}
                    <span className="ml-auto">
                      <StatusBadge status={c.status} compact />
                    </span>
                  </div>
                  <p className="mt-1 truncate text-sm text-foreground">{c.commodity}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      Phase <span className="font-medium text-foreground">{c.phase}</span>/9
                    </span>
                    <span>
                      Shipment:{" "}
                      <StatusBadge status={c.shipmentStatus ?? "PENDING"} compact />
                    </span>
                    {c.openExceptions > 0 ? (
                      <span className="rounded-full bg-warning/12 px-2 py-0.5 font-medium text-warning">
                        {c.openExceptions} open exception{c.openExceptions > 1 ? "s" : ""}
                      </span>
                    ) : null}
                    <span>
                      <MoneyText amount={c.totalValue} currency={c.currency} /> · {c.incoterm}
                    </span>
                    <span className="ml-auto">{timeAgo(c.updatedAt)}</span>
                  </div>
                </button>
              ))
            )}
          </SectionCard>

          <div className="min-w-0 space-y-6">
            {/* Engagement inbox (service-provider portals) */}
            {["LAB", "QC", "LSP", "SHIP", "CBR"].includes(portal) ? (
              <SectionCard
                title="Engagement inbox"
                description="Invited, quoted or in-progress service work."
              >
                <DataTableLite
                  columns={[
                    {
                      key: "serviceType",
                      header: "Service",
                      render: (r) => <span className="text-sm font-medium">{humanize(r.serviceType)}</span>,
                    },
                    { key: "scope", header: "Scope", render: (r) => <span className="text-xs text-muted-foreground">{String(r.scope).slice(0, 64)}…</span> },
                    { key: "caseRef", header: "Case", render: (r) => <span className="font-mono text-xs">{String(r.caseRef)}</span> },
                    { key: "dueDate", header: "Due", render: (r) => <span className="text-xs text-muted-foreground">{timeAgo(String(r.dueDate))}</span> },
                    { key: "status", header: "Status", render: (r) => <StatusBadge status={String(r.status)} compact /> },
                  ]}
                  rows={data.engagementInbox.map((e) => ({
                    ...e,
                    caseRef: e.case.caseRef,
                    dueDate: e.dueDate ?? "",
                  }))}
                  rowKey={(r) => r.id}
                  emptyLabel="No open engagements — inbox is clear."
                />
              </SectionCard>
            ) : null}

            {/* Recent activity */}
            <SectionCard title="Recent activity" description="Latest audited events across your cases.">
              <Timeline
                events={data.recentAudit.slice(0, 8).map((a) => ({
                  at: a.createdAt,
                  title: humanize(a.action),
                  description: humanize(a.targetType),
                  tone: "neutral" as const,
                }))}
              />
            </SectionCard>

            {/* Role flavor blocks */}
            {(portal === "BANK" || portal === "PFI") && boot.data ? (
              <ProviderReadiness tenantId={session.tenantId} />
            ) : null}
            {portal === "GOV" ? <JurisdictionPacks /> : null}
            {portal === "ADM" ? (
              <PlatformOps
                tenantCount={boot.data?.tenants.length ?? 0}
                caseCount={data.stats.totalCases}
                auditCount={data.recentAudit.length}
              />
            ) : null}
            {portal === "MP" && boot.data ? (
              <SavedContacts tenants={boot.data.tenants} />
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ── BANK / PFI: provider readiness ─────────────────────────────────────── */

function ProviderReadiness({ tenantId }: { tenantId: string }) {
  const boot = useBootstrap();
  const caps = (boot.data?.capabilities ?? []).filter((c) => c.tenantId === tenantId);
  return (
    <SectionCard
      title="Provider readiness"
      description="Licence, corridor and scope registered for this provider (synthetic registry)."
      contentClassName="space-y-1"
    >
      {caps.length === 0 ? (
        <EmptyState title="No capability registered" description="This provider has no payment capability records in the synthetic registry." />
      ) : (
        caps.map((c) => (
          <div key={c.id} className="space-y-1">
            <DetailRow label="Legal entity" value={c.legalEntity} />
            <DetailRow label="Regulator" value={c.regulator} />
            <DetailRow label="Licence" value={c.licenceRef} mono />
            <DetailRow label="Corridor / scope" value={`${c.corridor} · ${c.serviceScope}`} />
            <DetailRow label="Currencies" value={c.currencies} mono />
            <DetailRow label="Status" value={<StatusBadge status={c.status} compact />} />
          </div>
        ))
      )}
    </SectionCard>
  );
}

/* ── GOV: jurisdiction packs ────────────────────────────────────────────── */

function JurisdictionPacks() {
  return (
    <SectionCard title="Jurisdiction packs" description="Frozen rule snapshots applied to each trade context.">
      <div className="rounded-lg border border-border bg-muted/30 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-sm font-semibold">EG-DE-PERISHABLE-v1</span>
          <StatusBadge status="ACTIVE" compact />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
          Snapshot: rules-v1.0.0 · Locked 2026-06-12. The rule snapshot is
          immutable — later rule versions never rewrite an audited decision.
        </p>
      </div>
    </SectionCard>
  );
}

/* ── ADM: platform ops ─────────────────────────────────────────────────── */

const CONNECTORS: { name: string; status: string }[] = [
  { name: "AIS Live Feed", status: "ACTIVE" },
  { name: "Bank Simulator", status: "ACTIVE" },
  { name: "PSP Simulator", status: "ACTIVE" },
  { name: "Egypt Gov Adapter", status: "EVIDENCE-ONLY" },
  { name: "eBL", status: "DISABLED" },
];

function PlatformOps({
  tenantCount,
  caseCount,
  auditCount,
}: {
  tenantCount: number;
  caseCount: number;
  auditCount: number;
}) {
  return (
    <>
      <SectionCard title="Platform" description="Synthetic L1 environment totals.">
        <div className="grid grid-cols-3 gap-3">
          <StatMini label="Tenants" value={tenantCount} />
          <StatMini label="Cases" value={caseCount} />
          <StatMini label="Audit (recent)" value={auditCount} />
        </div>
      </SectionCard>
      <SectionCard title="Connectors" description="Simulator and adapter status.">
        <ul className="space-y-2">
          {CONNECTORS.map((c) => (
            <li
              key={c.name}
              className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card/60 px-3.5 py-2.5"
            >
              <span className="text-sm font-medium">{c.name}</span>
              <StatusBadge status={c.status} compact />
            </li>
          ))}
        </ul>
      </SectionCard>
    </>
  );
}

/* ── MP: saved contacts ─────────────────────────────────────────────────── */

function SavedContacts({
  tenants,
}: {
  tenants: { id: string; name: string; gtid: string; trustScore: number; portalType: string; roleLabel: string }[];
}) {
  return (
    <SectionCard
      title="Saved contacts"
      description="Registry of known participants. No open marketplace, ranking or RFQ broadcast (§2.4)."
      contentClassName="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
    >
      {tenants.map((t) => (
        <div key={t.id} className="card-hover rounded-lg border border-border bg-card/60 px-3.5 py-3">
          <p className="truncate text-sm font-medium">{t.name}</p>
          <p className="truncate font-mono text-[10px] text-muted-foreground">{t.gtid}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-xs text-muted-foreground">{t.roleLabel}</span>
            <span className="rounded-md bg-success/12 px-2 py-0.5 text-[10px] font-semibold text-success">
              Trust {t.trustScore}
            </span>
          </div>
        </div>
      ))}
    </SectionCard>
  );
}

/* ── BUYER: new trade wizard (§23.2 step 1) ────────────────────────────── */

const INCOTERMS = ["CIF Hamburg", "FOB Damietta", "CFR Hamburg", "DAP Hamburg"];

function NewTradeWizard({ session }: { session: SessionUser }) {
  const boot = useBootstrap();
  const create = useCreateCase();
  const setActiveNav = useAppStore((s) => s.setActiveNav);

  const sellers = (boot.data?.tenants ?? []).filter((t) => t.portalType === "SELLER");
  const [sellerId, setSellerId] = React.useState("");
  const [commodity, setCommodity] = React.useState("");
  const [hsCode, setHsCode] = React.useState("");
  const [quantity, setQuantity] = React.useState("");
  const [unitPrice, setUnitPrice] = React.useState("");
  const [incoterm, setIncoterm] = React.useState("CIF Hamburg");
  const [origin, setOrigin] = React.useState("EG");
  const [destination, setDestination] = React.useState("DE");
  const [labPanel, setLabPanel] = React.useState("Cypermethrin, Chlorpyrifos, Thiabendazole");
  const [qcScope, setQcScope] = React.useState("AQL General Level II, 5 random pallets");

  const valid =
    !!sellerId &&
    commodity.trim().length >= 2 &&
    hsCode.trim().length >= 3 &&
    Number(quantity) > 0 &&
    Number(unitPrice) > 0;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    create.mutate(
      {
        actorTenantId: session.tenantId,
        sellerTenantId: sellerId,
        commodity: commodity.trim(),
        hsCode: hsCode.trim(),
        incoterm,
        originCountry: origin,
        destinationCountry: destination,
        quantityValue: Number(quantity),
        tolerancePct: 5,
        unitPrice: Number(unitPrice),
        currency: "USD",
        paymentTerms: "Documents against payment, 30-day credit",
        criticality: "NORMAL",
        labPanel: labPanel
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        qcScope: qcScope.trim() || undefined,
      },
      {
        onSuccess: (res) => {
          const r = res as { caseRef?: string } | null;
          toast.success(`Trade case created${r?.caseRef ? ` — ${r.caseRef}` : ""}. Awaiting seller acceptance.`);
          setActiveNav("trades");
        },
      },
    );
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-extrabold tracking-tight">New trade</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
          Issue a purchase requirement (§23.2 step 1). The seller receives an
          invitation; no USTN exists until terms lock.
        </p>
        <div className="mt-3">
          <SyntheticChip />
        </div>
      </header>

      <form onSubmit={submit} className="space-y-5">
        <SectionCard title="Commercial terms" description="Agreed basics that drive the obligation graph.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="commodity">Commodity</Label>
              <Input
                id="commodity"
                value={commodity}
                onChange={(e) => setCommodity(e.target.value)}
                placeholder="Frozen strawberries, whole, IQF grade A"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="hs">HS code</Label>
              <Input id="hs" value={hsCode} onChange={(e) => setHsCode(e.target.value)} placeholder="0811.10" required />
            </div>
            <div className="space-y-2">
              <Label>Seller (from registry)</Label>
              <Select value={sellerId} onValueChange={setSellerId}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Choose a seller" />
                </SelectTrigger>
                <SelectContent>
                  {sellers.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name} — {s.city ?? s.country}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="qty">Quantity (kg)</Label>
              <Input id="qty" type="number" min="1" step="100" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="20000" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="price">Unit price (USD/kg)</Label>
              <Input id="price" type="number" min="0.01" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} placeholder="2.25" required />
            </div>
            <div className="space-y-2">
              <Label>Incoterm</Label>
              <Select value={incoterm} onValueChange={setIncoterm}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INCOTERMS.map((i) => (
                    <SelectItem key={i} value={i}>{i}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Corridor</Label>
              <div className="flex items-center gap-2">
                <Select value={origin} onValueChange={setOrigin}>
                  <SelectTrigger className="w-full" aria-label="Origin country">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["EG", "MA", "TR"].map((c) => (
                      <SelectItem key={c} value={c}>{c} (origin)</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <Select value={destination} onValueChange={setDestination}>
                  <SelectTrigger className="w-full" aria-label="Destination country">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["DE", "NL", "FR"].map((c) => (
                      <SelectItem key={c} value={c}>{c} (destination)</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Evidence requirements" description="Locked at request — providers cannot narrow them later.">
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="panel">Lab panel (comma-separated analytes)</Label>
              <Input id="panel" value={labPanel} onChange={(e) => setLabPanel(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="qc">QC scope</Label>
              <Input id="qc" value={qcScope} onChange={(e) => setQcScope(e.target.value)} />
            </div>
          </div>
        </SectionCard>

        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-muted-foreground">
            Tolerance ±5% · Payment: documents against payment, 30-day credit
          </p>
          <Button type="submit" disabled={!valid || create.isPending} className="h-11">
            {create.isPending ? "Creating…" : "Issue purchase requirement"}
          </Button>
        </div>
      </form>
    </div>
  );
}


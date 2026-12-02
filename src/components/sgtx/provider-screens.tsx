"use client";

// SGTX Part 9 — Logistics Provider Management: missing portal tabs.
// - ProviderPerformanceScreen (LSP / SHIP / LAB / QC / CBR)
// - DispatchPlannerScreen (LSP only)
// - BookingRequestsScreen (SHIP only)
//
// Mirrors the gold/sovereign theme used elsewhere (gold-gradient buttons,
// Progress bars, SectionHeader) and consumes the existing API routes:
//   GET  /api/sgtx/providers/performance?providerGtid=...
//   GET  /api/sgtx/dashboard?tenant=...
//   POST /api/sgtx/ai/chat  (route optimisation)
//   GET  /api/sgtx/ship-quote/list?shipper=...
//   POST /api/sgtx/ship-quote/select

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SectionHeader } from "@/components/sgtx/widgets";
import { fmtUsd, fmtDate, statusColor } from "@/lib/sgtx/format";
import { toast } from "sonner";
import type { LucideIcon } from "lucide-react";
import {
  TrendingUp,
  AlertTriangle,
  FileCheck,
  Shield,
  Sparkles,
  Loader2,
  Truck,
  Ship,
  CheckCircle2,
  XCircle,
  Route,
  Package,
  Container,
  Plus,
  PackageCheck,
  Send,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

// ============================================================================
// 9.8 — Provider Performance Screen (LSP / SHIP / LAB / QC / CBR)
// ============================================================================
export function ProviderPerformanceScreen({ providerGtid }: { providerGtid: string }) {
  const [windowDays, setWindowDays] = useState<"30" | "60" | "90">("30");

  const { data, isLoading } = useQuery({
    queryKey: ["provider-performance", providerGtid],
    queryFn: async () => {
      const r = await fetch(
        `/api/sgtx/providers/performance?providerGtid=${encodeURIComponent(providerGtid)}`,
      );
      if (!r.ok) return null;
      return r.json();
    },
    enabled: !!providerGtid,
  });

  const headerAction = (
    <Select value={windowDays} onValueChange={(v) => setWindowDays(v as "30" | "60" | "90")}>
      <SelectTrigger className="w-32 h-8 text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="30">30 days</SelectItem>
        <SelectItem value="60">60 days</SelectItem>
        <SelectItem value="90">90 days</SelectItem>
      </SelectContent>
    </Select>
  );

  if (isLoading) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Provider Performance" subtitle={`Rolling ${windowDays}-day metrics · ${providerGtid}`} action={headerAction} />
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-gold" />
          Loading performance metrics…
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Provider Performance" subtitle={`Rolling ${windowDays}-day metrics · ${providerGtid}`} action={headerAction} />
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <AlertTriangle className="w-5 h-5 mx-auto mb-2 text-amber-500" />
          No performance data available for this provider yet.
          <p className="text-[0.65rem] mt-1">
            Metrics are computed after the first completed job and refreshed every 24h by the TRI cron.
          </p>
        </Card>
      </div>
    );
  }

  const quartileLabel =
    data.quartileLabel ||
    (data.benchmarkQuartile === 1
      ? "Top 25%"
      : data.benchmarkQuartile === 2
        ? "Above Average"
        : data.benchmarkQuartile === 3
          ? "Below Average"
          : "Bottom 25%");
  const quartileColor =
    data.benchmarkQuartile === 1
      ? "#10b981"
      : data.benchmarkQuartile === 2
        ? "#0ea5e9"
        : data.benchmarkQuartile === 3
          ? "#fbbf24"
          : "#f87171";

  const metrics: {
    label: string;
    value: number;
    max: number;
    suffix: string;
    icon: LucideIcon;
    accent: string;
    inverted?: boolean;
  }[] = [
    {
      label: "On-time Delivery",
      value: data.onTimeDeliveryPct ?? 0,
      max: 100,
      suffix: "%",
      icon: TrendingUp,
      accent: "#10b981",
    },
    {
      label: "Invoice Accuracy",
      value: data.invoiceAccuracyPct ?? 0,
      max: 100,
      suffix: "%",
      icon: FileCheck,
      accent: "#0ea5e9",
    },
    {
      label: "Dispute Rate",
      value: (data.disputeRate ?? 0) * 100,
      max: 100,
      suffix: "%",
      icon: AlertTriangle,
      accent: "#f87171",
      inverted: true,
    },
    {
      label: "Risk Score",
      value: data.riskScore ?? 0,
      max: 100,
      suffix: "/100",
      icon: Shield,
      accent: "#a78bfa",
    },
  ];

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Provider Performance"
        subtitle={`Rolling ${windowDays}-day metrics · ${providerGtid}`}
        action={headerAction}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {metrics.map((m, i) => {
          const Icon = m.icon;
          const pct = Math.min(100, Math.max(0, (m.value / m.max) * 100));
          const barPct = m.inverted ? 100 - pct : pct;
          const display =
            m.suffix === "%" && !m.inverted
              ? `${(m.value as number).toFixed(1)}%`
              : m.suffix === "%" && m.inverted
                ? `${(m.value as number).toFixed(2)}%`
                : `${Math.round(m.value)}${m.suffix}`;
          return (
            <motion.div
              key={m.label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <Card className="p-4 sm:p-5 hover:border-gold/40 transition-colors">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-8 h-8 rounded-lg flex items-center justify-center"
                      style={{ background: `${m.accent}1a` }}
                    >
                      <Icon className="w-4 h-4" style={{ color: m.accent }} />
                    </div>
                    <span className="text-xs font-medium text-muted-foreground">{m.label}</span>
                  </div>
                  <span className="text-xl font-bold font-display" style={{ color: m.accent }}>
                    {display}
                  </span>
                </div>
                <Progress value={barPct} className="h-2" />
                <p className="text-[0.6rem] text-muted-foreground mt-1.5">
                  {m.inverted ? "Lower is better" : "Higher is better"} · Benchmark quartile{" "}
                  {data.benchmarkQuartile}
                </p>
              </Card>
            </motion.div>
          );
        })}
      </div>

      <Card className="p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-xs text-muted-foreground uppercase tracking-wider">
              Benchmark Quartile
            </p>
            <p className="text-2xl font-bold font-display" style={{ color: quartileColor }}>
              {quartileLabel}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4].map((q) => (
              <div
                key={q}
                className="w-10 h-2 rounded-full"
                style={{
                  background: q === data.benchmarkQuartile ? quartileColor : "#94a3b8",
                  opacity: q === data.benchmarkQuartile ? 1 : 0.3,
                }}
              />
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3 text-xs">
          <div>
            <p className="text-[0.6rem] text-muted-foreground">Total Jobs</p>
            <p className="font-semibold">{data.totalJobs ?? 0}</p>
          </div>
          <div>
            <p className="text-[0.6rem] text-muted-foreground">Completed</p>
            <p className="font-semibold">{data.completedJobs ?? 0}</p>
          </div>
          <div>
            <p className="text-[0.6rem] text-muted-foreground">Avg Turnaround</p>
            <p className="font-semibold">{(data.avgTurnaroundDays ?? 0).toFixed(1)}d</p>
          </div>
        </div>
      </Card>

      <Card className="p-4 sm:p-5 border-gold/30">
        <div className="flex items-center gap-2 mb-3">
          <Sparkles className="w-4 h-4 text-gold" />
          <h3 className="text-sm font-semibold">AI Performance Summary</h3>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          {data.performanceSummary ||
            "AI summary unavailable. Performance metrics are derived from on-chain milestones, dispute filings, invoice reconciliation, and the SGTX risk engine. Provider benchmarking is updated every 24 hours."}
        </p>
      </Card>
    </div>
  );
}

// ============================================================================
// LSP Dispatch Planner Screen
// ============================================================================
// DYNAMIZATION (Part 9 fleet ops): drivers now come from the REAL RoadDriver
// registry (GET /api/sgtx/dispatch?owner=<gtid>), "Assign driver" persists to
// Shipment.driverName (POST /api/sgtx/dispatch) and the planner offers an
// "Add driver" form (POST /api/sgtx/dispatch/driver) — the old hardcoded
// DEMO_DRIVERS list and local-state-only assignment are gone.
export function DispatchPlannerScreen({
  tenantGtid,
  data: existingData,
}: {
  tenantGtid: string;
  data?: any;
}) {
  const queryClient = useQueryClient();
  const [routeSuggestion, setRouteSuggestion] = useState<string | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [assignedDrivers, setAssignedDrivers] = useState<Record<string, string>>({});
  const [assigning, setAssigning] = useState<Record<string, boolean>>({});
  const [showAddDriver, setShowAddDriver] = useState(false);
  const [driverForm, setDriverForm] = useState({ fullName: "", licenseNumber: "" });
  const [driverSaving, setDriverSaving] = useState(false);

  const fleetQuery = useQuery({
    queryKey: ["dispatch-fleet", tenantGtid],
    queryFn: async () => {
      const r = await fetch(`/api/sgtx/dispatch?owner=${encodeURIComponent(tenantGtid)}`);
      if (!r.ok) return null;
      return r.json();
    },
    enabled: !!tenantGtid,
  });
  const drivers: any[] = fleetQuery.data?.drivers || [];
  const vehicles: any[] = fleetQuery.data?.vehicles || [];
  // Server assignments are the source of truth; dashboard shipmentsCarrier is
  // only a pre-hydration fallback while the fleet query loads.
  const assignments: any[] =
    fleetQuery.data?.assignments ?? existingData?.shipmentsCarrier ?? [];

  const optimiseRoute = async () => {
    if (assignments.length === 0) {
      toast.error("No assignments to optimise.");
      return;
    }
    setRouteLoading(true);
    setRouteSuggestion(null);
    try {
      const summary = assignments
        .slice(0, 8)
        .map(
          (a: any, i: number) =>
            `Job ${i + 1}: Container ${a.containerNo || "—"}, ${a.originPort || "—"} → ${a.destPort || "—"}, ETA ${a.eta ? new Date(a.eta).toLocaleDateString() : "—"}${a.trade?.coldChain ? ", COLD-CHAIN" : ""}.`,
        )
        .join("\n");
      const r = await fetch("/api/sgtx/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tenant: tenantGtid,
          message: `As an LSP dispatch planner, suggest an optimal pickup & delivery sequence for these ${assignments.length} assignments. Consider ETA windows, port proximity, and cold-chain priority. Keep it to 5 lines max.\n\nAssignments:\n${summary}`,
        }),
      });
      const d = await r.json();
      setRouteSuggestion(
        d.content ||
          "Route optimisation unavailable. Plan manually by ETA priority — earliest ETA first, cold-chain ahead of ambient.",
      );
      toast.success("AI route suggestion generated.");
    } catch {
      setRouteSuggestion(
        "AI route optimisation unavailable. Plan manually by ETA priority — earliest ETA first, cold-chain ahead of ambient.",
      );
      toast.error("AI suggestion failed — using fallback.");
    } finally {
      setRouteLoading(false);
    }
  };

  const assignDriver = async (shipmentId: string, driver: string) => {
    setAssigning((prev) => ({ ...prev, [shipmentId]: true }));
    try {
      const r = await fetch("/api/sgtx/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ shipmentId, driverName: driver, actorGtid: tenantGtid }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        setAssignedDrivers((prev) => ({ ...prev, [shipmentId]: driver }));
        toast.success("Driver assigned & persisted.", {
          description: `${driver} → shipment ${d.shipment?.driverName === driver ? "saved" : "confirmed"}.`,
        });
        queryClient.invalidateQueries({ queryKey: ["dispatch-fleet", tenantGtid] });
      } else {
        toast.error("Assignment failed.", { description: d.error || `HTTP ${r.status}` });
      }
    } catch (e: any) {
      toast.error("Network error assigning driver.", { description: e?.message || "" });
    } finally {
      setAssigning((prev) => ({ ...prev, [shipmentId]: false }));
    }
  };

  const addDriver = async () => {
    if (!driverForm.fullName.trim()) {
      toast.error("Driver name is required.");
      return;
    }
    setDriverSaving(true);
    try {
      const r = await fetch("/api/sgtx/dispatch/driver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerGtid: tenantGtid,
          fullName: driverForm.fullName.trim(),
          licenseNumber: driverForm.licenseNumber.trim() || undefined,
        }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.success("Driver added to registry.", { description: driverForm.fullName.trim() });
        setDriverForm({ fullName: "", licenseNumber: "" });
        setShowAddDriver(false);
        queryClient.invalidateQueries({ queryKey: ["dispatch-fleet", tenantGtid] });
      } else {
        toast.error(d.error || "Could not add driver");
      }
    } catch (e: any) {
      toast.error("Network error adding driver.", { description: e?.message || "" });
    } finally {
      setDriverSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Dispatch Planner"
        subtitle="Optimise pickup sequence · assign drivers · track milestones"
        action={
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setShowAddDriver(!showAddDriver)}
            >
              <Plus className="w-3.5 h-3.5 mr-1" /> Add Driver
            </Button>
            <Button
              onClick={optimiseRoute}
              disabled={routeLoading || assignments.length === 0}
              className="bg-gold-gradient text-sovereign h-8 text-xs"
            >
              {routeLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Optimising…
                </>
              ) : (
                <>
                  <Route className="w-3.5 h-3.5 mr-1.5" /> Optimise Route
                </>
              )}
            </Button>
          </div>
        }
      />

      {showAddDriver && (
        <Card className="p-4 space-y-3 border-gold/30">
          <h3 className="font-semibold text-sm">Add Driver to Registry</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <Label className="text-[0.6rem]">Full name *</Label>
              <Input
                value={driverForm.fullName}
                onChange={(e) => setDriverForm((f) => ({ ...f, fullName: e.target.value }))}
                placeholder="Driver Karim Nabil"
                className="h-8 text-xs"
              />
            </div>
            <div>
              <Label className="text-[0.6rem]">License number</Label>
              <Input
                value={driverForm.licenseNumber}
                onChange={(e) => setDriverForm((f) => ({ ...f, licenseNumber: e.target.value }))}
                placeholder="EG-2847-C"
                className="h-8 text-xs font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setShowAddDriver(false)} disabled={driverSaving}>
              Cancel
            </Button>
            <Button size="sm" className="bg-gold-gradient text-sovereign h-8 text-xs" onClick={addDriver} disabled={driverSaving || !driverForm.fullName.trim()}>
              {driverSaving ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <CheckCircle2 className="w-3 h-3 mr-1" />} Save Driver
            </Button>
          </div>
        </Card>
      )}

      {routeSuggestion && (
        <Card className="p-4 border-gold/40">
          <div className="flex items-start gap-2">
            <Sparkles className="w-4 h-4 text-gold mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-semibold mb-1">AI Route Suggestion</p>
              <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-line">
                {routeSuggestion}
              </p>
            </div>
          </div>
        </Card>
      )}

      <Card className="p-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <p className="text-[0.55rem] text-muted-foreground uppercase">Drivers in registry</p>
            <p className="text-lg font-bold text-gold">{drivers.length}</p>
          </div>
          <div>
            <p className="text-[0.55rem] text-muted-foreground uppercase">Vehicles</p>
            <p className="text-lg font-bold text-gold">{vehicles.length}</p>
          </div>
          <div>
            <p className="text-[0.55rem] text-muted-foreground uppercase">Active assignments</p>
            <p className="text-lg font-bold text-gold">{assignments.length}</p>
          </div>
          <div>
            <p className="text-[0.55rem] text-muted-foreground uppercase">Drivers confirmed</p>
            <p className="text-lg font-bold text-emerald-400">
              {assignments.filter((s: any) => assignedDrivers[s.id] || s.driverName).length}
            </p>
          </div>
        </div>
      </Card>

      {fleetQuery.isLoading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-gold" />
          Loading fleet &amp; assignments…
        </Card>
      ) : assignments.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Truck className="w-5 h-5 mx-auto mb-2 text-muted-foreground/50" />
          No active assignments.
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-border/40 max-h-[640px] overflow-y-auto">
            {assignments.map((s: any, i: number) => {
              const status = s.status || "PLANNED";
              const color = statusColor(status);
              const driver = assignedDrivers[s.id] || s.driverName || "";
              const busy = assigning[s.id];
              const coldChain = s.trade?.coldChain;
              return (
                <div key={s.id} className="p-4 hover:bg-muted/30">
                  <div className="flex items-start gap-3 mb-3">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${coldChain ? "bg-sky-500/15" : "bg-orange-500/15"}`}
                    >
                      {coldChain ? (
                        <Container className="w-4 h-4 text-sky-400" />
                      ) : (
                        <Package className="w-4 h-4 text-orange-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-xs font-semibold">
                          #{i + 1} · Container {s.containerNo || "—"}
                        </p>
                        {coldChain && (
                          <Badge
                            variant="outline"
                            className="text-[0.6rem] py-0 px-1.5 border-sky-400/40 text-sky-400"
                          >
                            COLD
                          </Badge>
                        )}
                      </div>
                      <p className="text-[0.6rem] text-muted-foreground font-mono mt-0.5">
                        {s.ustn?.slice(0, 24)}…
                      </p>
                      <p className="text-[0.65rem] text-muted-foreground mt-0.5">
                        {s.trade?.seller?.legalName}
                      </p>
                    </div>
                    <Badge
                      variant="outline"
                      className="text-[0.6rem]"
                      style={{ color, borderColor: `${color}55` }}
                    >
                      {status.replace(/_/g, " ")}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3 pl-12">
                    <div>
                      <p className="text-[0.55rem] text-muted-foreground">Origin</p>
                      <p className="font-medium">{s.originPort || "—"}</p>
                    </div>
                    <div>
                      <p className="text-[0.55rem] text-muted-foreground">Destination</p>
                      <p className="font-medium">{s.destPort || "—"}</p>
                    </div>
                    <div>
                      <p className="text-[0.55rem] text-muted-foreground">ETD</p>
                      <p className="font-medium">{fmtDate(s.etd)}</p>
                    </div>
                    <div>
                      <p className="text-[0.55rem] text-muted-foreground">ETA</p>
                      <p className="font-medium">{fmtDate(s.eta)}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pl-12 flex-wrap">
                    {drivers.length === 0 ? (
                      <p className="text-[0.65rem] text-muted-foreground">
                        No drivers in registry — use “Add Driver” above.
                      </p>
                    ) : (
                      <Select
                        value={driver || ""}
                        onValueChange={(v) => assignDriver(s.id, v)}
                        disabled={busy}
                      >
                        <SelectTrigger className="h-7 text-xs w-44">
                          <SelectValue placeholder="Assign driver…" />
                        </SelectTrigger>
                        <SelectContent>
                          {drivers.map((d: any) => (
                            <SelectItem key={d.id} value={d.fullName} className="text-xs">
                              {d.fullName}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    )}
                    {busy && <Loader2 className="w-3 h-3 animate-spin text-gold" />}
                    {driver && (
                      <Badge
                        variant="outline"
                        className="text-[0.6rem] py-0.5 border-emerald-400/40 text-emerald-400"
                      >
                        <CheckCircle2 className="w-3 h-3 mr-1" /> {s.driverName && !assignedDrivers[s.id] ? "Persisted" : "Driver confirmed"} · {driver}
                      </Badge>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}

// ============================================================================
// SHIP Booking Requests Screen
// ============================================================================

// CG-2 fix — SHIP "Send Quote" form. Replaces the previously auto-fabricated
// (Math.random) shipping quotes. The shipping line enters vessel, voyage,
// ocean freight, THC, free days, and ETA. On submit the form POSTs to
// /api/sgtx/providers/quote (providerType: "SHIP") which writes a
// ServiceQuotation + a ShipQuote row linked to the originating ShipQuoteRequest
// (so the existing ship-quote/select Confirm/Reject flow keeps working) and
// Smart-Inboxes the seller with an "Accept Quote" CTA.
function ShipQuoteForm({
  request,
  tenantGtid,
  onSubmitDone,
}: {
  request: any;
  tenantGtid: string;
  onSubmitDone?: () => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [vessel, setVessel] = useState("");
  const [voyage, setVoyage] = useState("");
  const [oceanFreightUsd, setOceanFreightUsd] = useState("");
  const [thcUsd, setThcUsd] = useState("");
  const [freeDays, setFreeDays] = useState("7");
  const [eta, setEta] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    const ocean = Number(oceanFreightUsd);
    if (!vessel.trim() || !voyage.trim()) {
      toast.error("Vessel name and voyage number are required.");
      return;
    }
    if (!Number.isFinite(ocean) || ocean <= 0) {
      toast.error("Ocean freight is required.", { description: "Enter a positive USD amount." });
      return;
    }
    setSubmitting(true);
    try {
      const thc = Number(thcUsd) || 0;
      const totalFee = ocean + thc;
      const res = await fetch("/api/sgtx/providers/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ustn: request.ustn || undefined,
          providerGtid: tenantGtid,
          providerType: "SHIP",
          serviceType: request.baseServiceType || "OCEAN_FREIGHT",
          feeUsd: totalFee,
          validityDays: 2, // 48-hour validity — industry standard for ship quotes
          vessel: vessel.trim(),
          voyage: voyage.trim(),
          eta: eta ? new Date(eta).toISOString() : undefined,
          notes: notes || undefined,
          description: `Ship quote — vessel ${vessel.trim()} / voyage ${voyage.trim()} · ocean $${ocean} · THC $${thc} · ${freeDays || "—"} free days · ETA ${eta || "—"}`,
          // CG-2 fix extras — consumed by the route to populate the ShipQuote row:
          shipQuoteRequestId: request.id,
          thcUsd: thc,
          freeDays: Number(freeDays) || 0,
        }),
      });
      const d = await res.json();
      if (res.ok && d.ok) {
        toast.success("Quote submitted to seller", {
          description: `Quote ${d.quoteId} · $${totalFee} USD (ocean $${ocean} + THC $${thc})`,
        });
        setOpen(false);
        setVessel(""); setVoyage(""); setOceanFreightUsd(""); setThcUsd(""); setFreeDays("7"); setEta(""); setNotes("");
        queryClient.invalidateQueries({ queryKey: ["ship-quote-list", tenantGtid] });
        onSubmitDone?.();
      } else {
        toast.error(d.error || "Could not submit quote", { description: d.reason || "" });
      }
    } catch (e: any) {
      toast.error("Network error submitting quote", { description: e?.message || "" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-3">
      {!open ? (
        <Button
          size="sm"
          className="bg-gold-gradient text-sovereign h-8 text-xs"
          onClick={() => setOpen(true)}
        >
          <Send className="w-3 h-3 mr-1" /> Submit Quote
        </Button>
      ) : (
        <div className="p-3 rounded-lg bg-gold/5 border border-gold/20 space-y-2">
          <p className="text-[0.6rem] tracking-widest text-gold uppercase font-semibold">
            Submit Shipping Quote
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div className="col-span-2 sm:col-span-1">
              <Label className="text-[0.6rem]">Vessel name *</Label>
              <Input value={vessel} onChange={e => setVessel(e.target.value)} placeholder="MSC Amsterdam" className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[0.6rem]">Voyage no. *</Label>
              <Input value={voyage} onChange={e => setVoyage(e.target.value)} placeholder="MA245R" className="h-8 text-xs font-mono" />
            </div>
            <div>
              <Label className="text-[0.6rem]">ETA</Label>
              <Input type="date" value={eta} onChange={e => setEta(e.target.value)} className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[0.6rem]">Ocean freight (USD) *</Label>
              <Input type="number" min={0} step="0.01" value={oceanFreightUsd} onChange={e => setOceanFreightUsd(e.target.value)} placeholder="4200.00" className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[0.6rem]">THC (USD)</Label>
              <Input type="number" min={0} step="0.01" value={thcUsd} onChange={e => setThcUsd(e.target.value)} placeholder="350.00" className="h-8 text-xs" />
            </div>
            <div>
              <Label className="text-[0.6rem]">Free days</Label>
              <Input type="number" min={0} value={freeDays} onChange={e => setFreeDays(e.target.value)} placeholder="7" className="h-8 text-xs" />
            </div>
          </div>
          <div>
            <Label className="text-[0.6rem]">Notes (optional)</Label>
            <Textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Transhipment route, documentation cut-off, special equipment, etc."
              className="min-h-[44px] text-xs"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-gold-gradient text-sovereign h-8 text-xs"
              onClick={submit}
              disabled={submitting || !vessel.trim() || !voyage.trim() || !oceanFreightUsd.trim()}
            >
              {submitting
                ? <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Submitting…</>
                : <><Send className="w-3 h-3 mr-1" /> Submit Quote</>}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function BookingRequestsScreen({ tenantGtid }: { tenantGtid: string }) {
  const queryClient = useQueryClient();
  const [actingOn, setActingOn] = useState<Record<string, "CONFIRM" | "REJECT" | null>>({});

  const { data, isLoading } = useQuery({
    queryKey: ["ship-quote-list", tenantGtid],
    queryFn: async () => {
      const r = await fetch(
        `/api/sgtx/ship-quote/list?shipper=${encodeURIComponent(tenantGtid)}`,
      );
      if (!r.ok) return { requests: [] as any[], quotes: [] as any[] };
      return r.json();
    },
    enabled: !!tenantGtid,
  });

  const requests: any[] = data?.requests || [];
  const quotes: any[] = data?.quotes || [];

  const decide = async (quoteId: string, decision: "CONFIRM" | "REJECT") => {
    setActingOn((prev) => ({ ...prev, [quoteId]: decision }));
    try {
      const r = await fetch("/api/sgtx/ship-quote/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quoteId, decision }),
      });
      if (!r.ok) {
        const t = await r.text();
        throw new Error(t || `HTTP ${r.status}`);
      }
      if (decision === "CONFIRM") {
        toast.success("Booking confirmed.", {
          description: "Commitment recorded. Trader will be notified.",
        });
      } else {
        toast.info("Booking rejected.", { description: "Quote withdrawn from selection." });
      }
      queryClient.invalidateQueries({ queryKey: ["ship-quote-list", tenantGtid] });
    } catch (e: any) {
      toast.error("Action failed.", { description: e.message });
    } finally {
      setActingOn((prev) => ({ ...prev, [quoteId]: null }));
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Booking Requests"
        subtitle={`${requests.length} inbound request(s) · ${quotes.length} quote(s) submitted`}
      />

      {isLoading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-gold" />
          Loading booking requests…
        </Card>
      ) : requests.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Ship className="w-5 h-5 mx-auto mb-2 text-muted-foreground/50" />
          No booking requests targeting this shipping line yet.
          <p className="text-[0.65rem] mt-1">
            Requests appear here when traders submit Mode C ship-quote requests targeting your line.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {requests.map((req: any) => {
            const reqQuotes = quotes.filter((q: any) => q.requestId === req.id);
            const containers = (() => {
              try {
                return JSON.parse(req.containerDetails || "{}");
              } catch {
                return {} as any;
              }
            })();
            const addOns: string[] = (() => {
              try {
                return JSON.parse(req.addOnServices || "[]");
              } catch {
                return [];
              }
            })();
            const bestRate =
              reqQuotes.length > 0
                ? fmtUsd(Math.min(...reqQuotes.map((q: any) => q.totalFee)))
                : "—";
            return (
              <Card key={req.id} className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <p className="text-sm font-semibold">
                      {req.baseServiceType} · {req.originPort} → {req.destinationPort}
                    </p>
                    <p className="text-[0.6rem] text-muted-foreground font-mono mt-0.5">
                      {req.ustn?.slice(0, 24) || "No USTN"}…
                    </p>
                    <p className="text-[0.6rem] text-muted-foreground mt-0.5">
                      Requested by {req.sellerGtid} · {fmtDate(req.createdAt)}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[0.6rem]"
                    style={{
                      color: statusColor(req.status),
                      borderColor: `${statusColor(req.status)}55`,
                    }}
                  >
                    {req.status}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
                  <div>
                    <p className="text-[0.55rem] text-muted-foreground">Container</p>
                    <p className="font-medium">
                      {containers.type || "—"} × {containers.count || 1}
                    </p>
                  </div>
                  <div>
                    <p className="text-[0.55rem] text-muted-foreground">Add-on services</p>
                    <p className="font-medium">{addOns.length ? addOns.join(", ") : "None"}</p>
                  </div>
                  <div>
                    <p className="text-[0.55rem] text-muted-foreground">Quotes submitted</p>
                    <p className="font-medium">{reqQuotes.length}</p>
                  </div>
                  <div>
                    <p className="text-[0.55rem] text-muted-foreground">Best rate</p>
                    <p className="font-medium">{bestRate}</p>
                  </div>
                </div>

                {/* CG-2 fix — SHIP "Send Quote" form. Shown when this line has
                    not yet submitted a quote for the request (or wants to submit
                    another). The previously auto-fabricated Math.random() quotes
                    have been removed from /api/sgtx/ship-quote/request. */}
                {!reqQuotes.some((q: any) => q.shipperLineGtid === tenantGtid) && (
                  <ShipQuoteForm request={req} tenantGtid={tenantGtid} />
                )}

                {reqQuotes.length > 0 && (
                  <div className="space-y-1.5 mt-3">
                    {reqQuotes.map((q: any) => {
                      const confirmed = q.selected === true;
                      const acting = actingOn[q.id];
                      return (
                        <div
                          key={q.id}
                          className="flex items-center gap-3 p-2 rounded-lg bg-muted/20 text-xs"
                        >
                          <Ship className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium">
                              Quote {q.id.slice(-6)} · {fmtUsd(q.totalFee)}
                            </p>
                            <p className="text-[0.6rem] text-muted-foreground">
                              Base {fmtUsd(q.baseFee)} · valid {q.validityHours}h · submitted{" "}
                              {fmtDate(q.submittedAt)}
                            </p>
                          </div>
                          {confirmed ? (
                            <Badge
                              variant="outline"
                              className="text-[0.6rem] py-0.5 border-emerald-400/40 text-emerald-400"
                            >
                              <CheckCircle2 className="w-3 h-3 mr-1" /> Confirmed
                            </Badge>
                          ) : (
                            <div className="flex gap-1.5">
                              <Button
                                size="sm"
                                className="bg-gold-gradient text-sovereign h-7 text-xs"
                                disabled={!!acting}
                                onClick={() => decide(q.id, "CONFIRM")}
                              >
                                {acting === "CONFIRM" ? (
                                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3 mr-1" />
                                )}
                                Confirm
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs"
                                disabled={!!acting}
                                onClick={() => decide(q.id, "REJECT")}
                              >
                                {acting === "REJECT" ? (
                                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                ) : (
                                  <XCircle className="w-3 h-3 mr-1" />
                                )}
                                Reject
                              </Button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============ Warehouse Dashboard (LSP — Part 9.1) ============
// DYNAMIZATION: every figure now comes from GET /api/sgtx/warehouse/overview
// (real WarehouseReceipt / WarehouseInventoryItem / WarehouseMovement data).
// The previous "68% utilisation", "0 temperature alerts" and static 4-zone
// table were hardcoded. The tab also drives the §22 E2E flow now:
// register warehouse → schedule dock appointment → arrive & receive.
export function WarehouseDashboardScreen({ data, tenantGtid }: { data?: any; tenantGtid?: string }) {
  const queryClient = useQueryClient();
  const operatorGtid = tenantGtid || data?.tenant?.gtid || "";
  const [regForm, setRegForm] = useState({ name: "", city: "", countryCode: "EG", dockDoors: "4" });
  const [registering, setRegistering] = useState(false);
  const [schedFor, setSchedFor] = useState<string | null>(null); // ustn being scheduled
  const [schedForm, setSchedForm] = useState({ windowStart: "", windowEnd: "", dockDoor: "1" });
  const [scheduling, setScheduling] = useState(false);
  const [receiving, setReceiving] = useState<Record<string, boolean>>({});

  const overviewQuery = useQuery({
    queryKey: ["warehouse-overview", operatorGtid],
    queryFn: async () => {
      const r = await fetch(`/api/sgtx/warehouse/overview?operator=${encodeURIComponent(operatorGtid)}`);
      if (!r.ok) return null;
      return r.json();
    },
    enabled: !!operatorGtid,
  });
  const warehouses: any[] = overviewQuery.data?.warehouses || [];
  const wh: any = warehouses[0];
  const inbound: any[] = (data?.shipmentsCarrier || []).filter(
    (s: any) => !["DELIVERED", "RELEASED"].includes(s.status || ""),
  );

  const registerWarehouse = async () => {
    if (!regForm.name.trim() || !regForm.countryCode.trim()) {
      toast.error("Warehouse name and country code are required.");
      return;
    }
    setRegistering(true);
    try {
      const gtid = `SGXX-${regForm.countryCode.toUpperCase()}-WHS-${Date.now().toString(36).slice(-6).toUpperCase()}`;
      const r = await fetch("/api/sgtx/warehouse/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gtid,
          name: regForm.name.trim(),
          countryCode: regForm.countryCode.toUpperCase().slice(0, 2),
          city: regForm.city.trim() || undefined,
          operatorGtid: operatorGtid,
          dockDoors: Number(regForm.dockDoors) || 1,
        }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.success("Warehouse registered.", { description: `${regForm.name.trim()} · ${gtid}` });
        setRegForm({ name: "", city: "", countryCode: "EG", dockDoors: "4" });
        queryClient.invalidateQueries({ queryKey: ["warehouse-overview", operatorGtid] });
      } else {
        toast.error(d.error || "Could not register warehouse");
      }
    } catch (e: any) {
      toast.error("Network error registering warehouse.", { description: e?.message || "" });
    } finally {
      setRegistering(false);
    }
  };

  const scheduleAppointment = async () => {
    if (!wh || !schedFor) return;
    const start = schedForm.windowStart ? new Date(schedForm.windowStart).toISOString() : new Date().toISOString();
    const end = schedForm.windowEnd ? new Date(schedForm.windowEnd).toISOString() : new Date(Date.now() + 2 * 3600_000).toISOString();
    setScheduling(true);
    try {
      const r = await fetch("/api/sgtx/warehouse/appointment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          warehouseId: wh.id,
          ustn: schedFor,
          appointmentWindowStart: start,
          appointmentWindowEnd: end,
          dockDoor: schedForm.dockDoor || "1",
          carrierGtid: operatorGtid,
          quantity: 1,
          uom: "CONTAINER",
        }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.success("Dock appointment scheduled.", { description: `USTN ${schedFor} · door ${schedForm.dockDoor || "1"} (receipt ${String(d.receiptId || "").slice(-8)})` });
        setSchedFor(null);
        setSchedForm({ windowStart: "", windowEnd: "", dockDoor: "1" });
        queryClient.invalidateQueries({ queryKey: ["warehouse-overview", operatorGtid] });
      } else {
        toast.error(d.error || "Could not schedule appointment", { description: d.reason || d.code || "" });
      }
    } catch (e: any) {
      toast.error("Network error scheduling appointment.", { description: e?.message || "" });
    } finally {
      setScheduling(false);
    }
  };

  const receiveShipment = async (receiptId: string, ustn: string) => {
    setReceiving((prev) => ({ ...prev, [receiptId]: true }));
    try {
      const r = await fetch("/api/sgtx/warehouse/receive", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiptId,
          actorGtid: operatorGtid,
          condition: "GOOD",
        }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.success("Arrival recorded — receipt received.", { description: `USTN ${ustn} · ${d.status || "RECEIVED"}` });
        queryClient.invalidateQueries({ queryKey: ["warehouse-overview", operatorGtid] });
      } else {
        toast.error(d.error || "Receive failed", { description: d.reason || d.code || "" });
      }
    } catch (e: any) {
      toast.error("Network error receiving shipment.", { description: e?.message || "" });
    } finally {
      setReceiving((prev) => ({ ...prev, [receiptId]: false }));
    }
  };

  if (overviewQuery.isLoading) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Warehouse Dashboard" subtitle="Inbound/outbound · storage · movements" />
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-gold" />
          Loading warehouse state…
        </Card>
      </div>
    );
  }

  if (!wh) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Warehouse Dashboard" subtitle="Inbound/outbound · storage · movements" />
        <Card className="p-4">
          <h3 className="font-semibold text-sm mb-1">Register Your First Warehouse</h3>
          <p className="text-xs text-muted-foreground mb-3">
            No warehouse is registered for this operator yet. Registering a facility unlocks the §22 flow:
            dock appointments → arrival &amp; receiving → inspection &amp; put-away → movements.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <Label className="text-[0.6rem]">Facility name *</Label>
              <Input className="h-8 text-xs" value={regForm.name} onChange={(e) => setRegForm((f) => ({ ...f, name: e.target.value }))} placeholder="Alexandria Cold Hub" />
            </div>
            <div>
              <Label className="text-[0.6rem]">City</Label>
              <Input className="h-8 text-xs" value={regForm.city} onChange={(e) => setRegForm((f) => ({ ...f, city: e.target.value }))} placeholder="Alexandria" />
            </div>
            <div>
              <Label className="text-[0.6rem]">Country *</Label>
              <Input className="h-8 text-xs uppercase" maxLength={2} value={regForm.countryCode} onChange={(e) => setRegForm((f) => ({ ...f, countryCode: e.target.value }))} placeholder="EG" />
            </div>
            <div>
              <Label className="text-[0.6rem]">Dock doors</Label>
              <Input type="number" min={1} className="h-8 text-xs" value={regForm.dockDoors} onChange={(e) => setRegForm((f) => ({ ...f, dockDoors: e.target.value }))} />
            </div>
          </div>
          <Button size="sm" className="bg-gold-gradient text-sovereign h-8 mt-3" onClick={registerWarehouse} disabled={registering || !regForm.name.trim() || !regForm.countryCode.trim()}>
            {registering ? <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" /> : <Plus className="w-3.5 h-3.5 mr-1" />} Register Warehouse
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeader title="Warehouse Dashboard" subtitle={`${wh.name}${wh.city ? ` · ${wh.city}` : ""} · dock doors ${wh.dockDoors}`} />
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <Card className="p-4">
          <p className="text-[0.6rem] text-muted-foreground uppercase">Inbound Shipments</p>
          <p className="text-2xl font-bold text-gold">{inbound.length}</p>
          <p className="text-[0.6rem] text-muted-foreground mt-1">Carrier assignments in progress</p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.6rem] text-muted-foreground uppercase">Units on Hand</p>
          <p className="text-2xl font-bold text-gold">{wh.inventory?.unitsOnHand ?? 0}</p>
          <p className="text-[0.6rem] text-muted-foreground mt-1">{wh.inventory?.distinctSkus ?? 0} distinct SKU(s)</p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.6rem] text-muted-foreground uppercase">Condition Alerts</p>
          <p className={`text-2xl font-bold ${wh.alertCount > 0 ? "text-amber-400" : "text-emerald-400"}`}>{wh.alertCount ?? 0}</p>
          <p className="text-[0.6rem] text-muted-foreground mt-1">{wh.alertCount > 0 ? "Damaged / quarantined items" : "No damage or quarantine flags"}</p>
        </Card>
        <Card className="p-4">
          <p className="text-[0.6rem] text-muted-foreground uppercase">Quarantined</p>
          <p className="text-2xl font-bold text-gold">{wh.inventory?.quarantined ?? 0}</p>
          <p className="text-[0.6rem] text-muted-foreground mt-1">{wh.inventory?.dispatched ?? 0} dispatched historically</p>
        </Card>
      </div>

      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-3">Inbound Shipments — schedule dock appointment</h3>
        {inbound.length === 0 ? (
          <p className="text-xs text-muted-foreground">No inbound carrier assignments. Warehouse is ready to receive.</p>
        ) : (
          <div className="space-y-2">
            {inbound.map((s: any) => (
              <div key={s.id} className="p-2 rounded-lg bg-muted/20">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-xs font-medium font-mono">{s.ustn}</p>
                    <p className="text-[0.6rem] text-muted-foreground">
                      Container {s.containerNo || "—"} · {s.originPort || "—"} → {s.destPort || "—"} · ETA {fmtDate(s.eta)}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" className="h-6 text-[0.6rem]" onClick={() => setSchedFor(schedFor === s.ustn ? null : s.ustn)}>
                    Schedule
                  </Button>
                </div>
                {schedFor === s.ustn && (
                  <div className="mt-2 p-3 rounded-lg bg-gold/5 border border-gold/20 space-y-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div>
                        <Label className="text-[0.6rem]">Window start</Label>
                        <Input type="datetime-local" className="h-8 text-xs" value={schedForm.windowStart} onChange={(e) => setSchedForm((f) => ({ ...f, windowStart: e.target.value }))} />
                      </div>
                      <div>
                        <Label className="text-[0.6rem]">Window end</Label>
                        <Input type="datetime-local" className="h-8 text-xs" value={schedForm.windowEnd} onChange={(e) => setSchedForm((f) => ({ ...f, windowEnd: e.target.value }))} />
                      </div>
                      <div>
                        <Label className="text-[0.6rem]">Dock door</Label>
                        <Input type="number" min={1} max={wh.dockDoors || 1} className="h-8 text-xs" value={schedForm.dockDoor} onChange={(e) => setSchedForm((f) => ({ ...f, dockDoor: e.target.value }))} />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button size="sm" className="bg-gold-gradient text-sovereign h-7 text-xs" onClick={scheduleAppointment} disabled={scheduling}>
                        {scheduling ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <CheckCircle2 className="w-3 h-3 mr-1" />} Confirm Appointment
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-3">Dock Receipts</h3>
        {(wh.receipts || []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No receipts yet — schedule an inbound shipment above.</p>
        ) : (
          <div className="space-y-2">
            {wh.receipts.map((r: any) => (
              <div key={r.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/20">
                <div>
                  <p className="text-xs font-medium font-mono">{r.ustn}{r.asnRef ? ` · ASN ${r.asnRef}` : ""}</p>
                  <p className="text-[0.6rem] text-muted-foreground">
                    Door {r.dockDoor || "—"} · created {fmtDate(r.createdAt)}{r.condition ? ` · condition ${r.condition}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="text-[0.55rem] text-gold border-gold/30">{r.status}</Badge>
                  {r.status === "SCHEDULED" && (
                    <Button size="sm" className="bg-gold-gradient text-sovereign h-6 text-[0.6rem]" disabled={receiving[r.id]} onClick={() => receiveShipment(r.id, r.ustn)}>
                      {receiving[r.id] ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <PackageCheck className="w-3 h-3 mr-1" />} Arrive &amp; Receive
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-3">Storage Zones</h3>
        {(wh.zones || []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No inventory yet — zones appear once received cargo is inspected and put away.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {wh.zones.map((z: any) => (
              <div key={z.zone} className="p-3 rounded-lg bg-muted/20">
                <p className="text-[0.6rem] font-medium">{z.zone}</p>
                <p className="text-sm font-bold text-gold">{z.skus} SKU(s)</p>
                <p className="text-[0.55rem] text-muted-foreground mt-1">{z.units} units on hand</p>
                <Badge variant="outline" className={`text-[0.5rem] mt-1 ${z.quarantined > 0 ? "text-amber-400 border-amber-500/30" : "text-emerald-400 border-emerald-500/30"}`}>
                  {z.quarantined > 0 ? `${z.quarantined} QUARANTINED` : "OK"}
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-3">Recent Movements</h3>
        {(wh.movements || []).length === 0 ? (
          <p className="text-xs text-muted-foreground">No movements recorded yet.</p>
        ) : (
          <div className="space-y-1.5 max-h-56 overflow-y-auto">
            {wh.movements.map((m: any) => (
              <div key={m.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/20 text-xs">
                <div>
                  <p className="font-medium font-mono">{m.ustn}</p>
                  <p className="text-[0.6rem] text-muted-foreground">{m.movementType}{m.toLocation ? ` → ${m.toLocation}` : ""}</p>
                </div>
                <p className="text-[0.6rem] text-muted-foreground">{fmtDate(m.timestamp)}</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      {(wh.alerts || []).length > 0 && (
        <Card className="p-4 border-amber-500/30">
          <h3 className="font-semibold text-sm mb-2 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-400" /> Condition Alerts
          </h3>
          <ul className="text-xs text-muted-foreground space-y-1">
            {wh.alerts.map((a: string, i: number) => (
              <li key={i}>· {a}</li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

// ============ Contract Rate Manager (SHIP — Part 9.2) ============
// DYNAMIZATION: rates come from the real ShipContractRate table via
// /api/sgtx/ship/contract-rates (GET/POST/PATCH/DELETE). Add, edit and
// deactivate are persisted — the previous version kept a hardcoded 3-row
// demo table with a toast-only "Save Rate" and a dead "Edit" button.
export function ContractRateManagerScreen({ tenantGtid }: { tenantGtid?: string }) {
  const queryClient = useQueryClient();
  const carrierGtid = tenantGtid || "";
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actingId, setActingId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    counterpartyGtid: "",
    originPort: "",
    destPort: "",
    containerType: "40HC",
    rateUsd: "",
    validUntil: "",
    notes: "",
  });

  const ratesQuery = useQuery({
    queryKey: ["ship-contract-rates", carrierGtid],
    queryFn: async () => {
      const r = await fetch(`/api/sgtx/ship/contract-rates?carrier=${encodeURIComponent(carrierGtid)}&includeInactive=1`);
      if (!r.ok) return null;
      return r.json();
    },
    enabled: !!carrierGtid,
  });
  const rates: any[] = ratesQuery.data?.rates || [];

  const saveRate = async () => {
    const rateUsd = Number(form.rateUsd);
    if (!form.originPort.trim() || !form.destPort.trim()) {
      toast.error("Origin and destination ports are required.");
      return;
    }
    if (!Number.isFinite(rateUsd) || rateUsd <= 0) {
      toast.error("Rate must be a positive USD amount.");
      return;
    }
    setSaving(true);
    try {
      const r = await fetch("/api/sgtx/ship/contract-rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carrierGtid,
          counterpartyGtid: form.counterpartyGtid.trim() || null,
          originPort: form.originPort.trim(),
          destPort: form.destPort.trim(),
          containerType: form.containerType,
          rateUsd,
          validUntil: form.validUntil || null,
          notes: form.notes.trim() || null,
        }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.success("Contract rate added.", { description: `${form.originPort.toUpperCase()} → ${form.destPort.toUpperCase()} · $${rateUsd}/${form.containerType}` });
        setShowAdd(false);
        setForm({ counterpartyGtid: "", originPort: "", destPort: "", containerType: "40HC", rateUsd: "", validUntil: "", notes: "" });
        queryClient.invalidateQueries({ queryKey: ["ship-contract-rates", carrierGtid] });
      } else {
        toast.error(d.error || "Could not save rate");
      }
    } catch (e: any) {
      toast.error("Network error saving rate.", { description: e?.message || "" });
    } finally {
      setSaving(false);
    }
  };

  const updateRate = async (rate: any) => {
    const rateUsd = Number(rate.editRateUsd);
    if (!Number.isFinite(rateUsd) || rateUsd <= 0) {
      toast.error("Rate must be a positive USD amount.");
      return;
    }
    setActingId(rate.id);
    try {
      const r = await fetch("/api/sgtx/ship/contract-rates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: rate.id,
          carrierGtid,
          counterpartyGtid: rate.editCounterparty?.trim() || null,
          originPort: rate.editOrigin?.trim(),
          destPort: rate.editDest?.trim(),
          containerType: rate.editType,
          rateUsd,
          validUntil: rate.editValidUntil || null,
        }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.success("Rate updated.", { description: `${rate.editOrigin?.toUpperCase()} → ${rate.editDest?.toUpperCase()} · $${rateUsd}` });
        setEditingId(null);
        queryClient.invalidateQueries({ queryKey: ["ship-contract-rates", carrierGtid] });
      } else {
        toast.error(d.error || "Could not update rate");
      }
    } catch (e: any) {
      toast.error("Network error updating rate.", { description: e?.message || "" });
    } finally {
      setActingId(null);
    }
  };

  const deactivateRate = async (id: string) => {
    setActingId(id);
    try {
      const r = await fetch(`/api/sgtx/ship/contract-rates?id=${encodeURIComponent(id)}&carrier=${encodeURIComponent(carrierGtid)}`, { method: "DELETE" });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.info("Rate deactivated.");
        queryClient.invalidateQueries({ queryKey: ["ship-contract-rates", carrierGtid] });
      } else {
        toast.error(d.error || "Could not deactivate rate");
      }
    } catch (e: any) {
      toast.error("Network error deactivating rate.", { description: e?.message || "" });
    } finally {
      setActingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <SectionHeader title="Contract Rate Manager" subtitle="Private contract rates per seller · negotiated freight rates" />
      <div className="flex justify-end">
        <Button size="sm" className="bg-gold-gradient text-sovereign h-8" onClick={() => setShowAdd(!showAdd)}><Plus className="w-3.5 h-3.5 mr-1" />Add Rate</Button>
      </div>
      {showAdd && (
        <Card className="p-4 space-y-3">
          <h3 className="font-semibold text-sm">New Contract Rate</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <Label className="text-[0.6rem]">Seller GTID (blank = general rate)</Label>
              <Input className="h-8 text-xs font-mono" value={form.counterpartyGtid} onChange={(e) => setForm((f) => ({ ...f, counterpartyGtid: e.target.value }))} placeholder="SGTX-EG-TRD-..." />
            </div>
            <div>
              <Label className="text-[0.6rem]">Route *</Label>
              <div className="flex gap-1">
                <Input className="h-8 text-xs uppercase" value={form.originPort} onChange={(e) => setForm((f) => ({ ...f, originPort: e.target.value }))} placeholder="EGALX" />
                <span className="text-xs text-muted-foreground self-center">→</span>
                <Input className="h-8 text-xs uppercase" value={form.destPort} onChange={(e) => setForm((f) => ({ ...f, destPort: e.target.value }))} placeholder="DEHAM" />
              </div>
            </div>
            <div>
              <Label className="text-[0.6rem]">Container type</Label>
              <Select value={form.containerType} onValueChange={(v) => setForm((f) => ({ ...f, containerType: v }))}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["20ST", "40HC", "40ST"].map((t) => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[0.6rem]">Rate (USD) *</Label>
              <Input type="number" min={0} step="0.01" className="h-8 text-xs" value={form.rateUsd} onChange={(e) => setForm((f) => ({ ...f, rateUsd: e.target.value }))} placeholder="4200.00" />
            </div>
            <div>
              <Label className="text-[0.6rem]">Valid until</Label>
              <Input type="date" className="h-8 text-xs" value={form.validUntil} onChange={(e) => setForm((f) => ({ ...f, validUntil: e.target.value }))} />
            </div>
            <div>
              <Label className="text-[0.6rem]">Notes</Label>
              <Input className="h-8 text-xs" value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="Transhipment route, cut-offs…" />
            </div>
          </div>
          <Button size="sm" className="bg-gold-gradient text-sovereign h-7" onClick={saveRate} disabled={saving || !form.rateUsd.trim()}>{saving ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <CheckCircle2 className="w-3 h-3 mr-1" />} Save Rate</Button>
        </Card>
      )}
      {ratesQuery.isLoading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-gold" />
          Loading contract rates…
        </Card>
      ) : rates.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          <Ship className="w-5 h-5 mx-auto mb-2 text-muted-foreground/50" />
          No contract rates yet.
          <p className="text-[0.65rem] mt-1">Add your first negotiated rate with “Add Rate” — it will be stored in the ShipContractRate registry and can be edited or deactivated later.</p>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto scroll-gold">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-border text-[0.6rem] text-muted-foreground uppercase">
                <th className="text-left px-4 py-2">Seller</th>
                <th className="text-left px-3 py-2">Route</th>
                <th className="text-left px-3 py-2">Type</th>
                <th className="text-right px-3 py-2">Rate</th>
                <th className="text-left px-3 py-2">Valid Until</th>
                <th className="text-left px-3 py-2">Status</th>
                <th className="text-left px-3 py-2">Actions</th>
              </tr></thead>
              <tbody>
                {rates.map(r => {
                  const editing = editingId === r.id;
                  return (
                    <tr key={r.id} className="border-b border-border/40 hover:bg-muted/20">
                      <td className="px-4 py-3 text-xs">
                        {editing ? (
                          <Input className="h-7 text-xs font-mono" defaultValue={r.counterpartyGtid || ""} onChange={(e) => (r.editCounterparty = e.target.value)} placeholder="(general rate)" />
                        ) : (
                          r.counterpartyName || r.counterpartyGtid || <span className="text-muted-foreground">General rate</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs font-mono">
                        {editing ? (
                          <div className="flex gap-1">
                            <Input className="h-7 text-xs uppercase w-20" defaultValue={r.originPort} onChange={(e) => (r.editOrigin = e.target.value)} />
                            <span className="self-center text-muted-foreground">→</span>
                            <Input className="h-7 text-xs uppercase w-20" defaultValue={r.destPort} onChange={(e) => (r.editDest = e.target.value)} />
                          </div>
                        ) : (
                          `${r.originPort} → ${r.destPort}`
                        )}
                      </td>
                      <td className="px-3 py-3">
                        {editing ? (
                          <Select defaultValue={r.containerType} onValueChange={(v) => (r.editType = v)}>
                            <SelectTrigger className="h-7 text-xs w-20"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {["20ST", "40HC", "40ST"].map((t) => <SelectItem key={t} value={t} className="text-xs">{t}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        ) : (
                          <Badge variant="outline" className="text-[0.55rem] text-gold border-gold/30">{r.containerType}</Badge>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right text-xs font-semibold text-gold">
                        {editing ? (
                          <Input className="h-7 text-xs w-24 text-right" type="number" min={0} step="0.01" defaultValue={r.rateUsd} onChange={(e) => (r.editRateUsd = e.target.value)} />
                        ) : (
                          `${fmtUsd(r.rateUsd)}/${r.containerType}`
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-muted-foreground">
                        {editing ? (
                          <Input className="h-7 text-xs w-32" type="date" defaultValue={r.validUntil ? String(r.validUntil).slice(0, 10) : ""} onChange={(e) => (r.editValidUntil = e.target.value)} />
                        ) : (
                          r.validUntil ? String(r.validUntil).slice(0, 10) : "Indefinite"
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <Badge variant="outline" className={`text-[0.55rem] ${r.active ? "text-emerald-400 border-emerald-500/30" : "text-muted-foreground border-border"}`}>
                          {r.active ? "ACTIVE" : "INACTIVE"}
                        </Badge>
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex gap-1.5">
                          {editing ? (
                            <>
                              <Button size="sm" variant="outline" className="h-6 text-[0.6rem]" onClick={() => setEditingId(null)} disabled={actingId === r.id}>Cancel</Button>
                              <Button size="sm" className="bg-gold-gradient text-sovereign h-6 text-[0.6rem]" onClick={() => updateRate(r)} disabled={actingId === r.id}>
                                {actingId === r.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <CheckCircle2 className="w-3 h-3 mr-1" />} Save
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button size="sm" variant="outline" className="h-6 text-[0.6rem]" onClick={() => setEditingId(r.id)}>Edit</Button>
                              {r.active && (
                                <Button size="sm" variant="outline" className="h-6 text-[0.6rem] text-amber-500 border-amber-500/30" onClick={() => deactivateRate(r.id)} disabled={actingId === r.id}>
                                  {actingId === r.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <XCircle className="w-3 h-3 mr-1" />} Deactivate
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

// ============ Re-inspection Requests (QC — Part 9.4) ============
// DYNAMIZATION: the request form now POSTs to /api/sgtx/reinspection
// (ReInspectionRequest + QC inbox notification) and the request queue below
// is the real GET list — previously both buttons were toast-only stubs.
export function ReInspectionScreen({ data, tenantGtid }: { data?: any; tenantGtid?: string }) {
  const queryClient = useQueryClient();
  const qcInspections = data?.qcInspections || [];
  const [form, setForm] = useState({ ustn: "", originalInspectionId: "", reason: "" });
  const [submitting, setSubmitting] = useState(false);
  const [acting, setActing] = useState<string | null>(null);

  const requestsQuery = useQuery({
    queryKey: ["reinspection-requests"],
    queryFn: async () => {
      const r = await fetch("/api/sgtx/reinspection");
      if (!r.ok) return { requests: [] };
      return r.json();
    },
  });
  const requests: any[] = requestsQuery.data?.requests || [];

  const submitRequest = async (payload?: { ustn: string; originalInspectionId: string }) => {
    const ustn = payload?.ustn || form.ustn.trim();
    const originalInspectionId = payload?.originalInspectionId || form.originalInspectionId.trim();
    const reason = form.reason.trim() || "Re-inspection requested from QC portal";
    if (!ustn || !tenantGtid) {
      toast.error("USTN is required.");
      return;
    }
    setSubmitting(true);
    try {
      const r = await fetch("/api/sgtx/reinspection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ustn, originalInspectionId, requestedByGtid: tenantGtid, reason }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        toast.success("Re-inspection request submitted.", {
          description: `USTN ${ustn}${originalInspectionId ? ` · original inspection ${String(originalInspectionId).slice(-8)}` : ""} — QC notified.`,
        });
        setForm({ ustn: "", originalInspectionId: "", reason: "" });
        queryClient.invalidateQueries({ queryKey: ["reinspection-requests"] });
      } else {
        toast.error(d.error || "Could not submit request");
      }
    } catch (e: any) {
      toast.error("Network error submitting request.", { description: e?.message || "" });
    } finally {
      setSubmitting(false);
    }
  };

  const statusColors: Record<string, string> = {
    PENDING: "text-amber-400 border-amber-500/30",
    SCHEDULED: "text-sky-400 border-sky-500/30",
    COMPLETED: "text-emerald-400 border-emerald-500/30",
    REJECTED: "text-red-400 border-red-500/30",
  };

  return (
    <div className="space-y-4">
      <SectionHeader title="Re-inspection Requests" subtitle="Request re-inspection · dispute previous QC verdict · track resolution" />
      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-3">Request New Re-inspection</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <Label className="text-[0.6rem]">USTN *</Label>
            <Input className="h-8 text-xs font-mono" value={form.ustn} onChange={(e) => setForm((f) => ({ ...f, ustn: e.target.value }))} placeholder="SGTX-..." />
          </div>
          <div>
            <Label className="text-[0.6rem]">Original Inspection ID</Label>
            <Input className="h-8 text-xs" value={form.originalInspectionId} onChange={(e) => setForm((f) => ({ ...f, originalInspectionId: e.target.value }))} placeholder="(auto from list) or QC-..." />
          </div>
          <div>
            <Label className="text-[0.6rem]">Reason</Label>
            <Input className="h-8 text-xs" value={form.reason} onChange={(e) => setForm((f) => ({ ...f, reason: e.target.value }))} placeholder="Dispute defect classification" />
          </div>
        </div>
        <Button size="sm" className="bg-gold-gradient text-sovereign h-7 mt-3" onClick={() => submitRequest()} disabled={submitting || !form.ustn.trim()}>
          {submitting ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Send className="w-3 h-3 mr-1" />} Submit Request
        </Button>
      </Card>
      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-3">Re-inspection Request Queue</h3>
        {requestsQuery.isLoading ? (
          <div className="text-center py-4"><Loader2 className="w-4 h-4 mx-auto animate-spin text-gold" /></div>
        ) : requests.length === 0 ? (
          <p className="text-xs text-muted-foreground">No re-inspection requests yet. Submitted requests appear here with live status.</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {requests.map((rq: any) => (
              <div key={rq.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/20">
                <div>
                  <p className="text-xs font-medium font-mono">{rq.ustn}</p>
                  <p className="text-[0.6rem] text-muted-foreground">
                    Requested by {rq.requestedByGtid} · {fmtDate(rq.createdAt)}{rq.reason ? ` · ${rq.reason}` : ""}
                  </p>
                </div>
                <Badge variant="outline" className={`text-[0.55rem] ${statusColors[rq.status] || ""}`}>{rq.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
      <Card className="p-4">
        <h3 className="font-semibold text-sm mb-3">Previous Inspections Eligible for Re-inspection</h3>
        {qcInspections.length === 0 ? (
          <p className="text-xs text-muted-foreground">No QC inspections found. Inspections will appear here when available.</p>
        ) : (
          <div className="space-y-2">
            {qcInspections.map((qc: any) => (
              <div key={qc.id} className="flex items-center justify-between p-2 rounded-lg bg-muted/20">
                <div>
                  <p className="text-xs font-medium">{qc.ustn || "N/A"}</p>
                  <p className="text-[0.6rem] text-muted-foreground">Result: {qc.result || "N/A"} · Defects: {qc.defectCount || 0}</p>
                </div>
                <Button size="sm" variant="outline" className="h-6 text-[0.6rem]" disabled={acting === qc.id} onClick={() => { setForm((f) => ({ ...f, ustn: qc.ustn || "", originalInspectionId: qc.id })); submitRequest({ ustn: qc.ustn || "", originalInspectionId: qc.id }); }}>
                  {acting === qc.id ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null} Request Re-inspection
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

// ============ Physical Document Jobs (CBR — Part 9.5) ============
// DYNAMIZATION: jobs come from GET /api/sgtx/documents/broker-jobs
// (real Trade rows where this broker is assigned + physical docs required),
// actions receive / present / confirm persist via POST, "Scan QR" performs
// the real receive action with a scan hash, and a Storage tab lists cleared
// declaration packages (shelf location + retention) with return / destroy.
// The previous version rendered a hardcoded 3-job array with toast-only buttons.
export function PhysicalJobsScreen({ data, tenantGtid }: { data?: any; tenantGtid?: string }) {
  const queryClient = useQueryClient();
  const brokerGtid = tenantGtid || "";
  const [tab, setTab] = useState<"physical" | "storage">("physical");
  const [acting, setActing] = useState<string | null>(null);
  const [destroyFor, setDestroyFor] = useState<string | null>(null);
  const [destroyReason, setDestroyReason] = useState("");

  const physicalQuery = useQuery({
    queryKey: ["broker-jobs-physical", brokerGtid],
    queryFn: async () => {
      const r = await fetch(`/api/sgtx/documents/broker-jobs?brokerGtid=${encodeURIComponent(brokerGtid)}&kind=physical`);
      if (!r.ok) return { jobs: [] };
      return r.json();
    },
    enabled: !!brokerGtid && tab === "physical",
  });
  const storageQuery = useQuery({
    queryKey: ["broker-jobs-storage", brokerGtid],
    queryFn: async () => {
      const r = await fetch(`/api/sgtx/documents/broker-jobs?brokerGtid=${encodeURIComponent(brokerGtid)}&kind=storage`);
      if (!r.ok) return { items: [] };
      return r.json();
    },
    enabled: !!brokerGtid && tab === "storage",
  });
  const jobs: any[] = physicalQuery.data?.jobs || [];
  const storageItems: any[] = storageQuery.data?.items || [];

  const actOnJob = async (jobId: string, action: "receive" | "present" | "confirm" | "return" | "destroy", opts?: { reason?: string }) => {
    setActing(jobId);
    try {
      const scanHash = action === "receive" ? `QR-${Date.now().toString(36).toUpperCase()}` : undefined;
      const r = await fetch("/api/sgtx/documents/broker-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId,
          kind: tab,
          action,
          brokerGtid,
          reason: opts?.reason,
          scanHash,
        }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        const labels: Record<string, string> = {
          receive: "Package received",
          present: "Package presented",
          confirm: "Package confirmed",
          return: "Package returned from storage",
          destroy: "Package destroyed per retention policy",
        };
        toast.success(labels[action] || "Action recorded.", {
          description: `${jobId}${scanHash ? ` · ${scanHash}` : ""} → ${d.newStatus}`,
        });
        queryClient.invalidateQueries({ queryKey: ["broker-jobs-physical", brokerGtid] });
        queryClient.invalidateQueries({ queryKey: ["broker-jobs-storage", brokerGtid] });
        queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      } else {
        toast.error(d.error || "Action failed");
      }
    } catch (e: any) {
      toast.error("Network error on action.", { description: e?.message || "" });
    } finally {
      setActing(null);
    }
  };

  const statusColors: Record<string, string> = {
    PENDING: "text-amber-400 border-amber-500/30",
    RECEIVED: "text-sky-400 border-sky-500/30",
    PRESENTED: "text-purple-400 border-purple-500/30",
    CONFIRMED: "text-emerald-400 border-emerald-500/30",
    STORED: "text-gold border-gold/30",
    RETURNED: "text-muted-foreground border-border",
    DESTROYED: "text-red-400 border-red-500/30",
  };

  const physicalStatuses = ["PENDING", "RECEIVED", "PRESENTED", "CONFIRM"];

  return (
    <div className="space-y-4">
      <SectionHeader title="Physical Document Jobs" subtitle="Document handling · courier tracking · QR scan · GPS verification" />
      <div className="flex gap-2">
        <Button size="sm" variant={tab === "physical" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setTab("physical")}>Physical Jobs</Button>
        <Button size="sm" variant={tab === "storage" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setTab("storage")}>Storage &amp; Retention</Button>
      </div>

      {tab === "physical" ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {physicalStatuses.map(s => {
              const count = jobs.filter(j => j.status === s || (s === "CONFIRM" && j.status === "CONFIRMED")).length;
              return (
                <Card key={s} className="p-3 text-center">
                  <p className="text-2xl font-bold text-gold">{count}</p>
                  <p className="text-[0.55rem] text-muted-foreground uppercase">{s.replace(/_/g, " ")}{s === "CONFIRM" ? "ED" : ""}</p>
                </Card>
              );
            })}
          </div>
          {physicalQuery.isLoading ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-gold" />
              Loading physical jobs…
            </Card>
          ) : jobs.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <PackageCheck className="w-5 h-5 mx-auto mb-2 text-muted-foreground/50" />
              No physical document jobs.
              <p className="text-[0.65rem] mt-1">Jobs appear automatically when a trade you broker requires original physical documents at destination.</p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="divide-y divide-border/40">
                {jobs.map(job => (
                  <div key={job.jobId} className="px-4 py-3 flex items-center justify-between hover:bg-muted/20">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-gold/10 flex items-center justify-center"><PackageCheck className="w-4 h-4 text-gold" /></div>
                      <div>
                        <p className="text-xs font-medium font-mono">{job.jobId} · {job.documentType}</p>
                        <p className="text-[0.6rem] text-muted-foreground">{job.ustn} · {job.destinationCountry} · Broker role: {job.brokerRole}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-[0.55rem] ${statusColors[job.status] || ""}`}>{job.status.replace(/_/g, " ")}</Badge>
                      {job.status === "PENDING" && (
                        <Button size="sm" variant="outline" className="h-6 text-[0.6rem]" disabled={acting === job.jobId} onClick={() => actOnJob(job.jobId, "receive")}>
                          {acting === job.jobId ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null} Scan QR / Receive
                        </Button>
                      )}
                      {job.status === "RECEIVED" && (
                        <Button size="sm" className="bg-gold-gradient text-sovereign h-6 text-[0.6rem]" disabled={acting === job.jobId} onClick={() => actOnJob(job.jobId, "present")}>
                          {acting === job.jobId ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null} Present to Customs
                        </Button>
                      )}
                      {job.status === "PRESENTED" && (
                        <Button size="sm" className="bg-gold-gradient text-sovereign h-6 text-[0.6rem]" disabled={acting === job.jobId} onClick={() => actOnJob(job.jobId, "confirm")}>
                          {acting === job.jobId ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null} Confirm
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </>
      ) : (
        <>
          {storageQuery.isLoading ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <Loader2 className="w-5 h-5 mx-auto mb-2 animate-spin text-gold" />
              Loading storage items…
            </Card>
          ) : storageItems.length === 0 ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">
              <Shield className="w-5 h-5 mx-auto mb-2 text-muted-foreground/50" />
              No stored packages.
              <p className="text-[0.65rem] mt-1">Cleared declaration packages move here automatically with shelf location and the 5-year retention clock.</p>
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="divide-y divide-border/40">
                {storageItems.map(item => (
                  <div key={item.storageId} className="px-4 py-3 flex items-center justify-between hover:bg-muted/20">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-gold/10 flex items-center justify-center"><Shield className="w-4 h-4 text-gold" /></div>
                      <div>
                        <p className="text-xs font-medium font-mono">{item.storageId} · {item.documentType}</p>
                        <p className="text-[0.6rem] text-muted-foreground">
                          {item.ustn} · decl {item.declarationNo || String(item.declarationId).slice(-8)} · shelf {item.shelfLocation}
                        </p>
                        <p className="text-[0.6rem] text-muted-foreground">
                          Stored {fmtDate(item.storedAt)} · retention expires {fmtDate(item.retentionExpiry)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className={`text-[0.55rem] ${statusColors[item.status] || ""}`}>{item.status}</Badge>
                      {item.status === "STORED" && (
                        <>
                          <Button size="sm" variant="outline" className="h-6 text-[0.6rem]" disabled={acting === item.storageId} onClick={() => actOnJob(item.storageId, "return")}>
                            {acting === item.storageId ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : null} Return
                          </Button>
                          <Button size="sm" variant="outline" className="h-6 text-[0.6rem] text-red-400 border-red-500/30" disabled={acting === item.storageId} onClick={() => setDestroyFor(destroyFor === item.storageId ? null : item.storageId)}>
                            <XCircle className="w-3 h-3 mr-1" /> Destroy
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              {destroyFor && (
                <div className="p-4 border-t border-border bg-muted/20 space-y-2">
                  <Label className="text-[0.6rem]">Destruction reason (required · min 10 chars)</Label>
                  <Textarea className="min-h-[44px] text-xs" value={destroyReason} onChange={(e) => setDestroyReason(e.target.value)} placeholder="Retention period expired per Egyptian customs law; documents no longer required." />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => { setDestroyFor(null); setDestroyReason(""); }}>Cancel</Button>
                    <Button size="sm" className="h-7 text-xs bg-red-500/90 text-white" disabled={acting === destroyFor || destroyReason.trim().length < 10} onClick={() => { actOnJob(destroyFor, "destroy", { reason: destroyReason.trim() }); setDestroyFor(null); setDestroyReason(""); }}>
                      {acting === destroyFor ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <XCircle className="w-3 h-3 mr-1" />} Confirm Destruction
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </>
      )}
    </div>
  );
}

"use client";

import { useState, useEffect, useCallback } from "react";
import { CheckCircle2, Circle, Loader2, ArrowRight, Clock, AlertCircle, Zap, FileUp, MinusCircle } from "lucide-react";
import { fetchWithAuth } from "@/lib/cockpit/session";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { PORTAL_MAP } from "@/lib/sgtx/portal-config";
// AUDIT FIX (workflow-order): phase labels derive from the canonical
// workflow-phases module — no second independent label map.
import { CANONICAL_PHASES } from "@/lib/sgtx/workflow-phases";

// ─── v21.3 §32.6 — Cross-Portal Workflow Bar (station edition) ──────────────
// Rebuilt on the 68-station registry: stations grouped by phase, per-phase
// progress as completed-over-applicable (NEVER a single linear percentage),
// EXCEPTION status, "Submit evidence" for physical/authority stations and
// "Complete" for declarative stations (MOD-26). BLOCKED stations surface the
// plain-language reason. The bar is a navigation shortcut, never authority.

interface StationViewInfo {
  stationId: string;
  key: string;
  legId: string | null;
  phase: number;
  title: string;
  owner: string;
  status: "NOT_STARTED" | "READY" | "ACTIVE" | "BLOCKED" | "DONE" | "SKIPPED" | "EXCEPTION";
  owns: boolean;
  readOnly: boolean;
  actionLabel: "Complete" | "Submit evidence" | null;
  completionAuthority: "DECLARATIVE" | "PHYSICAL" | "AUTHORITY" | "SYSTEM";
  outcomeEvent: string;
  optional: boolean;
  waitingOn: Array<{ stationId: string; status: string }>;
}

interface StationsResponse {
  ustn: string;
  viewerPortal: string;
  phaseProgress: Array<{ phase: number; total: number; completed: number; applicable: number }>;
  yourTurn: Array<{ stationId: string; key: string; title: string; actionLabel: string | null; outcomeEvent: string }>;
  blocked: Array<{ stationId: string; key: string; title: string; status: string; reason: string }>;
  stations: StationViewInfo[];
  registry: { totalStations: number; eventCatalogue: number };
}

const PHASE_LABELS: Record<number, string> = Object.fromEntries(
  CANONICAL_PHASES.map((p) => [p.id, `Phase ${p.id} · ${p.label}`])
);

const OWNER_SHORT: Record<string, string> = {
  ADM: "Admin", BUY: "Buyer", SEL: "Seller", LSP: "Logistics", SHIP: "Carrier",
  LAB: "Lab", QC: "QC", CBR: "Broker", BANK: "Bank", PFI: "Financier",
  GOV: "Government", MP: "Partner", SYSTEM: "System",
};

function statusStyle(status: StationViewInfo["status"], owns: boolean) {
  switch (status) {
    case "DONE": return "bg-success/10 border-success/30 text-success";
    case "SKIPPED": return "bg-muted/30 border-border/60 text-muted-foreground";
    case "ACTIVE": return owns ? "bg-primary/10 border-primary/40 ring-2 ring-primary/30 text-primary" : "bg-primary/10 border-primary/30 text-primary";
    case "READY": return owns ? "bg-amber-500/10 border-amber-500/40 text-amber-500" : "bg-muted/20 border-border/60 text-muted-foreground";
    case "BLOCKED":
    case "EXCEPTION": return "bg-red-500/10 border-red-500/40 text-red-400";
    default: return "bg-muted/20 border-border/60 text-muted-foreground/70";
  }
}

export function CrossPortalWorkflowBar({ ustn, portalId }: { ustn: string; portalId: string }) {
  const [data, setData] = useState<StationsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    if (!ustn) { setLoading(false); return; }
    try {
      const res = await fetchWithAuth(`/api/sgtx/workflow/stations?ustn=${encodeURIComponent(ustn)}&portal=${portalId}`);
      const d = await res.json();
      if (!d.error) setData(d);
    } catch {}
    setLoading(false);
  }, [ustn, portalId]);

  useEffect(() => { load(); }, [load]);

  // Station completion routes through the same governed advance endpoint
  // (DR-11: a dashboard action = the same Governor-gated action as its tab).
  const advance = async (station: { stationId: string; title: string; actionLabel?: string | null }) => {
    setAdvancing(true);
    try {
      const res = await fetchWithAuth("/api/sgtx/workflow/advance", {
        method: "POST",
        body: JSON.stringify({ ustn, portalId, stepId: station.stationId, stationMode: true }),
      });
      const d = await res.json();
      if (d.error) throw new Error(d.error);
      toast.success(`${station.actionLabel === "Submit evidence" ? "Evidence submitted" : "Station completed"}: ${station.title}`);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
    setAdvancing(false);
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-xs text-muted-foreground py-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading workflow stations…</div>;
  }
  if (!data) return null;

  const myStations = data.stations.filter(s => s.owns && !s.readOnly);
  const actionable = myStations.filter(s => s.status === "READY" || s.status === "ACTIVE");
  const phases = [...new Set(data.stations.map(s => s.phase))].sort((a, b) => a - b);
  // Show the active window by default: phases with any non-NOT_STARTED station
  // plus the current phase; "Show all 10 phases" expands.
  // (`a || b && (a2 || a3)`: the right operand only ran when status === "NOT_STARTED",
  // so the READY/ACTIVE checks were unreachable — reduced to the equivalent left operand.)
  const activePhases = phases.filter(p =>
    data.stations.some(s => s.phase === p && s.status !== "NOT_STARTED")
  );
  const visiblePhases = showAll || activePhases.length === 0 ? phases : activePhases;

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm" data-testid="cross-portal-station-bar">
      {/* Header — per-phase progress, never a linear percentage (§32.6) */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-primary" aria-hidden />
          <h3 className="font-semibold text-sm text-foreground">Cross-Portal Workflow — 68 stations</h3>
          <Badge variant="outline" className="text-[0.6rem] font-mono">
            {data.registry.totalStations} stations · {data.registry.eventCatalogue} events
          </Badge>
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {data.phaseProgress
            .filter(p => p.total > 0)
            .map(p => (
              <Badge key={p.phase} variant="outline" className={cn("text-[0.55rem] font-mono", p.completed >= p.applicable && p.applicable > 0 ? "text-success border-success/40" : "text-muted-foreground")}>
                P{p.phase} {p.completed}/{p.applicable}
              </Badge>
            ))}
        </div>
      </div>

      {/* Your turn — parallel stations, each with its governed action */}
      {actionable.length > 0 ? (
        <div className="space-y-2">
          {actionable.slice(0, 3).map(s => (
            <div key={s.key} className="rounded-lg bg-primary/10 border border-primary/30 p-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
                  <Zap className="w-4 h-4 text-primary-foreground" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-foreground truncate">{s.title}</p>
                  <p className="text-[0.7rem] text-muted-foreground">
                    {s.stationId} · {PHASE_LABELS[s.phase]} · owner {OWNER_SHORT[s.owner] || s.owner}
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                disabled={advancing}
                onClick={() => advance(s)}
                className="bg-primary text-primary-foreground hover:bg-primary/90 flex-shrink-0"
              >
                {advancing ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> :
                  s.actionLabel === "Submit evidence" ? <FileUp className="w-3.5 h-3.5 mr-1.5" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />}
                {s.actionLabel === "Submit evidence" ? "Submit evidence" : "Complete"}
              </Button>
            </div>
          ))}
          {actionable.length > 3 && (
            <p className="text-[0.65rem] text-muted-foreground">+{actionable.length - 3} more station(s) ready for you.</p>
          )}
        </div>
      ) : (
        <div className="flex items-center gap-2 text-[0.7rem] text-muted-foreground">
          <Clock className="w-3 h-3" aria-hidden />
          <span>Waiting on other portals — no station is yours right now.</span>
        </div>
      )}

      {/* Blocked / exceptions */}
      {data.blocked.length > 0 && (
        <div className="rounded-lg bg-red-500/10 border border-red-500/30 p-2.5 space-y-1">
          {data.blocked.slice(0, 3).map(b => (
            <div key={b.key} className="flex items-start gap-2">
              <AlertCircle className="w-3.5 h-3.5 text-red-400 mt-0.5 flex-shrink-0" aria-hidden />
              <div className="min-w-0">
                <p className="text-xs font-medium text-red-400">{b.stationId} — {b.title}</p>
                <p className="text-[0.65rem] text-red-400/80">
                  {b.status}
                  {b.reason && b.reason !== b.status ? ` · ${b.reason}` : ""}
                  {b.stationId.includes("WS-5.") ? " — check the Governor Decision Panel for the plain-language reason and permitted remediation." : ""}
                </p>
              </div>
            </div>
          ))}
          {data.blocked.length > 3 && <p className="text-[0.65rem] text-red-400/70">+{data.blocked.length - 3} more.</p>}
        </div>
      )}

      {/* Station chain grouped by phase */}
      <div className="space-y-2">
        {visiblePhases.map(phase => {
          const phaseStations = data.stations.filter(s => s.phase === phase);
          return (
            <div key={phase} className="space-y-1">
              <p className="text-[0.6rem] font-semibold text-muted-foreground uppercase tracking-wide">{PHASE_LABELS[phase] || `Phase ${phase}`}</p>
              <div className="flex items-center gap-1 overflow-x-auto pb-1">
                {phaseStations.map((s, idx) => (
                  <div key={s.key} className="flex items-center flex-shrink-0">
                    <div
                      className={cn("flex flex-col items-center gap-1 px-2 py-1.5 rounded-lg border min-w-[80px]", statusStyle(s.status, s.owns))}
                      title={`${s.stationId} — ${s.title} (owner ${OWNER_SHORT[s.owner] || s.owner}${s.legId ? `, leg ${String(s.legId).slice(-6)}` : ""})${s.waitingOn.length > 0 ? ` · waiting on ${s.waitingOn.map(w => w.stationId).join(", ")}` : ""}`}
                    >
                      <div className="flex items-center gap-1">
                        {s.status === "DONE" ? <CheckCircle2 className="w-3 h-3 text-success" aria-label="done" /> :
                         s.status === "SKIPPED" ? <MinusCircle className="w-3 h-3 text-muted-foreground" aria-label="skipped" /> :
                         s.status === "ACTIVE" ? <Clock className="w-3 h-3 text-primary" aria-label="active" /> :
                         s.status === "BLOCKED" || s.status === "EXCEPTION" ? <AlertCircle className="w-3 h-3 text-red-400" aria-label="blocked" /> :
                         s.status === "READY" ? <Circle className="w-3 h-3 text-amber-500" aria-label="ready" /> :
                         <Circle className="w-3 h-3 text-muted-foreground/40" aria-label="not started" />}
                        <span className="text-[0.5rem] font-mono text-muted-foreground">{s.stationId}</span>
                      </div>
                      <span className="text-[0.58rem] font-medium text-center leading-tight line-clamp-2 max-w-[90px]">{s.title.split(" ")[0]}{s.legId ? ` (${String(s.legId).slice(-4)})` : ""}</span>
                      <span className="text-[0.5rem] text-muted-foreground/80 text-center">{OWNER_SHORT[s.owner] || s.owner}</span>
                    </div>
                    {idx < phaseStations.length - 1 && (
                      <ArrowRight className={cn("w-3 h-3 mx-0.5 flex-shrink-0", s.status === "DONE" || s.status === "SKIPPED" ? "text-success/60" : "text-muted-foreground/30")} aria-hidden />
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {!showAll && (
        <button
          onClick={() => setShowAll(true)}
          className="text-[0.65rem] text-primary hover:underline focus:outline-none focus:underline"
        >
          Show all 10 phases (68 stations)
        </button>
      )}

      {/* Closure note */}
      {data.stations.find(s => s.stationId === "WS-9.1")?.status === "DONE" && (
        <div className="flex items-center gap-2 text-[0.7rem] text-success">
          <CheckCircle2 className="w-3 h-3" aria-hidden />
          <span>Trade closed (USTN_CLOSED) — earned closure with the seven conditions satisfied.</span>
        </div>
      )}
    </div>
  );
}

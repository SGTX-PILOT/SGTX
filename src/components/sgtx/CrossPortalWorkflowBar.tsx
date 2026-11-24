"use client";

import { useState, useEffect, useCallback } from "react";
import { CheckCircle2, Circle, Loader2, ArrowRight, Clock, AlertCircle, Zap } from "lucide-react";
import { fetchWithAuth } from "@/lib/cockpit/session";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { PORTAL_MAP } from "@/lib/sgtx/portal-config";

interface WorkflowStepInfo {
  id: string;
  gate: string;
  label: string;
  portal: string;
  action: string;
  status: string; // PENDING | ACTIVE | DONE | BLOCKED | SKIPPED
  optional?: boolean;
}

interface WorkflowStatus {
  ustn: string;
  activePortal: string | null;
  nextPortal: string | null;
  myTurn: boolean;
  totalSteps: number;
  completedSteps: number;
  steps: WorkflowStepInfo[];
  mySteps: { id: string; label: string; status: string; eventType: string }[];
}

export function CrossPortalWorkflowBar({ ustn, portalId }: { ustn: string; portalId: string }) {
  const [status, setStatus] = useState<WorkflowStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [advancing, setAdvancing] = useState(false);

  const load = useCallback(async () => {
    if (!ustn) { setLoading(false); return; }
    try {
      const res = await fetchWithAuth(`/api/sgtx/workflow/status?ustn=${encodeURIComponent(ustn)}&portal=${portalId}`);
      const d = await res.json();
      if (!d.error) setStatus(d);
    } catch {}
    setLoading(false);
  }, [ustn, portalId]);

  useEffect(() => { load(); }, [load]);

  const advance = async (stepId: string) => {
    setAdvancing(true);
    try {
      const res = await fetchWithAuth("/api/sgtx/workflow/advance", {
        method: "POST",
        body: JSON.stringify({ ustn, portalId, stepId }),
      });
      const d = await res.json();
      if (d.error) throw new Error(d.error);
      toast.success(`Step completed: ${d.completedStep.label} → ${d.nextStep ? `Next: ${d.nextStep.label} (${d.nextStep.portal})` : "Trade complete!"}`);
      load();
    } catch (e: any) {
      toast.error(e.message);
    }
    setAdvancing(false);
  };

  if (loading) {
    return <div className="flex items-center gap-2 text-xs text-muted-foreground py-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading workflow…</div>;
  }
  if (!status) return null;

  const myActiveStep = status.mySteps.find(s => s.status === "ACTIVE");

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-primary" />
          <h3 className="font-semibold text-sm text-foreground">Cross-Portal Workflow</h3>
          <Badge variant="outline" className="text-[0.6rem] font-mono">{status.completedSteps}/{status.totalSteps} steps</Badge>
        </div>
        {status.activePortal && (
          <Badge className={cn("text-[0.65rem]", status.myTurn ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>
            {status.myTurn ? "Your turn" : `Waiting: ${PORTAL_MAP[status.activePortal]?.shortName || status.activePortal}`}
          </Badge>
        )}
      </div>

      {/* My action alert */}
      {myActiveStep && (
        <div className="rounded-lg bg-primary/10 border border-primary/30 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
              <Zap className="w-4 h-4 text-primary-foreground" />
            </div>
            <div>
              <p className="text-xs font-semibold text-foreground">{myActiveStep.label}</p>
              <p className="text-[0.7rem] text-muted-foreground">{status.steps.find(s => s.id === myActiveStep.id)?.action}</p>
            </div>
          </div>
          <Button size="sm" disabled={advancing} onClick={() => advance(myActiveStep.id)} className="bg-primary text-primary-foreground hover:bg-primary/90 flex-shrink-0">
            {advancing ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1.5" /> : <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />}
            Complete Step
          </Button>
        </div>
      )}

      {/* Workflow chain */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1">
        {status.steps.map((step, idx) => (
          <div key={step.id} className="flex items-center flex-shrink-0">
            {/* Step node */}
            <div className={cn(
              "flex flex-col items-center gap-1 px-2 py-1.5 rounded-lg border min-w-[80px]",
              step.status === "DONE" && "bg-success/10 border-success/30",
              step.status === "ACTIVE" && "bg-primary/10 border-primary/30",
              step.status === "PENDING" && "bg-muted/20 border-border/60",
              step.status === "ACTIVE" && step.portal === portalId && "ring-2 ring-primary/40",
            )}>
              <div className="flex items-center gap-1">
                {step.status === "DONE" ? (
                  <CheckCircle2 className="w-3 h-3 text-success" />
                ) : step.status === "ACTIVE" ? (
                  <Clock className="w-3 h-3 text-primary" />
                ) : (
                  <Circle className="w-3 h-3 text-muted-foreground/40" />
                )}
                <span className="text-[0.55rem] font-mono text-muted-foreground">{step.gate}</span>
              </div>
              <span className={cn(
                "text-[0.6rem] font-medium text-center leading-tight",
                step.status === "DONE" ? "text-success" : step.status === "ACTIVE" ? "text-primary" : "text-muted-foreground",
              )}>
                {step.label}
              </span>
              <span className="text-[0.5rem] text-muted-foreground/80 text-center">
                {PORTAL_MAP[step.portal]?.shortName || step.portal}
              </span>
            </div>
            {/* Arrow between steps */}
            {idx < status.steps.length - 1 && (
              <ArrowRight className={cn(
                "w-3 h-3 mx-0.5 flex-shrink-0",
                step.status === "DONE" ? "text-success/60" : "text-muted-foreground/30",
              )} />
            )}
          </div>
        ))}
      </div>

      {/* Next up */}
      {status.nextPortal && !status.myTurn && (
        <div className="flex items-center gap-2 text-[0.7rem] text-muted-foreground">
          <Clock className="w-3 h-3" />
          <span>Next up: <strong className="text-foreground">{PORTAL_MAP[status.nextPortal]?.shortName || status.nextPortal}</strong> — {status.steps.find(s => s.status === "ACTIVE")?.action}</span>
        </div>
      )}
      {status.completedSteps === status.totalSteps && (
        <div className="flex items-center gap-2 text-[0.7rem] text-success">
          <CheckCircle2 className="w-3 h-3" />
          <span>Trade workflow complete — all portals have responded in order.</span>
        </div>
      )}
    </div>
  );
}

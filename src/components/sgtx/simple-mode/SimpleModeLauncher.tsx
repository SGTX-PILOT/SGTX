"use client";

// ═════════════════════════════════════════════════════════════════════════════════════
// SIMPLE MODE — Launcher panel (mounted on /trades)
// ═════════════════════════════════════════════════════════════════════════════════════
// Lists the caller's trades with their Simple Mode state and links into the
// per-trade Simple Mode workspace. Collapsible so it stays out of the way.

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useSession, fetchWithAuth } from "@/lib/cockpit/session";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Hand, ChevronDown, ChevronRight, Clock, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface SimpleTradeRow {
  ustn: string; commodity: string; incoterm: string; valueUsd: number; currency: string;
  route: string; status: string; buyer: string; seller: string;
  myRole: string;
  simpleMode: { status: string; currentStepSeq: number; completedSteps: number; totalSteps: number } | null;
  updatedAt: string;
}

export function SimpleModeLauncher() {
  const { payload, ready } = useSession();
  const tenantGtid = payload?.tenantGtid || null;
  const [open, setOpen] = useState(true);

  const q = useQuery<{ trades?: SimpleTradeRow[] }>({
    queryKey: ["simple-mode-trades", tenantGtid],
    queryFn: async () => {
      const res = await fetchWithAuth("/api/sgtx/simple-mode/trades");
      if (!res.ok) return {};
      return res.json();
    },
    enabled: ready && !!tenantGtid,
    staleTime: 30_000,
    retry: false,
  });

  if (!tenantGtid) return null;
  const trades = q.data?.trades ?? [];
  const active = trades.filter((t) => t.simpleMode?.status === "ACTIVE");
  const notStarted = trades.filter((t) => !t.simpleMode);

  return (
    <Card className="overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="w-full flex items-center gap-2.5 p-4 text-start hover:bg-muted/40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-[44px]"
      >
        {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" aria-hidden="true" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" aria-hidden="true" />}
        <Hand className="w-4 h-4 text-emerald-600" aria-hidden="true" />
        <span className="text-sm font-semibold">Simple Mode — manual execution</span>
        <Badge variant="secondary" className="text-[10px]">{active.length} active</Badge>
        <span className="ms-auto text-xs text-muted-foreground hidden sm:inline">invoice by exporter · customs docs by broker · trucking by carrier — steps automated</span>
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-2">
          {q.isLoading && <p className="text-xs text-muted-foreground">Loading…</p>}
          {!q.isLoading && trades.length === 0 && (
            <p className="text-xs text-muted-foreground">No trades yet — create a trade to run it in Simple Mode.</p>
          )}
          {trades.slice(0, 8).map((t) => (
            <div key={t.ustn} className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-muted/20 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{t.commodity}</p>
                <p className="text-xs text-muted-foreground truncate">
                  <span className="font-mono">{t.ustn}</span> · {t.route} · {t.incoterm} · {t.valueUsd?.toLocaleString()} {t.currency}
                </p>
              </div>
              {t.simpleMode ? (
                t.simpleMode.status === "ACTIVE" ? (
                  <Badge variant="outline" className="text-[10px] gap-1 shrink-0">
                    <Clock className="w-3 h-3" aria-hidden="true" /> step {t.simpleMode.currentStepSeq}/{t.simpleMode.totalSteps}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-[10px] gap-1 text-emerald-600 border-emerald-500/40 shrink-0">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" /> done
                  </Badge>
                )
              ) : (
                <Badge variant="outline" className="text-[10px] shrink-0">not started</Badge>
              )}
              <Button asChild size="sm" variant={t.simpleMode ? "outline" : "default"} className="h-8 text-xs shrink-0">
                <Link href={`/trades/${encodeURIComponent(t.ustn)}/simple-mode`} className="focus-visible:outline-none">
                  {t.simpleMode ? "Open" : "Start"}
                </Link>
              </Button>
            </div>
          ))}
          {trades.length > 8 && (
            <p className="text-xs text-muted-foreground">+ {trades.length - 8} more — open a trade to start Simple Mode there.</p>
          )}
        </div>
      )}
    </Card>
  );
}

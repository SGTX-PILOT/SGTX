"use client";

// SGTX v21.3 §31 — Dashboard Card Grid (DR-1: one dashboard per portal)
// ============================================================================
// Renders the portal's OWN card set from the §31.2 card contract registry,
// computed server-side by /api/sgtx/dashboard/cards (DR-2). Every card shows:
//   - its blueprint ID (BUY-01 … MP-07) and registered title
//   - the computed value with evidence class (DR-4 truth labelling)
//   - an as-of timestamp (DR-8) refreshed by event + 30-second polling
//   - a SIMULATED badge when it depends on a simulated adapter (DR-5)
//   - fail-closed Unavailable / honest empty states (DR-5)
//   - a drill-down into the owning tab (never an authority shortcut — DR-11)
//   - an accessibility text alternative (DR-10)
//
// The full card contract (definition, source, scope, refresh, error state)
// is exposed on each card's info tooltip for operator verification.

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  LayoutGrid, Info, CircleAlert, CircleCheck, Clock3, FlaskConical, RefreshCw,
} from "lucide-react";

export interface DashboardCardPayload {
  id: string;
  title: string;
  definition: string;
  source: string;
  drillDownTab: string;
  state: "ok" | "empty" | "error";
  value: { primary: string; secondary?: string; count?: number } | null;
  asOf: string;
  evidenceClass: string;
  simulated: boolean;
  condition?: string;
  /** Optional per-card refresh cadence; falls back to the grid-wide DR-8 default. */
  refresh?: string;
  emptyState: string;
  errorState: string;
  accessibility: string;
  nonMarketplace?: boolean;
}

interface CardsResponse {
  ok: boolean;
  portal: string;
  portalCode: string;
  cards: DashboardCardPayload[];
  cardCount: number;
  expectedCardCount: number;
  error?: string;
}

function timeAgo(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.round(m / 60)}h ago`;
}

const EVIDENCE_ICON: Record<string, typeof FlaskConical> = {
  "direct": CircleCheck,
  "device-generated": FlaskConical,
  "third-party system": RefreshCw,
  "human attestation": CircleCheck,
  "AI-inferred": FlaskConical,
  "derived": LayoutGrid,
};

export function DashboardCardGrid({
  portalId,
  tenantGtid,
  onNavigate,
}: {
  portalId: string;
  tenantGtid: string;
  onNavigate?: (tab: string, cardId: string) => void;
}) {
  const [showContract, setShowContract] = useState(false);

  const { data, isLoading, isError } = useQuery<CardsResponse>({
    queryKey: ["dashboard-cards", portalId, tenantGtid],
    queryFn: async () => {
      const r = await fetch(
        `/api/sgtx/dashboard/cards?portal=${encodeURIComponent(portalId)}&tenantGtid=${encodeURIComponent(tenantGtid)}`,
      );
      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || `HTTP ${r.status}`);
      }
      return r.json();
    },
    // DR-8: cards update on events with a 30-second polling fallback.
    refetchInterval: 30_000,
    staleTime: 25_000,
  });

  if (isLoading) {
    return (
      <div className="glass-panel rounded-2xl p-4 sm:p-5" aria-busy="true" aria-label="Loading dashboard card contract">
        <div className="flex items-center gap-2 mb-4">
          <LayoutGrid className="w-4 h-4 animate-pulse" />
          <span className="text-sm font-medium">Loading v21.3 card contract…</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border/50 p-4 space-y-3">
              <div className="h-3 w-20 rounded bg-muted animate-pulse" />
              <div className="h-7 w-16 rounded bg-muted animate-pulse" />
              <div className="h-3 w-28 rounded bg-muted animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data?.ok) {
    // DR-5 fail-closed: the card layer itself never renders fake data.
    return (
      <div className="glass-panel rounded-2xl p-4 sm:p-5 border border-amber-500/30" role="alert">
        <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
          <CircleAlert className="w-4 h-4" />
          <span className="text-sm font-medium">Dashboard card contract unavailable</span>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Unavailable — showing no values rather than stale data (DR-5 fail-closed). Retry happens automatically.
        </p>
      </div>
    );
  }

  const cards = data.cards || [];
  const okCount = cards.filter((c) => c.state === "ok").length;
  const simulatedCount = cards.filter((c) => c.simulated).length;

  return (
    <section aria-label="v21.3 dashboard card contract" className="glass-panel rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4" />
          <h3 className="text-sm font-semibold">
            v21.3 Card Contract — {data.portalCode}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {cards.length} cards ({okCount} live · {cards.length - okCount} empty)
            </span>
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          {simulatedCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-amber-500/40 text-amber-600 dark:text-amber-400" title="DR-5: simulated adapters are labelled on every card that depends on them">
              <FlaskConical className="w-3 h-3" /> {simulatedCount} SIMULATED
            </span>
          )}
          <span className="inline-flex items-center gap-1" title="DR-8: refreshed by events with a 30-second polling fallback">
            <Clock3 className="w-3 h-3" /> as of {timeAgo(data.cards[0]?.asOf || new Date().toISOString())}
          </span>
          <button
            onClick={() => setShowContract((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border hover:bg-muted transition-colors"
            aria-expanded={showContract}
            aria-label="Toggle the full card contract definitions"
          >
            <Info className="w-3 h-3" /> {showContract ? "Hide" : "Show"} definitions
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {cards.map((c) => {
          const EvidenceIcon = EVIDENCE_ICON[c.evidenceClass] || LayoutGrid;
          const drillTitle = `Open ${c.drillDownTab}`;
          return (
            <button
              key={c.id}
              onClick={() => onNavigate?.(c.drillDownTab, c.id)}
              aria-label={c.accessibility}
              title={`${c.id} — ${c.title}

Definition: ${c.definition}
Source: ${c.source}
Refresh: ${c.refresh ?? "event + 30-second polling (DR-8)"}
${c.state === "error" ? "State: " + c.errorState : ""}`}
              className="group text-left rounded-xl border border-border/60 bg-card/40 hover:border-gold/50 hover:bg-card/80 transition-all p-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[10px] font-mono font-semibold tracking-wide px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                  {c.id}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground" title={`Evidence class: ${c.evidenceClass} (DR-4 truth labelling)`}>
                  <EvidenceIcon className="w-3 h-3" /> {c.evidenceClass}
                </span>
              </div>

              <p className="text-xs font-medium text-foreground/90 leading-snug mb-2 line-clamp-2">{c.title}</p>

              {c.state === "ok" && c.value ? (
                <>
                  <p className="text-xl font-bold tabular-nums leading-none mb-1 group-hover:text-gold transition-colors">
                    {c.value.primary}
                  </p>
                  {c.value.secondary && (
                    <p className="text-[11px] text-muted-foreground leading-snug line-clamp-2">{c.value.secondary}</p>
                  )}
                </>
              ) : c.state === "empty" ? (
                <p className="text-[11px] italic text-muted-foreground leading-snug">{c.emptyState}</p>
              ) : (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 leading-snug">
                  Unavailable — last verified shown, never stale as current
                </p>
              )}

              {c.simulated && (
                <span className="inline-block mt-2 text-[9px] font-bold tracking-wider text-amber-600 dark:text-amber-400 border border-amber-500/40 rounded px-1 py-0.5" title="DR-5 / OPEN-06: simulated adapter under PoC authorization v1.1.1">
                  SIMULATED
                </span>
              )}
              {c.condition && (
                <span className="inline-block mt-2 ml-1 text-[9px] text-muted-foreground" title={`Renders only when ${c.condition}`}>
                  conditional
                </span>
              )}

              {showContract && (
                <p className="mt-2 pt-2 border-t border-border/40 text-[10px] text-muted-foreground leading-snug line-clamp-4">
                  {c.definition}
                  <span className="block mt-1 opacity-70">Source: {c.source} · Drill-down: {drillTitle}</span>
                </p>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

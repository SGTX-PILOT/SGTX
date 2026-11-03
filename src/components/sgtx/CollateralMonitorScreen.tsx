"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// CollateralMonitorScreen — §16.8 Tab (Bank/PFI) — Collateral & Margin Calls
// ═══════════════════════════════════════════════════════════════════════════════
//
// FIX 2026-11-04: the Bank portal's "Collateral" tab previously rendered a
// static one-line placeholder card ("All loans are over-collateralised via
// FeeLock. No margin calls currently active."). This screen replaces it with
// the LIVE collateral + margin-call monitor for the signed-in financier.
//
// Data source: GET /api/sgtx/finance/cases/financier/[financierGtid] —
// returns every TradeFinanceCase row for the financier:
//     { cases: [{ caseId, ustn, borrowerGtid, amountUsd, currency, apr,
//                 tenorDays, status, collateralType, collateralValueUsd,
//                 marginCallThreshold, marginCallTriggered, marginCallDate,
//                 disbursementAmountUsd, repaymentAmountUsd, createdAt }] }
//
// ALWAYS fetched via fetchWithAuth (Bearer JWT). 30s poll, no window-focus
// refetch — mirrors the sibling PortalRegistrationQueue /
// BorrowersDirectoryScreen patterns.
// ═══════════════════════════════════════════════════════════════════════════════

import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/sgtx/widgets";
import { fmtUsd, fmtDate } from "@/lib/sgtx/format";
import { fetchWithAuth } from "@/lib/cockpit/session";
import {
  Scale, Loader2, RefreshCw, Inbox, AlertTriangle, ShieldCheck, Landmark,
} from "lucide-react";

// ── Types (TradeFinanceCase row as returned by the route) ─────────────────────

interface FinanceCase {
  caseId: string;
  ustn?: string | null;
  borrowerGtid?: string;
  amountUsd: number;
  currency?: string;
  apr?: number | null;
  tenorDays?: number | null;
  status: string;
  collateralType?: string | null;
  collateralValueUsd?: number | null;
  marginCallThreshold?: number | null;
  marginCallTriggered?: boolean;
  marginCallDate?: string | null;
  disbursementAmountUsd?: number | null;
  repaymentAmountUsd?: number | null;
  createdAt?: string | null;
}

interface CasesResponse {
  cases?: FinanceCase[];
  error?: string;
}

// Case status tones (§2 lifecycle): CLOSED/SETTLEMENT good, REJECTED/
// MARGIN_CALL bad, DISBURSEMENT/REPAYMENT active, rest in flight.
const CASE_STATUS_TONES: Record<string, string> = {
  CLOSED: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  SETTLEMENT: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  REJECTED: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  MARGIN_CALL: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  DISBURSEMENT: "border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  REPAYMENT: "border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
  ACCEPTANCE: "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400",
  OFFER: "border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400",
};
const CASE_STATUS_FALLBACK =
  "border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-400";

// Collateral coverage: collateralValueUsd vs amountUsd (over-collateralised
// when > 1). Shown as a small mono ratio chip next to the value.
function collateralRatio(c: FinanceCase): string | null {
  const coll = Number(c.collateralValueUsd);
  const amt = Number(c.amountUsd);
  if (!Number.isFinite(coll) || !Number.isFinite(amt) || amt <= 0 || coll <= 0) return null;
  return `${(coll / amt).toFixed(2)}×`;
}

// ── Component ────────────────────────────────────────────────────────────────

export function CollateralMonitorScreen({ financierGtid }: { financierGtid: string }) {
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<CasesResponse>({
    queryKey: ["financier-cases", financierGtid],
    queryFn: async (): Promise<CasesResponse> => {
      const r = await fetchWithAuth(
        `/api/sgtx/finance/cases/financier/${encodeURIComponent(financierGtid)}`,
      );
      if (!r.ok) {
        let msg = `HTTP ${r.status}`;
        try {
          const j = await r.json();
          msg = j?.error || msg;
        } catch {
          /* ignore body parse errors */
        }
        throw new Error(msg);
      }
      return (await r.json()) as CasesResponse;
    },
    enabled: !!financierGtid,
    refetchInterval: 30_000,
    refetchOnWindowFocus: false,
    staleTime: 15_000,
    retry: false,
  });

  const cases = data?.cases ?? [];
  const totalCases = cases.length;
  const totalCollateralUsd = cases.reduce((s, c) => s + (Number(c.collateralValueUsd) || 0), 0);
  const marginCallsTriggered = cases.filter((c) => c.marginCallTriggered).length;

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Collateral & Margin Calls"
        subtitle={`Live collateral monitor · margin thresholds · ${financierGtid || "financier"}`}
        action={
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Refresh collateral monitor"
          >
            {isFetching ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-1" />}
            Refresh
          </Button>
        }
      />

      {/* FeeLock note — honest, tied to the live margin-call count */}
      <Card className={`p-2.5 flex items-center gap-2 ${marginCallsTriggered > 0 ? "border-rose-500/30 bg-rose-500/5" : "border-emerald-500/30 bg-emerald-500/5"}`}>
        <ShieldCheck className={`w-4 h-4 flex-shrink-0 ${marginCallsTriggered > 0 ? "text-rose-500" : "text-emerald-500"}`} />
        <p className="text-[10px] text-muted-foreground">
          {marginCallsTriggered > 0
            ? `${marginCallsTriggered} case${marginCallsTriggered === 1 ? "" : "s"} currently under a triggered margin call — top up collateral or settle to restore coverage.`
            : "Loans are collateralised via FeeLock. No margin calls currently active."}
        </p>
      </Card>

      {/* Summary tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[
          { label: "Total cases", value: String(totalCases), icon: Landmark, tone: "border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-200" },
          { label: "Collateral value", value: fmtUsd(totalCollateralUsd), icon: Scale, tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
          { label: "Margin calls triggered", value: String(marginCallsTriggered), icon: AlertTriangle, tone: marginCallsTriggered > 0 ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400" : "border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-400" },
        ].map((t) => (
          <div key={t.label} className={`p-2.5 rounded-lg border ${t.tone}`}>
            <div className="flex items-center gap-1.5">
              <t.icon className="w-3.5 h-3.5 opacity-80" />
              <p className="text-lg font-bold leading-none truncate">{t.value}</p>
            </div>
            <p className="text-[10px] uppercase tracking-wide mt-1 opacity-80">{t.label}</p>
          </div>
        ))}
      </div>

      {/* Cases table */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-xs">Loading financing cases…</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <p className="text-xs text-muted-foreground">
              Could not load financing cases — {error instanceof Error ? error.message : "unknown error"}
            </p>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : cases.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <Inbox className="w-5 h-5 text-muted-foreground" />
            <p className="text-xs text-muted-foreground max-w-sm text-center">
              No financing cases yet — collateral monitoring starts once you accept and collateralise a case.
            </p>
            <p className="text-[10px] text-muted-foreground max-w-md text-center">
              Cases appear here from Financing Opportunities → bid → acceptance → collateral.
            </p>
          </div>
        ) : (
          <div className="max-h-[520px] overflow-y-auto scrollbar-thin">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[900px]">
                <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Case / USTN</th>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Borrower</th>
                    <th scope="col" className="text-right p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Exposure</th>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Collateral</th>
                    <th scope="col" className="text-right p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Margin threshold</th>
                    <th scope="col" className="text-center p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Margin call</th>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Status</th>
                    <th scope="col" className="text-right p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Created</th>
                  </tr>
                </thead>
                <tbody>
                  {cases.map((c) => {
                    const ratio = collateralRatio(c);
                    return (
                      <tr
                        key={c.caseId}
                        className={`border-b border-slate-200/60 dark:border-slate-800/60 hover:bg-slate-500/5 dark:hover:bg-slate-800/40 transition-colors ${
                          c.marginCallTriggered ? "bg-rose-500/[0.04] dark:bg-rose-950/10" : ""
                        }`}
                      >
                        <td className="p-2.5">
                          <p className="font-mono font-semibold text-[11px]">{c.caseId}</p>
                          <p className="text-[10px] text-muted-foreground font-mono">{c.ustn || "—"}</p>
                        </td>
                        <td className="p-2.5">
                          <p className="font-mono text-[10px] truncate max-w-[180px]" title={c.borrowerGtid || ""}>
                            {c.borrowerGtid || "—"}
                          </p>
                        </td>
                        <td className="p-2.5 text-right font-mono">{fmtUsd(c.amountUsd)}</td>
                        <td className="p-2.5">
                          {c.collateralType ? (
                            <div className="flex flex-col gap-0.5">
                              <span className="font-medium">{c.collateralType}</span>
                              <span className="text-[10px] text-muted-foreground font-mono">
                                {c.collateralValueUsd != null ? fmtUsd(c.collateralValueUsd) : "—"}
                                {ratio ? ` · ${ratio}` : ""}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">Uncollateralised</span>
                          )}
                        </td>
                        <td className="p-2.5 text-right font-mono text-muted-foreground">
                          {c.marginCallThreshold != null ? fmtUsd(c.marginCallThreshold) : "—"}
                        </td>
                        <td className="p-2.5 text-center">
                          {c.marginCallTriggered ? (
                            <div className="flex flex-col items-center gap-0.5">
                              <Badge variant="outline" className="text-[0.55rem] font-bold px-1.5 py-0 border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400">
                                TRIGGERED
                              </Badge>
                              {c.marginCallDate && (
                                <span className="text-[9px] text-muted-foreground">{fmtDate(c.marginCallDate)}</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">clear</span>
                          )}
                        </td>
                        <td className="p-2.5">
                          <Badge variant="outline" className={`text-[0.6rem] font-bold px-2 py-0.5 font-mono ${CASE_STATUS_TONES[c.status] || CASE_STATUS_FALLBACK}`}>
                            {c.status || "—"}
                          </Badge>
                        </td>
                        <td className="p-2.5 text-right text-muted-foreground">{fmtDate(c.createdAt)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

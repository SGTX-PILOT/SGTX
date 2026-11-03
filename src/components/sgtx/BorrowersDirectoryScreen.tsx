"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// BorrowersDirectoryScreen — §16.8.10 Tab 5 (Bank/PFI) — Financed Companies
// ═══════════════════════════════════════════════════════════════════════════════
//
// FIX 2026-11-04: the PFI portal's "Borrowers" tab previously rendered a
// static one-line placeholder card ("Borrower history available for companies
// you've previously financed."). This screen replaces it with the LIVE,
// private financed-companies directory.
//
// Data source: GET /api/sgtx/finance/financiers/[id]/financed-companies —
// aggregates TradeFinanceCase rows by borrowerGtid and returns:
//     { companies: [{
//         borrowerGtid, maskedGtid, legalName, tenantType, country,
//         totalFinancedUsd, activeLoansCount, totalCasesCount,
//         lastFinancedAt, trustScore,
//         history: [{ caseId, ustn, amountUsd, apr, tenorDays, status,
//                     collateralType, collateralValueUsd, marginCallTriggered,
//                     disbursementAmountUsd, disbursementDate,
//                     repaymentAmountUsd, repaymentDate, createdAt }] }],
//       summary: { totalBorrowers, totalFinancedUsd, activeLoans },
//       private: true }
//
// ALWAYS fetched via fetchWithAuth (Bearer JWT; GET needs no CSRF token but
// the helper keeps the auth contract uniform). 30s poll, no window-focus
// refetch — mirrors the sibling PortalRegistrationQueue pattern.
//
// PRIVACY (route-enforced): only borrowers with a REAL financing
// relationship with THIS financier are listed. The directory is never
// cross-financier.
// ═══════════════════════════════════════════════════════════════════════════════

import { Fragment, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeader } from "@/components/sgtx/widgets";
import { fmtUsd, fmtDate } from "@/lib/sgtx/format";
import { fetchWithAuth } from "@/lib/cockpit/session";
import {
  Building2, ChevronDown, ChevronRight, Loader2, RefreshCw, Inbox,
  AlertTriangle, ShieldCheck, History,
} from "lucide-react";

// ── Types (response shape from the financed-companies route) ──────────────────

interface CaseHistoryEntry {
  caseId: string;
  ustn?: string | null;
  amountUsd: number;
  currency?: string;
  apr?: number | null;
  tenorDays?: number | null;
  status: string;
  collateralType?: string | null;
  collateralValueUsd?: number | null;
  disbursementAmountUsd?: number | null;
  disbursementDate?: string | null;
  repaymentAmountUsd?: number | null;
  repaymentDate?: string | null;
  marginCallTriggered?: boolean;
  relationshipVerified?: boolean;
  createdAt?: string | null;
}

interface FinancedCompany {
  borrowerGtid: string;
  maskedGtid: string;
  legalName: string;
  tenantType?: string;
  country?: string;
  totalFinancedUsd: number;
  activeLoansCount: number;
  totalCasesCount?: number;
  lastFinancedAt?: string | null;
  trustScore?: number;
  history?: CaseHistoryEntry[];
}

interface FinancedCompaniesResponse {
  companies?: FinancedCompany[];
  summary?: {
    totalBorrowers?: number;
    totalFinancedUsd?: number;
    activeLoans?: number;
  };
  private?: boolean;
  note?: string;
  error?: string;
}

// Trust score badge tones — emerald when strong, amber when watch-list,
// rose when the synthesised score has been dragged down by margin calls.
function trustTone(score: number | undefined | null): string {
  const s = Number(score);
  if (!Number.isFinite(s)) return "border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-400";
  if (s >= 80) return "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400";
  if (s >= 60) return "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400";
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

function CaseStatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={`text-[0.6rem] font-bold px-2 py-0.5 font-mono ${CASE_STATUS_TONES[status] || CASE_STATUS_FALLBACK}`}
    >
      {status || "—"}
    </Badge>
  );
}

// ── Component ────────────────────────────────────────────────────────────────

export function BorrowersDirectoryScreen({ financierGtid }: { financierGtid: string }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const { data, isLoading, isError, error, refetch, isFetching } =
    useQuery<FinancedCompaniesResponse>({
      queryKey: ["financier-financed-companies", financierGtid],
      queryFn: async (): Promise<FinancedCompaniesResponse> => {
        const r = await fetchWithAuth(
          `/api/sgtx/finance/financiers/${encodeURIComponent(financierGtid)}/financed-companies`,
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
        return (await r.json()) as FinancedCompaniesResponse;
      },
      enabled: !!financierGtid,
      refetchInterval: 30_000,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
      retry: false,
    });

  const companies = data?.companies ?? [];
  const summary = data?.summary ?? {};
  const totalBorrowers = summary.totalBorrowers ?? companies.length;
  const activeLoans = summary.activeLoans ?? companies.reduce((s, c) => s + (c.activeLoansCount || 0), 0);
  const totalFinancedUsd = summary.totalFinancedUsd ?? companies.reduce((s, c) => s + (c.totalFinancedUsd || 0), 0);

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Financed Companies"
        subtitle={`Your private borrower directory · repayment performance · non-marketplace${financierGtid ? ` · ${financierGtid}` : ""}`}
        action={
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Refresh financed-companies directory"
          >
            {isFetching ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-1" />}
            Refresh
          </Button>
        }
      />

      {/* Privacy notice — route-enforced, restated for the operator */}
      <Card className="p-2.5 flex items-center gap-2 border-emerald-500/30 bg-emerald-500/5">
        <ShieldCheck className="w-4 h-4 text-emerald-500 flex-shrink-0" />
        <p className="text-[10px] text-muted-foreground">
          This directory is private — only borrowers with a real financing relationship with this
          financier are listed. It is never shared with other financiers.
        </p>
      </Card>

      {/* Summary tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {[
          { label: "Borrowers", value: String(totalBorrowers), tone: "border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-200" },
          { label: "Active loans", value: String(activeLoans), tone: "border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400" },
          { label: "Total financed", value: fmtUsd(totalFinancedUsd), tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
        ].map((t) => (
          <div key={t.label} className={`p-2.5 rounded-lg border ${t.tone}`}>
            <p className="text-lg font-bold leading-none truncate">{t.value}</p>
            <p className="text-[10px] uppercase tracking-wide mt-1 opacity-80">{t.label}</p>
          </div>
        ))}
      </div>

      {/* Directory table */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-xs">Loading financed-companies directory…</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <p className="text-xs text-muted-foreground">
              Could not load the directory — {error instanceof Error ? error.message : "unknown error"}
            </p>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        ) : companies.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <Inbox className="w-5 h-5 text-muted-foreground" />
            <p className="text-xs text-muted-foreground max-w-sm text-center">
              No borrowers in your financed-companies directory yet.
            </p>
            <p className="text-[10px] text-muted-foreground max-w-md text-center">
              Borrowers appear here once you disburse a financing case to them (Financing
              Opportunities → bid → accept → disburse).
            </p>
          </div>
        ) : (
          <div className="max-h-[520px] overflow-y-auto scrollbar-thin">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[860px]">
                <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Company</th>
                    <th scope="col" className="text-center p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Active loans</th>
                    <th scope="col" className="text-right p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Total financed</th>
                    <th scope="col" className="text-center p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Trust score</th>
                    <th scope="col" className="text-right p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Last financed</th>
                    <th scope="col" className="text-center p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">History</th>
                  </tr>
                </thead>
                <tbody>
                  {companies.map((c) => {
                    const isOpen = !!expanded[c.borrowerGtid];
                    const history = c.history ?? [];
                    return (
                      <Fragment key={c.borrowerGtid}>
                        <tr
                          className="border-b border-slate-200/60 dark:border-slate-800/60 hover:bg-slate-500/5 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="p-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <div className="w-7 h-7 rounded-md bg-slate-500/10 border border-slate-500/30 flex items-center justify-center shrink-0">
                                <Building2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold truncate">{c.legalName}</p>
                                <p className="text-[10px] text-muted-foreground font-mono truncate">
                                  {c.maskedGtid}
                                  {c.tenantType ? ` · ${c.tenantType}` : ""}
                                  {c.country ? ` · ${c.country}` : ""}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="p-2.5 text-center font-mono">{c.activeLoansCount}</td>
                          <td className="p-2.5 text-right font-mono">{fmtUsd(c.totalFinancedUsd)}</td>
                          <td className="p-2.5 text-center">
                            <Badge variant="outline" className={`text-[0.6rem] font-bold px-2 py-0.5 ${trustTone(c.trustScore)}`}>
                              {c.trustScore != null ? `${c.trustScore}/100` : "—"}
                            </Badge>
                          </td>
                          <td className="p-2.5 text-right text-muted-foreground">{fmtDate(c.lastFinancedAt)}</td>
                          <td className="p-2.5 text-center">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[10px]"
                              onClick={() => setExpanded((e) => ({ ...e, [c.borrowerGtid]: !e[c.borrowerGtid] }))}
                              aria-expanded={isOpen}
                              aria-label={`Toggle financing history for ${c.legalName}`}
                              disabled={history.length === 0}
                            >
                              {isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                              {history.length} case{history.length === 1 ? "" : "s"}
                            </Button>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr className="bg-slate-500/[0.03] dark:bg-slate-900/40">
                            <td colSpan={6} className="p-0">
                              <div className="p-3 border-y border-slate-200/60 dark:border-slate-800/60">
                                <p className="text-[10px] uppercase tracking-wide font-semibold text-muted-foreground flex items-center gap-1.5 mb-2">
                                  <History className="w-3 h-3" />
                                  Financing history — {c.legalName} ({history.length} case{history.length === 1 ? "" : "s"})
                                </p>
                                <div className="overflow-x-auto">
                                  <table className="w-full text-[11px] min-w-[760px]">
                                    <thead>
                                      <tr className="text-muted-foreground">
                                        <th scope="col" className="text-left p-1.5 font-semibold text-[9px] uppercase tracking-wide">Case</th>
                                        <th scope="col" className="text-left p-1.5 font-semibold text-[9px] uppercase tracking-wide">USTN</th>
                                        <th scope="col" className="text-right p-1.5 font-semibold text-[9px] uppercase tracking-wide">Amount</th>
                                        <th scope="col" className="text-right p-1.5 font-semibold text-[9px] uppercase tracking-wide">APR / tenor</th>
                                        <th scope="col" className="text-left p-1.5 font-semibold text-[9px] uppercase tracking-wide">Collateral</th>
                                        <th scope="col" className="text-left p-1.5 font-semibold text-[9px] uppercase tracking-wide">Status</th>
                                        <th scope="col" className="text-left p-1.5 font-semibold text-[9px] uppercase tracking-wide">Margin call</th>
                                        <th scope="col" className="text-right p-1.5 font-semibold text-[9px] uppercase tracking-wide">Created</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {history.map((h) => (
                                        <tr key={h.caseId} className="border-t border-slate-200/50 dark:border-slate-800/50">
                                          <td className="p-1.5 font-mono text-[10px]">{h.caseId}</td>
                                          <td className="p-1.5 font-mono text-[10px] text-muted-foreground">{h.ustn || "—"}</td>
                                          <td className="p-1.5 text-right font-mono">{fmtUsd(h.amountUsd)}</td>
                                          <td className="p-1.5 text-right font-mono text-muted-foreground">
                                            {h.apr != null ? `${h.apr}%` : "—"} / {h.tenorDays != null ? `${h.tenorDays}d` : "—"}
                                          </td>
                                          <td className="p-1.5 text-muted-foreground">
                                            {h.collateralType
                                              ? `${h.collateralType}${h.collateralValueUsd != null ? ` · ${fmtUsd(h.collateralValueUsd)}` : ""}`
                                              : "—"}
                                          </td>
                                          <td className="p-1.5"><CaseStatusBadge status={h.status} /></td>
                                          <td className="p-1.5">
                                            {h.marginCallTriggered ? (
                                              <Badge variant="outline" className="text-[0.55rem] font-bold px-1.5 py-0 border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400">
                                                TRIGGERED
                                              </Badge>
                                            ) : (
                                              <span className="text-[10px] text-muted-foreground">no</span>
                                            )}
                                          </td>
                                          <td className="p-1.5 text-right text-muted-foreground">{fmtDate(h.createdAt)}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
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

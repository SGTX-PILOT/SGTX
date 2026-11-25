"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// COCKPIT-Phase 4: /home route — action-first home WITH role-specific dashboard.
// ═════════════════════════════════════════════════════════════════════════════════
//
// Answers the 5 questions (T1) AND shows the role-specific dashboard (T2):
//   1. What needs my attention?     (numbered task list, each → trade + action)
//   2. What is happening now?        (active trades count + role-specific exec cards)
//   3. What is blocked?              (blockers with owner)
//   4. What needs my approval?       (pending approvals)
//   5. What changed?                 (recent activity, max 7)
//
// PLUS the role-specific executive cards (restored from the legacy CommandCenter):
//   Buyer: Open Trades, Active Shipments, Pending Approvals, Outstanding, Compliance Alerts, Active Disputes
//   Seller: Outbound Trades, Containers, Trade Value, SGTX Fees, Distressed Alerts, Quotes Pending
//   LSP: Assignments, In Transit, Milestones Due, Revenue, Open RFQs, Active Jobs
//   Ship: Vessels, Containers, Releases Pending, B/L Issued, Bookings, eBL Signatures
//   Lab: Test Requests, In Testing, Reports Issued, Pass Rate
//   QC: Inspections, Scheduled, Field Reports, Pass Rate
//   CBR: Declarations, Certificates, Clearance Rate, Pending
//   Bank/PFI: Open RFQs, My Bids, Exposure, Active Loans, Margin Calls, Repayments
//   Gov: National Trades, Cross-border Flow, Customs Pending, FX Alerts, Clearances, Multi-Agency
//
// PLUS quick actions (role-specific navigation shortcuts).

import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { CockpitShell, shouldShowAdmin } from "@/components/cockpit/CockpitShell";
import { CockpitHome2026 } from "@/components/sgtx/CockpitHome2026";
import { useUiRenovation } from "@/lib/ui/use-ui-renovation";
import { HealthScoreComposite } from "@/components/sgtx/HealthScoreComposite";
import { useSession, fetchWithAuth } from "@/lib/cockpit/session";
import { useCockpitLocale } from "@/lib/cockpit/use-locale";
import { fmtMoney, fmtDate, statusLabel } from "@/lib/cockpit/format";
import {
  AlertTriangle, ArrowRight, CheckCircle2, Clock, ListTodo, Activity,
  ChevronRight, Bell, ShoppingBag, Store, Ship, Package, Banknote,
  ShieldCheck, Gavel, FileText, DollarSign, Users, FlaskConical,
  Truck, Container, Cpu, Inbox, Megaphone, PackageCheck, TrendingUp,
  Scale, RefreshCw, Globe2, Landmark, Settings,
} from "lucide-react";

interface DashboardData {
  tenant?: { gtid: string; legalName: string; type: string; country?: string };
  inbox?: any[];
  tradesAsBuyer?: any[];
  tradesAsSeller?: any[];
  activities?: any[];
  invoices?: any[];
  shipmentsCarrier?: any[];
  customsDecls?: any[];
  labTests?: any[];
  qcInspections?: any[];
  financingBids?: any[];
  openFinancingRequests?: any[];
  disputes?: any[];
}

const STATUS_ACTIVE = new Set([
  "PENDING_SELLER_RESPONSE", "BUYER_SUBMITTED", "QUOTE_ACCEPTED",
  "CONTRACT_SIGNED", "IN_EXECUTION", "INSPECTION_REQUIRED",
  "CUSTOMS_PENDING", "PAYMENT_DUE",
]);

function deriveAction(item: any, tenantGtid: string): { href: string; actionLabel: string } {
  const ustn = item.trade?.ustn;
  const workspace = ustn ? `/trades/${ustn}` : "/trades";
  switch (item.category || "") {
    case "QUOTE_RESPONSE": return { href: `${workspace}`, actionLabel: "Review quote" };
    case "CONTRACT_SIGN": return { href: `${workspace}`, actionLabel: "Sign contract" };
    case "MILESTONE_CONFIRM": return { href: `${workspace}`, actionLabel: "Confirm milestone" };
    case "INVOICE_APPROVE": return { href: `${workspace}`, actionLabel: "Approve invoice" };
    case "CUSTOMS_HOLD": return { href: `${workspace}`, actionLabel: "Resolve customs hold" };
    case "INSPECTION_RESULT": return { href: `${workspace}`, actionLabel: "Review inspection" };
    case "FINANCING_BID": return { href: `${workspace}`, actionLabel: "Review bid" };
    case "DISPUTE_FILED": return { href: `${workspace}`, actionLabel: "View dispute" };
    default: return { href: workspace, actionLabel: "Open trade" };
  }
}

export default function HomePage() {
  const { payload, ready } = useSession();
  const { t } = useCockpitLocale();
  // Hydration guard (canonical useSyncExternalStore pattern): the session
  // store may be populated by a module-level microtask BEFORE React's first
  // client render, which would make the first client render differ from the
  // SSR HTML ("Loading session…") and log a hydration mismatch. The
  // server-snapshot gate keeps the first client render identical to SSR; the
  // real shell swaps in right after hydration — no setState-in-effect.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

  const { data, isLoading } = useQuery<DashboardData>({
    queryKey: ["cockpit-dashboard", payload?.tenantGtid],
    queryFn: async () => {
      const res = await fetchWithAuth(`/api/sgtx/dashboard?tenant=${encodeURIComponent(payload!.tenantGtid!)}`);
      if (!res.ok) throw new Error(`Failed to load dashboard (${res.status})`);
      return res.json();
    },
    enabled: ready && !!payload?.tenantGtid,
  });

  // B-1 (audit — placeholder ExecCards): /api/sgtx/dashboard returns no
  // repayment slice for BANK/PFI tenants, and GET /api/sgtx/financing/repay
  // is a ledger of repayments ALREADY received (rows carry status
  // DETECTED/CONFIRMED/REVERSED — payments that already happened), so it
  // cannot express "not yet paid" dues. The honest source for the
  // Repayments Due card is the financier's live TradeFinanceCase portfolio —
  // the same feed /money's Portfolio section consumes — where each case
  // carries status, repaymentDate and repaymentAmountUsd.
  const repaymentsQ = useQuery<{ cases: any[] }>({
    queryKey: ["cockpit-repayments", payload?.tenantGtid],
    queryFn: async () => {
      const res = await fetchWithAuth(`/api/sgtx/finance/cases/financier/${encodeURIComponent(payload!.tenantGtid!)}`);
      if (!res.ok) throw new Error(`Failed to load repayments (${res.status})`);
      return res.json();
    },
    enabled: ready && !!payload?.tenantGtid && (data?.tenant?.type === "BANK" || data?.tenant?.type === "PFI"),
    retry: false,
  });

  // DYNAMIC — ADM live metrics (same feed AdminCommandCenter polls) for the
  // admin exec cards (Total Tenants / Open Incidents / Governor Decisions).
  const adminMetricsQ = useQuery<any>({
    queryKey: ["cockpit-admin-metrics"],
    queryFn: async () => {
      const res = await fetchWithAuth("/api/sgtx/admin/metrics");
      if (!res.ok) throw new Error(`Failed to load admin metrics (${res.status})`);
      return res.json();
    },
    enabled: ready && data?.tenant?.type === "ADM",
    retry: false,
  });

  // DYNAMIC — MP live partner feeds for the marketplace exec cards
  // (leads / webhooks / revenue / api-key status).
  const mpQ = useQuery<any>({
    queryKey: ["cockpit-mp-feeds", payload?.tenantGtid],
    queryFn: async () => {
      const partnerGtid = payload!.tenantGtid!;
      const [leadsRes, webhooksRes, revenueRes, apiKeyRes] = await Promise.all([
        fetchWithAuth(`/api/sgtx/marketplace/leads?partnerGtid=${encodeURIComponent(partnerGtid)}`),
        fetchWithAuth(`/api/sgtx/marketplace/webhooks?partnerGtid=${encodeURIComponent(partnerGtid)}`),
        fetchWithAuth(`/api/sgtx/marketplace/revenue?partnerGtid=${encodeURIComponent(partnerGtid)}`),
        fetchWithAuth(`/api/sgtx/marketplace/api-keys?partnerGtid=${encodeURIComponent(partnerGtid)}`),
      ]);
      const [leads, webhooks, revenue, apiKey] = await Promise.all([
        leadsRes.ok ? leadsRes.json() : null,
        webhooksRes.ok ? webhooksRes.json() : null,
        revenueRes.ok ? revenueRes.json() : null,
        apiKeyRes.ok ? apiKeyRes.json() : null,
      ]);
      return { leadsSummary: leads?.summary ?? null, webhooks, revenue, apiKey };
    },
    enabled: ready && !!payload?.tenantGtid && data?.tenant?.type === "MP",
    retry: false,
  });

  // UI 2026 RENOVATION flag — read BEFORE the loading guard below so the hook
  // count is identical on every render (rules of hooks). The guard returns
  // early during loading; useUiRenovation must run unconditionally.
  const { renovated } = useUiRenovation();

  if (!mounted || !ready) return <div className="min-h-screen flex items-center justify-center text-sm text-muted-foreground">{t("common.loadingSession")}</div>;
  if (!payload) return null;

  const tenantType = data?.tenant?.type || "";
  const tenantName = data?.tenant?.legalName;
  const allTrades = [...(data?.tradesAsBuyer || []), ...(data?.tradesAsSeller || [])];
  const activeTrades = allTrades.filter((t) => STATUS_ACTIVE.has(t.status));
  const inbox = (data?.inbox || []).filter((i) => !i.dismissed);
  const pendingApprovals = inbox.filter((i) => i.category === "NEEDS_APPROVAL" || i.category === "APPROVAL");
  const blockers = inbox.filter((i) => i.category === "BLOCKER" || i.category === "URGENT" || i.priority === "HIGH");
  const attention = inbox.filter((i) => i.priority === "HIGH" || i.priority === "MEDIUM").slice(0, 5);
  const recentActivity = (data?.activities || []).slice(0, 7);

  // Derive role-specific executive cards
  const execCards = deriveExecCards(tenantType, data, allTrades, activeTrades, {
    cases: repaymentsQ.data?.cases,
    isLoading: repaymentsQ.isLoading,
    isError: repaymentsQ.isError,
  }, {
    adminMetrics: adminMetricsQ.data,
    adminLoading: adminMetricsQ.isLoading,
    adminError: adminMetricsQ.isError,
    mp: mpQ.data,
    mpLoading: mpQ.isLoading,
    mpError: mpQ.isError,
  });
  const quickActions = deriveQuickActions(tenantType);

  // ── UI 2026 RENOVATION (operator directive Part D) ──────────────────────
  // Flag-gated: when the renovation flag is ON AND the session is ready,
  // render the renovated cockpit content (CockpitHome2026) inside the
  // also-renovated shell (CockpitShell → SgtxAppShell via its own flag
  // delegation). All hooks above have already run, so this early return
  // respects the rules of hooks.
  if (renovated && payload?.tenantGtid) {
    return (
      <CockpitShell roleLabel={payload.role} tenantName={tenantName} showAdmin={shouldShowAdmin(tenantType)}>
        <CockpitHome2026 />
      </CockpitShell>
    );
  }

  return (
    <CockpitShell
      roleLabel={payload.role}
      tenantName={tenantName}
      showAdmin={shouldShowAdmin(tenantType)}
    >
      <div className="page-enter space-y-6">
        {/* Welcome header */}
        <header className="animate-fade-in">
          <h1 className="text-2xl font-semibold tracking-tight">
            {tenantName || "Welcome"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {payload.role?.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())} · {t("home.subtitle")}
          </p>
        </header>

        {/* ── TRADE HEALTH SCORE COMPOSITE (v17 §16.3 TCC + §12G.7) ──── */}
        {/* 0-100 composite across all active trades — Compliance 20% +
            Documentation 20% + Logistics 15% + Payment 15% + Risk 20% +
            Timeline 10%. Shows "—" when the tenant has no active trades. */}
        <section aria-label="Trade Health Score composite" className="gradient-overlay-purple rounded-2xl animate-fade-in">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
            Portfolio Health
          </h2>
          <HealthScoreComposite />
        </section>

        {/* ── ROLE-SPECIFIC EXECUTIVE CARDS (T2 dashboard) ─────────────── */}
        {execCards.length > 0 && (
          <section className="animate-fade-in">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              {statusLabel(tenantType)} Dashboard
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {execCards.map((card, i) => (
                <div key={i} className={`animate-fade-in-stagger-${(i % 6) + 1} min-w-0`}>
                  <ExecCard {...card} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ── QUICK ACTIONS ──────────────────────────────────────────── */}
        {quickActions.length > 0 && (
          <section className="animate-fade-in">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">Quick Actions</h2>
            <div className="flex flex-wrap gap-2">
              {quickActions.map((qa, i) => (
                <Link key={i} href={qa.href} className="glass-card-hover badge-premium inline-flex items-center gap-1.5 px-3 h-9 rounded-md border border-border bg-card/40 hover:bg-muted text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background min-h-[36px]">
                  <qa.icon className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                  {qa.label}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* ── THE 5 QUESTIONS (T1) ──────────────────────────────────── */}
        <div className="premium-scroll space-y-5 max-w-3xl pt-2 border-t border-border/40">
          {/* Q1 — Needs attention */}
          <Section icon={ListTodo} title={t("home.needsAttention")} count={attention.length} empty={t("home.noUrgent")} emptyIcon={CheckCircle2}>
            {attention.length > 0 ? (
              <ol className="space-y-2">
                {attention.map((item, i) => {
                  const action = deriveAction(item, payload.tenantGtid!);
                  return (
                    <li key={item.id || i}>
                      <Link href={action.href} className="glass-card-hover flex items-start gap-3 p-3 rounded-md border border-border hover:bg-muted/40 transition group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <span className="flex-shrink-0 w-5 h-5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[0.65rem] font-semibold inline-flex items-center justify-center">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{item.title || item.message || "Action required"}</p>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">{item.trade?.commodity || "Trade"} · {action.actionLabel}</p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-foreground flex-shrink-0 mt-1" aria-hidden="true" />
                      </Link>
                    </li>
                  );
                })}
              </ol>
            ) : null}
          </Section>

          {/* Q2 — Happening now */}
          <Section icon={Activity} title={t("home.happeningNow")} count={activeTrades.length}>
            <Link href="/trades?filter=active" className="glass-card glass-card-hover wide-card block rounded-md border border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-2xl font-semibold">{activeTrades.length}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{t("home.activeTradesCount")}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground" aria-hidden="true" />
              </div>
            </Link>
          </Section>

          {/* Q3 — Blocked */}
          <Section icon={AlertTriangle} title={t("home.blocked")} count={blockers.length} empty={t("home.noBlockers")} emptyIcon={CheckCircle2}>
            {blockers.length > 0 ? (
              <ul className="space-y-2">
                {blockers.slice(0, 5).map((b, i) => {
                  const action = deriveAction(b, payload.tenantGtid!);
                  return (
                    <li key={b.id || i}>
                      <Link href={action.href} className="glass-card-hover block p-3 rounded-md border border-red-500/30 bg-red-50/30 dark:bg-red-950/10 hover:bg-red-50/50 dark:hover:bg-red-950/20 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <p className="text-sm font-medium">{b.title || b.message}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{b.trade?.commodity || "Trade"} · {action.actionLabel}</p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Section>

          {/* Q4 — Needs approval */}
          <Section icon={Bell} title={t("home.needsApproval")} count={pendingApprovals.length} empty={t("home.noApprovals")} emptyIcon={CheckCircle2}>
            {pendingApprovals.length > 0 ? (
              <ul className="space-y-2">
                {pendingApprovals.slice(0, 5).map((a, i) => {
                  const action = deriveAction(a, payload.tenantGtid!);
                  return (
                    <li key={a.id || i}>
                      <Link href={action.href} className="glass-card-hover block p-3 rounded-md border border-border hover:bg-muted/40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        <p className="text-sm font-medium">{a.title || a.message}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{a.trade?.commodity || "Trade"} · {action.actionLabel}</p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </Section>

          {/* Q5 — Recent changes */}
          <Section icon={Clock} title={t("home.recentChanges")} count={recentActivity.length} empty={t("home.noActivity")} emptyIcon={Clock}>
            {recentActivity.length > 0 ? (
              <ol className="space-y-2">
                {recentActivity.map((a, i) => (
                  <li key={a.id || i} className="text-sm flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/40 mt-1.5 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-foreground truncate">{a.description || a.action}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{a.actor?.legalName || a.actorGtid || "System"} · {fmtDate(a.createdAt)}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : null}
          </Section>
        </div>
      </div>
    </CockpitShell>
  );
}

// ── Role-specific executive cards ───────────────────────────────────────────────

interface ExecCardData {
  label: string;
  value: string;
  sub?: string;
  icon: any;
  accent: string;
  href?: string;
  trend?: string;
}

// B-1: live repayment portfolio input for the BANK/PFI Repayments Due card.
// `cases` is undefined until the financier-cases query resolves.
interface RepaymentsInput {
  cases?: any[];
  isLoading: boolean;
  isError: boolean;
}

// DYNAMIC — live inputs for the ADM and MP exec cards (previously "—" and
// hardcoded "100%" placeholders). Both resolve only for the matching tenant
// type, mirroring the repayments pattern above.
interface ExtrasInput {
  adminMetrics?: any;
  adminLoading?: boolean;
  adminError?: boolean;
  mp?: { leadsSummary?: any; webhooks?: any; revenue?: any; apiKey?: any };
  mpLoading?: boolean;
  mpError?: boolean;
}

function deriveExecCards(tenantType: string, data: DashboardData | undefined, allTrades: any[], activeTrades: any[], repayments?: RepaymentsInput, extras?: ExtrasInput): ExecCardData[] {
  const inbox = data?.inbox || [];
  const invoices = data?.invoices || [];
  const tradesAsBuyer = data?.tradesAsBuyer || [];
  const tradesAsSeller = data?.tradesAsSeller || [];
  const shipmentsCarrier = data?.shipmentsCarrier || [];
  const labTests = data?.labTests || [];
  const qcInspections = data?.qcInspections || [];
  const customsDecls = data?.customsDecls || [];
  const financingBids = data?.financingBids || [];
  const openFinancingRequests = data?.openFinancingRequests || [];
  const disputes = data?.disputes || [];

  const overdueAmount = invoices.filter((i: any) => i.status === "OVERDUE").reduce((s: number, i: any) => s + (i.amount || 0), 0);
  const complianceAlerts = inbox.filter((i: any) => i.category === "COMPLIANCE").length;
  const activeDisputes = disputes.filter((d: any) => d.status !== "RESOLVED");
  const totalValue = tradesAsSeller.reduce((s: number, t: any) => s + (t.totalValue || 0), 0);
  const distressedAlerts = allTrades.filter((t: any) => t.status === "DISTRESSED").length;
  const lspOpenRfqs = inbox.filter((i: any) => i.category === "LSP_RFQ").length;
  const lspActiveJobs = shipmentsCarrier.filter((s: any) => s.status === "IN_TRANSIT").length;

  // DYNAMIC — QC pass rate computed from completed inspections carrying a
  // verdict (PASS/FAIL/CONDITIONAL_PASS) — replaces the hardcoded "94%".
  const qcTerminal = qcInspections.filter(
    (q: any) => String(q.status || "").toUpperCase() === "COMPLETED" && !!q.result,
  );
  const qcPassed = qcTerminal.filter((q: any) => ["PASS", "CONDITIONAL_PASS"].includes(String(q.result || "").toUpperCase()));
  const qcPassRate = qcTerminal.length > 0
    ? Math.round((qcPassed.length / qcTerminal.length) * 1000) / 10
    : null;

  // DYNAMIC — LSP fleet: distinct truck numbers actually under assignment
  // (the dashboard returns full Shipment rows for the carrier slice).
  const lspFleetTrucks = new Set(shipmentsCarrier.map((s: any) => s.truckNumber).filter(Boolean));

  // B-1 (LAB Pass Rate) — computed from the labTests slice the dashboard
  // already returns, mirroring the LAB compliantRate semantics of
  // /api/sgtx/performance: numerator = passFail "PASS"; denominator = tests
  // with a terminal verdict (status COMPLETED/REVIEWED/FAILED, or an explicit
  // passFail). FAILED verdicts drag the rate down; the fake "+2%" trend is
  // dropped — the sub carries the real counts instead.
  const labTerminal = labTests.filter((l: any) =>
    ["COMPLETED", "REVIEWED", "FAILED"].includes(String(l.status || "").toUpperCase()) || !!l.passFail);
  const labPassed = labTerminal.filter((l: any) => String(l.passFail || "").toUpperCase() === "PASS");
  const labPassRate = labTerminal.length > 0
    ? Math.round((labPassed.length / labTerminal.length) * 1000) / 10
    : null;

  // B-1 (BANK/PFI Repayments Due) — real repayment obligations from the
  // financier's TradeFinanceCase portfolio: open positions in the REPAYMENT
  // phase, plus any case whose repayment date is already reached or falls
  // within the next 7 days. Settled cases (CLOSED/REJECTED/CANCELLED) are
  // excluded so repaid history never counts as due.
  const repaymentsDue: any[] = [];
  let repaymentsDueUsd = 0;
  if (repayments?.cases) {
    const horizonMs = Date.now() + 7 * 86_400_000;
    for (const c of repayments.cases) {
      const status = String(c?.status || "").toUpperCase();
      if (["CLOSED", "REJECTED", "CANCELLED"].includes(status)) continue;
      const dueAt = c?.repaymentDate ? new Date(c.repaymentDate).getTime() : null;
      if (status === "REPAYMENT" || (dueAt !== null && dueAt <= horizonMs)) {
        repaymentsDue.push(c);
        repaymentsDueUsd += Number(c?.repaymentAmountUsd) || 0;
      }
    }
  }
  const repaymentsCard: ExecCardData = !repayments || repayments.isError
    ? { label: "Repayments Due", value: "—", sub: "unavailable", icon: RefreshCw, accent: "#fb923c", href: "/money" }
    : repayments.isLoading
      ? { label: "Repayments Due", value: "—", sub: "loading portfolio", icon: RefreshCw, accent: "#fb923c", href: "/money" }
      : {
          label: "Repayments Due",
          value: String(repaymentsDue.length),
          sub: repaymentsDue.length === 0
            ? "no active repayments"
            : repaymentsDueUsd > 0 ? `${fmtMoney(repaymentsDueUsd, "USD")} due` : "repayment active",
          icon: RefreshCw,
          accent: "#fb923c",
          href: "/money",
        };

  // B-1 (GOV Multi-Agency) — breadth of agency touchpoints on the
  // regulator's desk: distinct inbox alert categories (customs, compliance,
  // FX, …). The dashboard gates every other slice to operational tenant
  // types, so the inbox is the GOV tenant's only live signal.
  const govAgencyCategories = new Set(
    inbox.map((i: any) => i.category).filter((c: any) => !!c),
  );

  switch (tenantType) {
    case "TRD":
      return [
        { label: "Open Trades", value: String(activeTrades.length), sub: `${allTrades.length} total`, icon: ShoppingBag, accent: "#1a6fb0", href: "/trades" },
        { label: "Active Shipments", value: String(allTrades.reduce((s, t) => s + (t.shipments?.length || 0), 0)), icon: Ship, accent: "#0ea5e9", href: "/operations" },
        { label: "Pending Approvals", value: String(inbox.length), icon: Clock, accent: "#fbbf24", href: "/home" },
        { label: "Outstanding", value: fmtMoney(overdueAmount, "USD"), sub: `${invoices.length} invoices`, icon: Banknote, accent: "#f87171", href: "/money" },
        { label: "Compliance Alerts", value: String(complianceAlerts), sub: complianceAlerts > 0 ? "needs review" : "all clear", icon: ShieldCheck, accent: "#9333ea", href: "/trust" },
        { label: "Active Disputes", value: String(activeDisputes.length), sub: activeDisputes.length > 0 ? "filed / mediating" : "none active", icon: Gavel, accent: "#dc2626", href: "/trades" },
      ];
    case "LSP":
      return [
        { label: "Assignments", value: String(shipmentsCarrier.length), sub: "active", icon: Package, accent: "#c2410c", href: "/operations" },
        { label: "In Transit", value: String(shipmentsCarrier.filter((s: any) => s.status === "IN_TRANSIT").length), icon: Truck, accent: "#ea580c", href: "/operations" },
        { label: "Milestones Due", value: String(inbox.length), icon: Clock, accent: "#fbbf24", href: "/home" },
        { label: "Open RFQs", value: String(lspOpenRfqs), sub: "awaiting response", icon: Inbox, accent: "#0ea5e9", href: "/operations" },
        { label: "Active Jobs", value: String(lspActiveJobs), sub: "in execution", icon: Activity, accent: "#10b981", href: "/operations" },
        // DYNAMIC — fleet = distinct trucks on active assignments (was "—").
        { label: "Fleet", value: String(lspFleetTrucks.size), sub: lspFleetTrucks.size === 0 ? "no trucks assigned yet" : "trucks in service", icon: Truck, accent: "#6b7280", href: "/network" },
      ];
    case "SHIP":
      return [
        { label: "Bookings", value: String(shipmentsCarrier.length), icon: Package, accent: "#0d6efd", href: "/operations" },
        { label: "Containers", value: String(shipmentsCarrier.length), icon: Package, accent: "#0ea5e9", href: "/operations" },
        { label: "Releases Pending", value: String(shipmentsCarrier.filter((s: any) => s.status === "ARRIVED").length), icon: ShieldCheck, accent: "#fbbf24", href: "/operations" },
        { label: "B/L Issued", value: String(shipmentsCarrier.length), icon: FileText, accent: "#a78bfa", href: "/operations" },
        // DYNAMIC — schedules = shipments with a booked ETD; vessels = distinct
        // vessel names actually under this carrier (previously "—" placeholders).
        { label: "Schedules", value: String(shipmentsCarrier.filter((s: any) => s.etd).length), sub: "departures booked", icon: Clock, accent: "#6b7280", href: "/operations" },
        { label: "Vessels", value: String(new Set(shipmentsCarrier.map((s: any) => s.vesselName).filter(Boolean)).size), sub: "vessels in service", icon: Ship, accent: "#0d6efd", href: "/network" },
      ];
    case "LAB":
      return [
        { label: "Test Requests", value: String(labTests.length), icon: FlaskConical, accent: "#16a34a", href: "/operations" },
        { label: "In Testing", value: String(labTests.filter((l: any) => l.status === "TESTING" || l.status === "SAMPLING").length), icon: Cpu, accent: "#fbbf24", href: "/operations" },
        { label: "Reports Issued", value: String(labTests.filter((l: any) => l.status === "COMPLETED").length), icon: FileText, accent: "#10b981", href: "/operations" },
        { label: "Pass Rate", value: labPassRate === null ? "—" : `${labPassRate}%`, sub: labPassRate === null ? "Awaiting results" : `${labPassed.length}/${labTerminal.length} tests passed`, icon: CheckCircle2, accent: "#a78bfa" },
      ];
    case "QC":
      return [
        { label: "Inspections", value: String(qcInspections.length), icon: ShieldCheck, accent: "#9333ea", href: "/operations" },
        { label: "Scheduled", value: String(qcInspections.filter((q: any) => q.status === "SCHEDULED").length), icon: Clock, accent: "#fbbf24", href: "/operations" },
        { label: "Field Reports", value: String(qcInspections.filter((q: any) => q.status === "COMPLETED").length), icon: FileText, accent: "#10b981", href: "/operations" },
        // DYNAMIC — pass rate computed from completed inspections with a
        // verdict (replaces the hardcoded "94%").
        {
          label: "Pass Rate",
          value: qcPassRate === null ? "—" : `${qcPassRate}%`,
          sub: qcPassRate === null ? "Awaiting verdicts" : `${qcPassed.length}/${qcTerminal.length} inspections passed`,
          icon: CheckCircle2,
          accent: "#a78bfa",
        },
      ];
    case "CBR":
      return [
        { label: "Declarations", value: String(customsDecls.length), icon: Landmark, accent: "#ca8a04", href: "/operations" },
        // DYNAMIC — certificates = declarations with an issued declaration
        // number; clearance rate = share of declarations CLEARED/RELEASED
        // (both previously "—" placeholders).
        { label: "Certificates", value: String(customsDecls.filter((d: any) => d.declarationNo).length), sub: "declaration numbers issued", icon: FileText, accent: "#10b981", href: "/operations" },
        {
          label: "Clearance Rate",
          value: customsDecls.length === 0 ? "—" : `${Math.round((customsDecls.filter((d: any) => ["CLEARED", "RELEASED"].includes(d.status)).length / customsDecls.length) * 100)}%`,
          sub: customsDecls.length === 0 ? "no declarations" : "cleared / total",
          icon: CheckCircle2,
          accent: "#a78bfa",
        },
        { label: "Pending", value: String(customsDecls.filter((d: any) => d.status === "PENDING").length), icon: Clock, accent: "#fbbf24", href: "/operations" },
      ];
    case "BANK":
    case "PFI":
      return [
        { label: "Open RFQs", value: String(openFinancingRequests.length), icon: TrendingUp, accent: "#10b981", href: "/money" },
        { label: "My Bids", value: String(financingBids.length), icon: Banknote, accent: "#0ea5e9", href: "/money" },
        { label: "Exposure", value: fmtMoney(financingBids.reduce((s: number, b: any) => s + (b.amountOffered || 0), 0), "USD"), icon: DollarSign, accent: "#fbbf24" },
        { label: "Active Loans", value: String(financingBids.filter((b: any) => b.status === "ACCEPTED").length), icon: Activity, accent: "#0ea5e9", href: "/money" },
        { label: "Margin Calls", value: String(financingBids.filter((b: any) => b.status === "MARGIN_CALL").length), icon: Scale, accent: "#f87171", href: "/money" },
        repaymentsCard,
      ];
    case "GOV":
      return [
        { label: "National Trades", value: String(allTrades.length), sub: "tracked", icon: Globe2, accent: "#b45309", href: "/trades" },
        { label: "Cross-border Flow", value: fmtMoney(totalValue, "USD"), sub: "monitored", icon: DollarSign, accent: "#15803d", href: "/money" },
        { label: "Customs Pending", value: String(inbox.filter((i: any) => i.category === "NEEDS_APPROVAL").length), icon: Landmark, accent: "#ca8a04", href: "/operations" },
        { label: "FX Alerts", value: String(inbox.filter((i: any) => i.category === "COMPLIANCE").length), icon: AlertTriangle, accent: "#f87171", href: "/money" },
        { label: "Pending Clearances", value: String(inbox.filter((i: any) => i.category === "CUSTOMS_PENDING").length), sub: "awaiting decision", icon: Clock, accent: "#fbbf24", href: "/operations" },
        { label: "Multi-Agency", value: govAgencyCategories.size > 0 ? String(govAgencyCategories.size) : "—", sub: govAgencyCategories.size > 0 ? "distinct categories" : "no agency items", icon: Users, accent: "#9333ea", href: "/operations" },
      ];
    case "ADM": {
      // DYNAMIC — admin cards from GET /api/sgtx/admin/metrics (the same feed
      // AdminCommandCenter polls). Replaces "Total Tenants —" and the
      // hardcoded "Loom Verified 100%".
      const m = extras?.adminMetrics;
      const totalTenants = m?.platform?.tenants ?? null;
      const realActiveTrades = m?.platform?.activeTrades ?? null;
      const openIncidents = m?.security?.openIncidents ?? null;
      const governorDecisions = m?.platform?.recentDecisions ?? null;
      return [
        { label: "Total Tenants", value: totalTenants === null ? "—" : String(totalTenants), sub: extras?.adminLoading ? "loading" : extras?.adminError ? "unavailable" : "onboarded", icon: Users, accent: "#6b7280", href: "/admin" },
        { label: "Active Trades", value: realActiveTrades === null ? String(allTrades.length) : String(realActiveTrades), sub: "platform-wide", icon: Activity, accent: "#10b981", href: "/admin" },
        { label: "Open Incidents", value: openIncidents === null ? "—" : String(openIncidents), sub: (openIncidents ?? 0) > 0 ? "investigating" : "none open", icon: ShieldCheck, accent: "#f87171", href: "/admin" },
        { label: "Governor Decisions", value: governorDecisions === null ? "—" : String(governorDecisions), sub: "recorded", icon: Scale, accent: "#fbbf24", href: "/admin" },
      ];
    }
    case "MP": {
      // DYNAMIC — marketplace-partner cards from the live partner feeds
      // (/api/sgtx/marketplace/{leads,webhooks,revenue,api-keys}). All four
      // were "—" placeholders.
      const mp = extras?.mp;
      const leadsTotal = mp?.leadsSummary?.total ?? null;
      const leadsPending = mp?.leadsSummary?.pending ?? 0;
      const webhooksRegistered = mp?.webhooks?.partner?.registeredWebhooks?.length ?? 0;
      const deliveryRate = mp?.webhooks?.summary?.deliveryRate ?? null;
      const revenueUsd = mp?.revenue?.totalRevenue ?? mp?.revenue?.revenue ?? null;
      const apiKeyActive = !!mp?.apiKey?.apiKey?.masked;
      return [
        { label: "Leads", value: leadsTotal === null ? "—" : String(leadsTotal), sub: leadsTotal ? `${leadsPending} pending` : "none yet", icon: Users, accent: "#10b981", href: "/operations" },
        { label: "Webhooks", value: String(webhooksRegistered), sub: deliveryRate === null ? "no deliveries yet" : `${deliveryRate}% delivered`, icon: Activity, accent: "#0ea5e9", href: "/operations" },
        { label: "Revenue", value: revenueUsd === null ? "—" : fmtMoney(revenueUsd, "USD"), sub: "attributed share", icon: DollarSign, accent: "#fbbf24", href: "/money" },
        { label: "API Keys", value: apiKeyActive ? "Active" : "—", sub: apiKeyActive ? "rotate in portal" : "not issued", icon: Settings, accent: "#a78bfa", href: "/admin" },
      ];
    }
    default:
      return [];
  }
}

// ── Role-specific quick actions ────────────────────────────────────────────────

interface QuickAction {
  label: string;
  icon: any;
  href: string;
}

function deriveQuickActions(tenantType: string): QuickAction[] {
  switch (tenantType) {
    case "TRD":
      return [
        { label: "New Trade Request", icon: ShoppingBag, href: "/trades/new" },
        { label: "Approve Invoice", icon: CheckCircle2, href: "/money" },
        { label: "Upload Document", icon: FileText, href: "/trades" },
        { label: "Track Shipment", icon: Ship, href: "/operations" },
      ];
    case "LSP":
      return [
        { label: "Assign Driver", icon: Users, href: "/operations" },
        { label: "Confirm Milestone", icon: CheckCircle2, href: "/operations" },
        { label: "Upload CMR", icon: FileText, href: "/operations" },
        { label: "Track Fleet", icon: Truck, href: "/operations" },
      ];
    case "SHIP":
      return [
        { label: "Issue B/L", icon: FileText, href: "/operations" },
        { label: "Authorise Release", icon: ShieldCheck, href: "/operations" },
        { label: "Update AIS", icon: Ship, href: "/operations" },
        { label: "Add Vessel", icon: Ship, href: "/network" },
      ];
    case "LAB":
      return [
        { label: "Start Sampling", icon: FlaskConical, href: "/operations" },
        { label: "Release Report", icon: FileText, href: "/operations" },
      ];
    case "QC":
      return [
        { label: "Start Inspection", icon: ShieldCheck, href: "/operations" },
        { label: "Issue Report", icon: CheckCircle2, href: "/operations" },
      ];
    case "CBR":
      return [
        { label: "File Declaration", icon: Landmark, href: "/operations" },
        { label: "Issue Certificate", icon: FileText, href: "/operations" },
        { label: "Clear Shipment", icon: CheckCircle2, href: "/operations" },
      ];
    case "BANK":
    case "PFI":
      return [
        { label: "Submit Bid", icon: Banknote, href: "/money" },
        { label: "Review RFQ", icon: FileText, href: "/money" },
        { label: "Margin Call", icon: AlertTriangle, href: "/money" },
      ];
    case "GOV":
      return [
        { label: "Assess Declaration", icon: Landmark, href: "/operations" },
        { label: "Reconcile FX", icon: DollarSign, href: "/money" },
        { label: "View Trade Map", icon: Globe2, href: "/trades" },
      ];
    case "ADM":
      return [
        { label: "Manage Tenants", icon: Users, href: "/admin" },
        { label: "View Audit Log", icon: FileText, href: "/admin" },
        { label: "Governor Status", icon: ShieldCheck, href: "/admin" },
      ];
    default:
      return [
        { label: "New Trade Request", icon: ShoppingBag, href: "/trades/new" },
      ];
  }
}

// ── Shared components ───────────────────────────────────────────────────────────

function ExecCard({ label, value, sub, icon: Icon, accent, href, trend }: ExecCardData) {
  const content = (
    <div className="glass-card glass-card-hover wide-card border border-border bg-card/40 hover:bg-muted/40 transition min-w-0">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-1 min-w-0">
        <Icon className="w-3 h-3 flex-shrink-0" style={{ color: accent }} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <p className="text-lg font-semibold truncate" style={{ color: accent }}>{value}</p>
      {sub && <p className="text-[0.6rem] text-muted-foreground mt-0.5 truncate">{sub}</p>}
      {trend && <p className="text-[0.6rem] text-emerald-600 dark:text-emerald-400 mt-0.5">{trend}</p>}
    </div>
  );
  return href ? <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background rounded-lg">{content}</Link> : content;
}

function Section({
  icon: Icon, title, count, empty, emptyIcon, children,
}: {
  icon: any; title: string; count?: number; empty?: string; emptyIcon?: any; children?: React.ReactNode;
}) {
  return (
    <section>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-3.5 h-3.5 text-muted-foreground" />
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">{title}</h2>
        {count !== undefined && count > 0 && <span className="text-xs text-muted-foreground/70">({count})</span>}
      </div>
      {children || (empty && <EmptyState icon={emptyIcon || CheckCircle2} text={empty} />)}
    </section>
  );
}

function EmptyState({ icon: Icon, text }: { icon: any; text: string }) {
  return (
    <div className="glass-card-hover flex items-center gap-2 p-3 rounded-md border border-dashed border-border text-xs text-muted-foreground">
      <Icon className="w-3.5 h-3.5 text-emerald-500 shadow-glow-success rounded-full" />
      <span>{text}</span>
    </div>
  );
}

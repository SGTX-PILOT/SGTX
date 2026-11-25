"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// COCKPIT HOME 2026 — the renovated representative cockpit experience
// (operator directive Part D, D5)
// ═══════════════════════════════════════════════════════════════════════════════
//
// The renovated /home dashboard. Rendered inside SgtxAppShell (via the flag-
// gated delegation in home/page.tsx) when the UI 2026 renovation flag is ON.
//
// Preserves the existing API contracts exactly:
//   - GET /api/sgtx/dashboard?tenant={gtid}          (tenant + inbox + activity)
//   - GET /api/sgtx/dashboard/health-composite?tenant={gtid}  (0-100 composite)
//
// Renders: welcome header, portfolio-health hero, role-aware KPI cards, a
// needs-attention worklist preview, and a recent-activity stream. Every
// section has explicit loading / error / empty states (D6). Sovereign tokens +
// logical-property utilities (RTL-safe). No new API, no middleware change.

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSession, fetchWithAuth } from "@/lib/cockpit/session";
import { useCockpitLocale } from "@/lib/cockpit/use-locale";
import {
  Package, Bell, AlertTriangle, CheckCircle2, Clock, ArrowUpRight,
  TrendingUp, Loader2, FileText,
} from "lucide-react";

// ── Data shapes (defensive — the dashboard response is loosely typed) ──────
interface DashboardData {
  tenant?: { name?: string; legalName?: string; type?: string; gtid?: string };
  inboxItems?: any[];
  inbox?: any[];
  recentActivity?: any[];
  activities?: any[];
  activeTrades?: any[];
  tradesAsBuyer?: any[];
  tradesAsSeller?: any[];
  counts?: { active?: number; drafts?: number; completed?: number; blocked?: number };
  [k: string]: any;
}
interface HealthData {
  score?: number | null;
  components?: { label?: string; score?: number | null; weight?: number }[];
  [k: string]: any;
}

function healthColor(score: number | null | undefined): string {
  if (score == null) return "var(--sgtx-ink-faint)";
  if (score >= 80) return "var(--sgtx-emerald)";
  if (score >= 60) return "var(--sgtx-cyan)";
  if (score >= 40) return "var(--sgtx-amber)";
  return "var(--sgtx-rose)";
}

export function CockpitHome2026() {
  const { payload, ready } = useSession();
  const { t } = useCockpitLocale();
  const tenantGtid = payload?.tenantGtid;

  const dashboardQ = useQuery<DashboardData>({
    queryKey: ["cockpit-home-2026", tenantGtid],
    queryFn: async () => {
      const res = await fetchWithAuth(`/api/sgtx/dashboard?tenant=${encodeURIComponent(tenantGtid!)}`);
      if (!res.ok) throw new Error(`Dashboard ${res.status}`);
      return res.json();
    },
    enabled: ready && !!tenantGtid,
    retry: false,
    staleTime: 30_000,
  });

  const healthQ = useQuery<HealthData>({
    queryKey: ["cockpit-health-2026", tenantGtid],
    queryFn: async () => {
      const res = await fetchWithAuth(`/api/sgtx/dashboard/health-composite?tenant=${encodeURIComponent(tenantGtid!)}`);
      if (!res.ok) throw new Error(`Health ${res.status}`);
      return res.json();
    },
    enabled: ready && !!tenantGtid,
    retry: false,
    staleTime: 30_000,
  });

  const data = dashboardQ.data;
  const health = healthQ.data;
  const tenantName = data?.tenant?.legalName || data?.tenant?.name || payload?.sub || "Operator";
  const tenantType = data?.tenant?.type || "";
  const roleLabel = (payload?.role || "").replace(/_/g, " ");
  const inboxItems = data?.inboxItems || data?.inbox || [];
  const activity = data?.recentActivity || data?.activities || [];
  const activeTrades = data?.activeTrades || [];
  const counts = data?.counts;

  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  // KPI cards — derived from the dashboard counts (role-agnostic baseline).
  const kpiCards = [
    { label: "Active Trades", value: counts?.active ?? activeTrades.length, icon: Package, href: "/trades", accent: "var(--sgtx-cyan)" },
    { label: "Needs Attention", value: inboxItems.length, icon: Bell, href: "/operations", accent: "var(--sgtx-amber)" },
    { label: "Blocked", value: counts?.blocked ?? 0, icon: AlertTriangle, href: "/trust", accent: "var(--sgtx-rose)" },
    { label: "Completed", value: counts?.completed ?? 0, icon: CheckCircle2, href: "/trades", accent: "var(--sgtx-emerald)" },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* ── Welcome header ─────────────────────────────────────────────────── */}
      <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl sm:text-3xl font-bold text-[var(--sgtx-ink)] tracking-tight">
            {tenantName}
          </h1>
          <p className="text-sm text-[var(--sgtx-ink-soft)] mt-1">
            <span className="capitalize">{roleLabel.toLowerCase()}</span>
            {tenantType && <> · {tenantType}</>}
            <span className="text-[var(--sgtx-ink-faint)]"> · {today}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/trades/new" className="sgtx-btn-gold">
            <Package className="size-4" /> {t("home.newTrade") || "New Trade"}
          </Link>
        </div>
      </header>

      {/* ── Portfolio health hero ──────────────────────────────────────────── */}
      <section aria-label="Portfolio health" className="sgtx-card-raised p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="sgtx-label-caps">Portfolio Health</h2>
          {healthQ.isLoading && <Loader2 className="size-4 animate-spin text-[var(--sgtx-ink-faint)]" />}
        </div>
        {healthQ.isError ? (
          <ErrorRow message="Unable to load health composite" onRetry={() => healthQ.refetch()} />
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            {/* Score */}
            <div className="flex items-center gap-4">
              <div className="relative size-20 flex-shrink-0">
                <svg viewBox="0 0 80 80" className="size-20 -rotate-90">
                  <circle cx="40" cy="40" r="34" fill="none" stroke="var(--sgtx-hairline)" strokeWidth="6" />
                  <circle
                    cx="40" cy="40" r="34" fill="none"
                    stroke={healthColor(health?.score)} strokeWidth="6" strokeLinecap="round"
                    strokeDasharray={`${(health?.score ?? 0) * 2.136} 213.6`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="font-[family-name:var(--font-display)] text-2xl font-bold text-[var(--sgtx-ink)] sgtx-tabular">
                    {health?.score ?? "—"}
                  </span>
                </div>
              </div>
              <div>
                <div className="text-sm font-medium text-[var(--sgtx-ink)]">Composite Score</div>
                <div className="text-xs text-[var(--sgtx-ink-faint)] mt-0.5">
                  {activeTrades.length} active trade{activeTrades.length === 1 ? "" : "s"}
                </div>
              </div>
            </div>
            {/* Components breakdown */}
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2">
              {(health?.components || []).slice(0, 6).map((c, i) => (
                <div key={i} className="text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[var(--sgtx-ink-soft)] truncate">{c.label || "—"}</span>
                    <span className="font-mono font-semibold text-[var(--sgtx-ink)]">{c.score ?? "—"}</span>
                  </div>
                  <div className="h-1 rounded-full bg-[var(--sgtx-surface-sunken)] overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${c.score ?? 0}%`, background: healthColor(c.score) }}
                    />
                  </div>
                </div>
              ))}
              {!health?.components?.length && !healthQ.isLoading && (
                <div className="col-span-full text-xs text-[var(--sgtx-ink-faint)]">No active trades to score.</div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── KPI cards ──────────────────────────────────────────────────────── */}
      <section aria-label="Key metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="sgtx-card-raised p-4 hover:shadow-[var(--sgtx-shadow-raised)] transition-shadow group"
            >
              <div className="flex items-center justify-between mb-2">
                <Icon className="size-4" style={{ color: card.accent }} />
                <ArrowUpRight className="size-3.5 text-[var(--sgtx-ink-faint)] opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <div className="font-[family-name:var(--font-display)] text-2xl font-bold text-[var(--sgtx-ink)] sgtx-tabular">{card.value}</div>
              <div className="text-xs text-[var(--sgtx-ink-soft)] mt-0.5">{card.label}</div>
            </Link>
          );
        })}
      </section>

      {/* ── Needs attention + Activity (two-column) ────────────────────────── */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Needs attention */}
        <div className="sgtx-card-raised p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="sgtx-label-caps">Needs Attention</h2>
            <Link href="/operations" className="text-xs text-[var(--sgtx-cyan)] hover:underline">{t("common.viewAll") || "View all"}</Link>
          </div>
          {dashboardQ.isLoading ? (
            <SkeletonList />
          ) : dashboardQ.isError ? (
            <ErrorRow message="Unable to load worklist" onRetry={() => dashboardQ.refetch()} />
          ) : inboxItems.length === 0 ? (
            <EmptyRow icon={CheckCircle2} text="No urgent items — you're up to date." />
          ) : (
            <ul className="space-y-1.5">
              {inboxItems.slice(0, 5).map((item: any, i: number) => (
                <li key={item.id || i} className="flex items-center gap-3 p-2 rounded-md hover:bg-[var(--sgtx-surface-sunken)] transition-colors">
                  <span
                    className="sgtx-status-dot flex-shrink-0"
                    style={{ background: item.priority === "high" ? "var(--sgtx-rose)" : "var(--sgtx-amber)" }}
                  />
                  <span className="text-sm text-[var(--sgtx-ink)] flex-1 truncate">{item.title || item.subject || item.type || "Notification"}</span>
                  {item.createdAt && <span className="text-xs text-[var(--sgtx-ink-faint)] font-mono flex-shrink-0"><Clock className="size-3 inline" /></span>}
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent activity */}
        <div className="sgtx-card-raised p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="sgtx-label-caps">Recent Activity</h2>
            <TrendingUp className="size-4 text-[var(--sgtx-ink-faint)]" />
          </div>
          {dashboardQ.isLoading ? (
            <SkeletonList />
          ) : dashboardQ.isError ? (
            <EmptyRow icon={AlertTriangle} text="Activity stream unavailable." />
          ) : activity.length === 0 ? (
            <EmptyRow icon={FileText} text="No recent activity." />
          ) : (
            <ul className="space-y-2">
              {activity.slice(0, 6).map((a: any, i: number) => (
                <li key={i} className="flex items-start gap-3 text-sm">
                  <div className="mt-1.5 size-1.5 rounded-full bg-[var(--sgtx-cyan)] flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-[var(--sgtx-ink)] truncate">{a.summary || a.description || a.type || "Activity"}</div>
                    {a.ustn && <div className="text-xs text-[var(--sgtx-ink-faint)] font-mono mt-0.5">{a.ustn}</div>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────────────────
function SkeletonList() {
  return (
    <ul className="space-y-2">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex items-center gap-3 p-2">
          <div className="size-2 rounded-full bg-[var(--sgtx-surface-sunken)]" />
          <div className="h-3 flex-1 rounded bg-[var(--sgtx-surface-sunken)]" />
        </li>
      ))}
    </ul>
  );
}

function EmptyRow({ icon: Icon, text }: { icon: any; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <Icon className="size-7 text-[var(--sgtx-ink-faint)] opacity-50 mb-2" />
      <p className="text-sm text-[var(--sgtx-ink-faint)]">{text}</p>
    </div>
  );
}

function ErrorRow({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <AlertTriangle className="size-7 text-[var(--sgtx-rose)] mb-2" />
      <p className="text-sm text-[var(--sgtx-ink-soft)] mb-3">{message}</p>
      <button onClick={onRetry} className="text-xs text-[var(--sgtx-cyan)] hover:underline">Retry</button>
    </div>
  );
}

export default CockpitHome2026;

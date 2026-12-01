"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// PortalRegistrationQueue — Admin portal onboarding approval queue
// ═══════════════════════════════════════════════════════════════════════════════
//
// Audit finding: "PortalRegistration admin loop missing" — the backend routes
// (register / list / approve / reject) were complete but had ZERO UI consumers.
// This screen closes that loop: a cross-tenant queue of every portal
// registration on the platform where a PLATFORM_ADMIN can approve or reject
// onboarding requests.
//
// Data source: GET /api/sgtx/portal-registration/list-all (admin-only,
// cross-tenant, joined with tenant legalName/country/type). Polled every 30s;
// window-focus refetch is OFF. Filtering (status / portalCode) is client-side
// so the summary tiles always reflect the global counts.
//
// Mutations: POST /api/sgtx/portal-registration/[id]/approve and .../reject —
// ALWAYS via fetchWithAuth (Bearer JWT + X-CSRF-Token). Plain fetch() for
// mutations is forbidden: the CSRF middleware wall rejects it with 403.
//
// SHIP registrations carry shippingLineDocs (ShippingLineRegistrationDoc —
// one row per jurisdiction × document type). Each registration renders an
// expandable docs row; docs must all be VERIFIED before the registration can
// be approved, so the expanded row offers a "Verify all docs" action that
// POSTs verifiedDocs to the approve endpoint.
// ═══════════════════════════════════════════════════════════════════════════════

import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { SectionHeader } from "@/components/sgtx/widgets";
import { fmtDate } from "@/lib/sgtx/format";
import { useSession, fetchWithAuth } from "@/lib/cockpit/session";
import {
  ClipboardList, CheckCircle2, XCircle, Star, ChevronDown, ChevronRight,
  Loader2, Ship, FileCheck, AlertTriangle, RefreshCw, Inbox, ShieldAlert,
} from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────

interface ShippingDoc {
  id: string;
  jurisdictionCode: string;
  documentType: string;
  documentName: string;
  status: string; // PENDING | VERIFIED | REJECTED | EXPIRED
  rejectionReason?: string | null;
  validUntil?: string | null;
}

interface Registration {
  id: string;
  tenantGtid: string;
  portalCode: string;
  portalName: string;
  status: string; // PENDING | APPROVED | REJECTED | SUSPENDED
  registeredAt: string;
  approvedAt?: string | null;
  approvedBy?: string | null;
  rejectedAt?: string | null;
  rejectedBy?: string | null;
  rejectionReason?: string | null;
  metadata?: string | null;
  isPrimary: boolean;
  shippingLineDocs?: ShippingDoc[];
  tenantLegalName?: string;
  tenantCountry?: string;
  tenantType?: string;
}

interface QueueSummary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  suspended: number;
}

interface ListAllResponse {
  ok: boolean;
  registrations?: Registration[];
  summary?: QueueSummary;
  error?: string;
}

type StatusFilter = "ALL" | "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
type BusyKind = "approve" | "reject" | "verify" | null;

const EMPTY_SUMMARY: QueueSummary = { total: 0, pending: 0, approved: 0, rejected: 0, suspended: 0 };
const ADMIN_ROLES = new Set(["ADMIN", "SGTX_ADMIN", "PLATFORM_ADMIN"]);
const FORBIDDEN_HINT = "Admin session required — use the Admin demo login";

// Status badge tones: PENDING=amber, APPROVED=emerald, REJECTED=rose, SUSPENDED=slate.
const STATUS_TONES: Record<string, string> = {
  PENDING: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
  APPROVED: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
  REJECTED: "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400",
  SUSPENDED: "border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-400",
};

// ── Helpers ──────────────────────────────────────────────────────────────────

function parseMetadata(raw: unknown): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw === "object") return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw)) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function timeAgo(iso: string): string {
  try {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (!isFinite(s) || s < 0) return "just now";
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  } catch {
    return "—";
  }
}

// ── Sub-components ───────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={`text-[0.6rem] font-bold px-2 py-0.5 ${STATUS_TONES[status] || STATUS_TONES.SUSPENDED}`}>
      {status}
    </Badge>
  );
}

function DocStatusBadge({ status }: { status: string }) {
  const tone =
    status === "VERIFIED"
      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
      : status === "REJECTED"
        ? "border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400"
        : status === "EXPIRED"
          ? "border-slate-500/40 bg-slate-500/10 text-slate-500 dark:text-slate-400"
          : "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return (
    <Badge variant="outline" className={`text-[0.55rem] px-1.5 py-0 font-mono ${tone}`}>
      {status}
    </Badge>
  );
}

/** Metadata summary — shows jurisdictions / shippingLineName / agency when present. */
function MetadataSummary({ raw }: { raw: unknown }) {
  const meta = parseMetadata(raw);
  const entries: string[] = [];
  if (typeof meta.shippingLineName === "string" && meta.shippingLineName) {
    entries.push(`Line: ${meta.shippingLineName}`);
  }
  if (Array.isArray(meta.jurisdictions) && meta.jurisdictions.length > 0) {
    entries.push(`Jurisdictions: ${meta.jurisdictions.join(", ")}`);
  }
  if (typeof meta.agency === "string" && meta.agency) {
    entries.push(`Agency: ${meta.agency}`);
  }
  if (typeof meta.jurisdictionCode === "string" && meta.jurisdictionCode) {
    entries.push(`Jurisdiction: ${meta.jurisdictionCode}`);
  }
  if (typeof meta.governmentId === "string" && meta.governmentId) {
    entries.push(`Gov ID: ${meta.governmentId}`);
  }
  if (entries.length === 0) return <span className="text-[10px] text-muted-foreground">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {entries.map((e) => (
        <span
          key={e}
          className="text-[10px] px-1.5 py-0.5 rounded border border-slate-500/30 bg-slate-500/10 text-slate-600 dark:text-slate-300 font-mono truncate max-w-[220px]"
        >
          {e}
        </span>
      ))}
    </div>
  );
}

function SummaryTile({ label, value, active, onClick, tone }: {
  label: string; value: number; active: boolean; onClick: () => void; tone: string;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      className={`p-2.5 rounded-lg border text-left transition-colors ${
        active ? `${tone} font-semibold` : "border-slate-500/20 dark:border-slate-800 bg-slate-500/5 dark:bg-slate-900/50 hover:border-slate-500/40 dark:hover:border-slate-700"
      }`}
    >
      <p className="text-lg font-bold leading-none">{value}</p>
      <p className="text-[10px] uppercase tracking-wide mt-1 opacity-80">{label}</p>
    </button>
  );
}

// ── Main component ───────────────────────────────────────────────────────────

export function PortalRegistrationQueue() {
  const { ready, token, payload } = useSession();
  const qc = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [portalFilter, setPortalFilter] = useState<string>("ALL");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [reasonInvalid, setReasonInvalid] = useState<Record<string, boolean>>({});
  const [rejectOpen, setRejectOpen] = useState<Record<string, boolean>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<Record<string, BusyKind>>({});

  const isAdminRole = !!payload?.role && ADMIN_ROLES.has(payload.role);

  // Cross-tenant queue — polled every 30s, no window-focus refetch.
  const { data, isLoading, isError, error, refetch, isFetching } = useQuery<ListAllResponse>({
    queryKey: ["portal-registration-queue"],
    queryFn: async (): Promise<ListAllResponse> => {
      const r = await fetchWithAuth("/api/sgtx/portal-registration/list-all");
      if (r.status === 403) {
        return { ok: false, registrations: [], summary: EMPTY_SUMMARY, error: FORBIDDEN_HINT };
      }
      if (!r.ok) {
        let msg = `HTTP ${r.status}`;
        try {
          const j = await r.json();
          msg = j?.error || msg;
        } catch { /* ignore */ }
        throw new Error(msg);
      }
      return (await r.json()) as ListAllResponse;
    },
    enabled: ready && !!token,
    refetchInterval: 30_000,
    refetchOnWindowFocus: false,
    staleTime: 15_000,
    retry: false,
  });

  const registrations = useMemo(() => data?.registrations ?? [], [data]);
  const summary = data?.summary ?? EMPTY_SUMMARY;
  const forbidden = !!data?.error && data.error === FORBIDDEN_HINT;

  const portalCodes = useMemo(
    () => Array.from(new Set(registrations.map((r) => r.portalCode))).sort(),
    [registrations],
  );

  const filtered = useMemo(
    () =>
      registrations.filter(
        (r) =>
          (statusFilter === "ALL" || r.status === statusFilter) &&
          (portalFilter === "ALL" || r.portalCode === portalFilter),
      ),
    [registrations, statusFilter, portalFilter],
  );

  // ── Mutations (ALWAYS fetchWithAuth — Bearer + X-CSRF-Token) ──────────────
  async function act(id: string, kind: Exclude<BusyKind, null>, verifiedDocs?: unknown) {
    setBusy((b) => ({ ...b, [id]: kind }));
    try {
      const body: Record<string, unknown> = {
        approvedBy: payload?.tenantGtid || payload?.sub || "",
        verificationNotes: notes[id]?.trim() || "",
      };
      if (verifiedDocs) body.verifiedDocs = verifiedDocs;
      if (kind === "reject") {
        body.rejectedBy = payload?.tenantGtid || payload?.sub || "";
        body.rejectionReason = reasons[id]?.trim() || "";
      }
      const r = await fetchWithAuth(
        `/api/sgtx/portal-registration/${encodeURIComponent(id)}/${kind === "verify" ? "approve" : kind}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      if (r.status === 403) {
        toast.error(FORBIDDEN_HINT);
        return;
      }
      const j = await r.json().catch(() => ({}) as Record<string, unknown>);
      if (!r.ok) {
        toast.error((j?.error as string) || `Request failed (HTTP ${r.status})`);
        return;
      }
      const status = String(j?.status || "");
      if (kind === "reject") {
        toast.success((j?.message as string) || "Registration REJECTED");
      } else if (status === "PENDING") {
        // SHIP flow: not all docs verified yet — remains PENDING.
        toast.info((j?.message as string) || "Registration remains PENDING.");
      } else if (status === "REJECTED") {
        // SHIP auto-reject: a verified doc was marked REJECTED.
        toast.warning((j?.message as string) || "Registration REJECTED — document check failed.");
      } else {
        toast.success((j?.message as string) || "Registration APPROVED");
      }
      await qc.invalidateQueries({ queryKey: ["portal-registration-queue"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Network error");
    } finally {
      setBusy((b) => ({ ...b, [id]: null }));
    }
  }

  function confirmReject(id: string) {
    const reason = reasons[id]?.trim() || "";
    if (!reason) {
      setReasonInvalid((m) => ({ ...m, [id]: true }));
      toast.error("Rejection reason is required");
      return;
    }
    setReasonInvalid((m) => ({ ...m, [id]: false }));
    void act(id, "reject");
  }

  function approve(id: string) {
    void act(id, "approve");
  }

  function verifyAllDocs(reg: Registration) {
    const docs = reg.shippingLineDocs ?? [];
    if (docs.length === 0) return;
    const verifiedDocs = docs.map((d) => ({ docId: d.id, status: "VERIFIED" }));
    void act(reg.id, "verify", verifiedDocs);
  }

  // ── States: session gate / loading / error ─────────────────────────────────
  if (ready && !token) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Registration Queue" subtitle="Approve or reject portal onboarding requests across all tenants" />
        <Card className="p-6 flex items-center gap-3 border-amber-500/30 bg-amber-500/5">
          <ShieldAlert className="w-5 h-5 text-amber-500 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold">{FORBIDDEN_HINT}</p>
            <p className="text-xs text-muted-foreground mt-1">
              Sign in with the Admin demo account, then reopen this tab to review pending registrations.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  if (forbidden) {
    return (
      <div className="space-y-4">
        <SectionHeader title="Registration Queue" subtitle="Approve or reject portal onboarding requests across all tenants" />
        <Card className="p-6 flex items-center gap-3 border-rose-500/30 bg-rose-500/5">
          <ShieldAlert className="w-5 h-5 text-rose-500 flex-shrink-0" />
          <div>
            <p className="text-sm font-semibold">{FORBIDDEN_HINT}</p>
            <p className="text-xs text-muted-foreground mt-1">
              The current session role ({payload?.role || "unknown"}) cannot access the cross-tenant registration queue.
            </p>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Registration Queue"
        subtitle="Approve or reject portal onboarding requests across all tenants · auto-refreshes every 30s"
        action={
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => refetch()}
            disabled={isFetching}
            aria-label="Refresh registration queue"
          >
            {isFetching ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <RefreshCw className="w-3 h-3 mr-1" />}
            Refresh
          </Button>
        }
      />

      {/* Summary tiles — clickable status filters (global counts) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <SummaryTile label="Total" value={summary.total} active={statusFilter === "ALL"}
          onClick={() => setStatusFilter("ALL")}
          tone="border-slate-500/40 bg-slate-500/10 text-slate-700 dark:text-slate-200" />
        <SummaryTile label="Pending" value={summary.pending} active={statusFilter === "PENDING"}
          onClick={() => setStatusFilter("PENDING")}
          tone="border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400" />
        <SummaryTile label="Approved" value={summary.approved} active={statusFilter === "APPROVED"}
          onClick={() => setStatusFilter("APPROVED")}
          tone="border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" />
        <SummaryTile label="Rejected" value={summary.rejected} active={statusFilter === "REJECTED"}
          onClick={() => setStatusFilter("REJECTED")}
          tone="border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400" />
        <SummaryTile label="Suspended" value={summary.suspended} active={statusFilter === "SUSPENDED"}
          onClick={() => setStatusFilter("SUSPENDED")}
          tone="border-slate-500/40 bg-slate-500/10 text-slate-600 dark:text-slate-400" />
      </div>

      {/* Portal filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[10px] uppercase tracking-wide text-muted-foreground font-semibold">Portal</span>
        <Select value={portalFilter} onValueChange={setPortalFilter}>
          <SelectTrigger className="w-[180px] h-8 text-xs" aria-label="Filter by portal">
            <SelectValue placeholder="All portals" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="ALL" className="text-xs">All portals</SelectItem>
            {portalCodes.map((c) => (
              <SelectItem key={c} value={c} className="text-xs font-mono">{c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(statusFilter !== "ALL" || portalFilter !== "ALL") && (
          <Button
            size="sm" variant="ghost" className="h-7 text-xs"
            onClick={() => { setStatusFilter("ALL"); setPortalFilter("ALL"); }}
          >
            Clear filters
          </Button>
        )}
      </div>

      {/* Queue table */}
      <Card className="p-0 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span className="text-xs">Loading registration queue…</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <AlertTriangle className="w-5 h-5 text-amber-500" />
            <p className="text-xs text-muted-foreground">
              Could not load the queue — {error instanceof Error ? error.message : "unknown error"}
            </p>
            <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => refetch()}>Retry</Button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 gap-2">
            <Inbox className="w-5 h-5 text-muted-foreground" />
            <p className="text-xs text-muted-foreground max-w-sm text-center">
              {registrations.length === 0
                ? "No portal registrations yet — submit one from any portal's Register Portal tab"
                : "No registrations match the current filters"}
            </p>
          </div>
        ) : (
          <div className="max-h-[520px] overflow-y-auto scrollbar-thin">
            <div className="overflow-x-auto">
              <table className="w-full text-xs min-w-[980px]">
                <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Tenant</th>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Portal</th>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Status</th>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Registered</th>
                    <th scope="col" className="text-center p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Primary</th>
                    <th scope="col" className="text-left p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Metadata</th>
                    <th scope="col" className="text-right p-2.5 font-semibold text-muted-foreground text-[10px] uppercase tracking-wide">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((reg) => {
                    const docs = reg.shippingLineDocs ?? [];
                    const isShip = reg.portalCode === "SHIP";
                    const isExpanded = !!expanded[reg.id];
                    const rowBusy = busy[reg.id] ?? null;
                    const verifiedCount = docs.filter((d) => d.status === "VERIFIED").length;
                    const allDocsVerified = docs.length > 0 && verifiedCount === docs.length;
                    return (
                      <FragmentRow
                        key={reg.id}
                        reg={reg}
                        docs={docs}
                        isShip={isShip}
                        isExpanded={isExpanded}
                        rowBusy={rowBusy}
                        verifiedCount={verifiedCount}
                        allDocsVerified={allDocsVerified}
                        notes={notes}
                        setNotes={setNotes}
                        reasons={reasons}
                        setReasons={setReasons}
                        reasonInvalid={reasonInvalid}
                        setReasonInvalid={setReasonInvalid}
                        rejectOpen={rejectOpen}
                        setRejectOpen={setRejectOpen}
                        setExpanded={setExpanded}
                        onApprove={() => approve(reg.id)}
                        onConfirmReject={() => confirmReject(reg.id)}
                        onVerifyAll={() => verifyAllDocs(reg)}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      <p className="text-[10px] text-muted-foreground">
        GOV and SHIP registrations require admin approval before activation · auto-approved portals never appear as PENDING ·
        queue data: <span className="font-mono">GET /api/sgtx/portal-registration/list-all</span>
      </p>
    </div>
  );
}

// ── Row fragment (main row + expandable SHIP docs row) ───────────────────────

function FragmentRow({
  reg, docs, isShip, isExpanded, rowBusy, verifiedCount, allDocsVerified,
  notes, setNotes, reasons, setReasons, reasonInvalid, setReasonInvalid, rejectOpen, setRejectOpen,
  setExpanded, onApprove, onConfirmReject, onVerifyAll,
}: {
  reg: Registration;
  docs: ShippingDoc[];
  isShip: boolean;
  isExpanded: boolean;
  rowBusy: BusyKind;
  verifiedCount: number;
  allDocsVerified: boolean;
  notes: Record<string, string>;
  setNotes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  reasons: Record<string, string>;
  setReasons: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  reasonInvalid: Record<string, boolean>;
  setReasonInvalid: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  rejectOpen: Record<string, boolean>;
  setRejectOpen: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setExpanded: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  onApprove: () => void;
  onConfirmReject: () => void;
  onVerifyAll: () => void;
}) {
  return (
    <>
      <tr className="border-b border-slate-200/60 dark:border-slate-800/60 hover:bg-slate-500/5 dark:hover:bg-slate-900/40 transition-colors align-top">
        {/* Tenant */}
        <td className="p-2.5">
          <div className="flex items-center gap-1.5 min-w-0">
            {reg.isPrimary && (
              <Star className="w-3 h-3 text-amber-500 fill-amber-500 flex-shrink-0" aria-label="Primary registration" />
            )}
            <div className="min-w-0">
              <p className="font-medium truncate max-w-[220px]" title={reg.tenantLegalName}>
                {reg.tenantLegalName || "Unknown tenant"}
              </p>
              <p className="text-[10px] text-muted-foreground font-mono truncate max-w-[220px]">{reg.tenantGtid}</p>
              <p className="text-[10px] text-muted-foreground">
                {reg.tenantCountry || "—"} · {reg.tenantType || "—"}
              </p>
            </div>
          </div>
        </td>
        {/* Portal */}
        <td className="p-2.5">
          {isShip ? (
            <button
              className="flex items-center gap-1.5 text-left group"
              onClick={() => setExpanded((m) => ({ ...m, [reg.id]: !m[reg.id] }))}
              aria-expanded={isExpanded}
              aria-label={`Toggle shipping line documents for ${reg.tenantLegalName || reg.tenantGtid}`}
            >
              {isExpanded ? (
                <ChevronDown className="w-3 h-3 text-muted-foreground group-hover:text-foreground" />
              ) : (
                <ChevronRight className="w-3 h-3 text-muted-foreground group-hover:text-foreground" />
              )}
              <Ship className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0" />
              <span>
                <span className="font-mono">{reg.portalCode}</span>
                <span className="text-[10px] text-muted-foreground ml-1.5">
                  {docs.length > 0 ? `${verifiedCount}/${docs.length} docs verified` : "no docs"}
                </span>
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <ClipboardList className="w-3.5 h-3.5 text-muted-foreground" />
              <span className="font-mono">{reg.portalCode}</span>
            </div>
          )}
          <p className="text-[10px] text-muted-foreground mt-0.5">{reg.portalName}</p>
        </td>
        {/* Status */}
        <td className="p-2.5">
          <StatusBadge status={reg.status} />
          {reg.rejectionReason && (
            <p className="text-[10px] text-rose-600 dark:text-rose-400 mt-1 max-w-[200px] truncate" title={reg.rejectionReason}>
              {reg.rejectionReason}
            </p>
          )}
        </td>
        {/* Registered */}
        <td className="p-2.5 whitespace-nowrap">
          <p>{fmtDate(reg.registeredAt)}</p>
          <p className="text-[10px] text-muted-foreground">{timeAgo(reg.registeredAt)}</p>
        </td>
        {/* Primary */}
        <td className="p-2.5 text-center">
          {reg.isPrimary ? (
            <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 inline" aria-label="Primary registration" />
          ) : (
            <span className="text-[10px] text-muted-foreground">—</span>
          )}
        </td>
        {/* Metadata */}
        <td className="p-2.5 max-w-[280px]">
          <MetadataSummary raw={reg.metadata} />
        </td>
        {/* Actions */}
        <td className="p-2.5">
          {reg.status === "PENDING" ? (
            <div className="flex flex-col gap-1.5 items-end">
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <Input
                  value={notes[reg.id] ?? ""}
                  onChange={(e) => setNotes((m) => ({ ...m, [reg.id]: e.target.value }))}
                  placeholder="Verification notes (optional)"
                  className="h-7 w-44 text-[10px]"
                  aria-label={`Verification notes for ${reg.tenantGtid}`}
                />
                <Button
                  size="sm"
                  className="h-7 text-[10px] bg-emerald-600 hover:bg-emerald-500 text-white"
                  onClick={onApprove}
                  disabled={rowBusy !== null}
                >
                  {rowBusy === "approve" ? (
                    <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Approving…</>
                  ) : (
                    <><CheckCircle2 className="w-3 h-3 mr-1" /> Approve</>
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[10px] border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                  onClick={() => setRejectOpen((m) => ({ ...m, [reg.id]: !m[reg.id] }))}
                  disabled={rowBusy !== null}
                  aria-expanded={!!rejectOpen[reg.id]}
                >
                  <XCircle className="w-3 h-3 mr-1" /> Reject
                </Button>
              </div>
              {rejectOpen[reg.id] && (
                <div className="flex items-center gap-1.5 flex-wrap justify-end">
                  <Input
                    value={reasons[reg.id] ?? ""}
                    onChange={(e) => {
                      const v = e.target.value;
                      setReasons((m) => ({ ...m, [reg.id]: v }));
                      if (reasonInvalid[reg.id] && v.trim()) {
                        setReasonInvalid((m) => ({ ...m, [reg.id]: false }));
                      }
                    }}
                    placeholder="Rejection reason (required)"
                    className={`h-7 w-52 text-[10px] ${
                      reasonInvalid[reg.id] && !(reasons[reg.id] ?? "").trim()
                        ? "border-rose-500 focus-visible:ring-rose-500/40"
                        : ""
                    }`}
                    aria-label={`Rejection reason for ${reg.tenantGtid}`}
                    aria-required="true"
                  />
                  <Button
                    size="sm"
                    className="h-7 text-[10px] bg-rose-600 hover:bg-rose-500 text-white"
                    onClick={onConfirmReject}
                    disabled={rowBusy !== null}
                  >
                    {rowBusy === "reject" ? (
                      <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Rejecting…</>
                    ) : (
                      <><XCircle className="w-3 h-3 mr-1" /> Confirm Reject</>
                    )}
                  </Button>
                </div>
              )}
              {isShip && docs.length > 0 && !allDocsVerified && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[10px] border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                  onClick={onVerifyAll}
                  disabled={rowBusy !== null}
                >
                  {rowBusy === "verify" ? (
                    <><Loader2 className="w-3 h-3 mr-1 animate-spin" /> Verifying…</>
                  ) : (
                    <><FileCheck className="w-3 h-3 mr-1" /> Verify all {docs.length} docs</>
                  )}
                </Button>
              )}
            </div>
          ) : (
            <div className="text-right">
              {reg.status === "APPROVED" && (
                <p className="text-[10px] text-emerald-600 dark:text-emerald-400">
                  by {reg.approvedBy || "—"} · {reg.approvedAt ? fmtDate(reg.approvedAt) : "—"}
                </p>
              )}
              {reg.status === "REJECTED" && (
                <p className="text-[10px] text-rose-600 dark:text-rose-400">
                  by {reg.rejectedBy || "—"} · {reg.rejectedAt ? fmtDate(reg.rejectedAt) : "—"}
                </p>
              )}
              {reg.status !== "APPROVED" && reg.status !== "REJECTED" && (
                <span className="text-[10px] text-muted-foreground">No actions available</span>
              )}
            </div>
          )}
        </td>
      </tr>
      {isShip && isExpanded && (
        <tr className="border-b border-slate-200/60 dark:border-slate-800/60 bg-slate-500/5 dark:bg-slate-950/40">
          <td colSpan={7} className="p-3">
            <div className="flex items-center gap-2 mb-2">
              <Ship className="w-3.5 h-3.5 text-emerald-500" />
              <p className="text-[11px] font-semibold">
                Shipping Line Documents — {reg.tenantLegalName || reg.tenantGtid}
              </p>
              <Badge variant="outline" className="text-[0.55rem] font-mono border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
                {verifiedCount}/{docs.length} verified
              </Badge>
            </div>
            {docs.length === 0 ? (
              <p className="text-[10px] text-muted-foreground">
                No shipping line documents submitted — the registration cannot be approved without them.
              </p>
            ) : (
              <ul className="space-y-1.5">
                {docs.map((d) => (
                  <li
                    key={d.id}
                    className="flex items-center justify-between gap-3 flex-wrap rounded border border-slate-500/20 dark:border-slate-800 bg-slate-500/5 dark:bg-slate-900/60 px-2.5 py-1.5"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <FileCheck className="w-3 h-3 text-muted-foreground flex-shrink-0" />
                      <span className="text-[10px] font-mono truncate max-w-[260px]" title={d.documentName}>
                        {d.documentName}
                      </span>
                      <Badge variant="outline" className="text-[0.55rem] font-mono border-slate-500/30 text-slate-600 dark:text-slate-400">
                        {d.jurisdictionCode}
                      </Badge>
                      <Badge variant="outline" className="text-[0.55rem] font-mono border-slate-500/30 text-slate-600 dark:text-slate-400">
                        {d.documentType}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      {d.validUntil && (
                        <span className="text-[10px] text-muted-foreground">valid until {fmtDate(d.validUntil)}</span>
                      )}
                      <DocStatusBadge status={d.status} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

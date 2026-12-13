"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { PortalType } from "@/store/app-store";

/* ═══════════════════════════════════════════════════════════════════════════
   use-sgtx — typed data layer for the SGTX synthetic demo SPA.
   Every endpoint speaks the { ok, data } | { ok:false, error } envelope.
   ═══════════════════════════════════════════════════════════════════════════ */

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  const json = (await res.json().catch(() => null)) as
    | { ok: true; data: T }
    | { ok: false; error?: string }
    | null;
  if (!res.ok || !json || json.ok === false) {
    const message =
      json && json.ok === false ? json.error : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return json.data;
}

/* ── Shared domain types (JSON-serialized server shapes) ─────────────────── */

export interface TenantUser {
  id: string;
  name: string;
  email: string;
  jobTitle: string;
}

export interface TenantLite {
  id: string;
  gtid: string;
  name: string;
  legalName: string;
  country: string;
  city: string | null;
  portalType: PortalType;
  roleLabel: string;
  description: string | null;
  trustScore: number;
  users: TenantUser[];
}

export interface ProviderCapability {
  id: string;
  tenantId: string;
  legalEntity: string;
  regulator: string;
  licenceRef: string;
  jurisdiction: string;
  serviceScope: string;
  corridor: string;
  currencies: string;
  limits: string | null;
  status: string;
}

export interface BootstrapData {
  synthetic: boolean;
  disclaimer: string;
  tenants: TenantLite[];
  capabilities: ProviderCapability[];
}

export interface OverviewCase {
  id: string;
  caseRef: string;
  ustn: string | null;
  commodity: string;
  status: string;
  phase: number;
  totalValue: number;
  currency: string;
  updatedAt: string;
  incoterm: string;
  originCountry: string;
  destinationCountry: string;
  shipmentStatus: string | null;
  openExceptions: number;
  documentCount: number;
}

export interface OverviewStats {
  totalCases: number;
  activeCases: number;
  openExceptions: number;
  pendingFindings: number;
  obligationsDue: number;
  obligationValue: number;
}

export interface EngagementRow {
  id: string;
  serviceType: string;
  scope: string;
  status: string;
  quoteAmount: number | null;
  quoteCurrency: string;
  dueDate: string | null;
  case: { id: string; caseRef: string; commodity: string };
  customer: { id: string; name: string; gtid: string };
}

export interface AuditRow {
  id: string;
  action: string;
  actorTenantId: string | null;
  targetType: string;
  detail: string | null;
  createdAt: string;
}

export interface OverviewData {
  tenant: TenantLite;
  cases: OverviewCase[];
  stats: OverviewStats;
  engagementInbox: EngagementRow[];
  recentAudit: AuditRow[];
}

export interface CaseDoc {
  id: string;
  type: string;
  version: number;
  status: string;
  nativeRef: string | null;
  title: string;
  issueDate: string | null;
  payload: string;
  issuer: { id: string; name: string; gtid: string };
}

export interface CaseGraphData {
  case: {
    id: string;
    caseRef: string;
    ustn: string | null;
    status: string;
    phase: number;
    commodity: string;
    hsCode: string;
    incoterm: string;
    originCountry: string;
    destinationCountry: string;
    portLoad: string | null;
    portDischarge: string | null;
    quantityValue: number;
    quantityUnit: string;
    tolerancePct: number;
    unitPrice: number;
    currency: string;
    totalValue: number;
    paymentTerms: string;
    deliveryWindow: string | null;
    criticality: string;
    temperatureC: number | null;
    jurisdictionPack: string;
    policyVersion: string;
    updatedAt: string;
    parties: {
      id: string;
      participantRole: string;
      status: string;
      tenant: { id: string; name: string; gtid: string; portalType: string };
    }[];
    goodsLines: {
      sku: string;
      description: string;
      grade: string | null;
      lotBatch: string | null;
      quantity: number;
      unit: string;
      netKg: number;
      grossKg: number;
      cartons: number;
      pallets: number;
    }[];
    shipments: {
      id: string;
      mode: string;
      vesselName: string | null;
      imo: string | null;
      mmsi: string | null;
      voyage: string | null;
      bookingRef: string | null;
      blRef: string | null;
      containerCount: number;
      containerType: string | null;
      portLoad: string | null;
      portDischarge: string | null;
      etd: string | null;
      eta: string | null;
      status: string;
      statusDetail: string | null;
      events: string | null;
    }[];
    requirements: {
      id: string;
      type: string;
      parameter: string;
      threshold: string | null;
      unit: string | null;
      sourceClause: string | null;
    }[];
    engagements: {
      id: string;
      serviceType: string;
      scope: string;
      status: string;
      dueDate: string | null;
      quoteAmount: number | null;
      quoteCurrency: string;
      resultRef: string | null;
      resultPayload: string | null;
      provider: { id: string; name: string };
      customer: { id: string; name: string };
    }[];
    documents: CaseDoc[];
    obligations: {
      id: string;
      type: string;
      description: string;
      status: string;
      dueDate: string | null;
      owner: { id: string; name: string };
      beneficiary: { id: string; name: string };
      financial: {
        amount: number;
        currency: string;
        status: string;
        payeeAccountMask: string | null;
        permittedRoutes: string;
      } | null;
    }[];
    payableGroups: {
      id: string;
      status: string;
      totalsByCurrency: string;
      routeSnapshot: string | null;
      items: {
        id: string;
        routeType: string;
        routeBasis: string | null;
        financialObligation: {
          amount: number;
          currency: string;
          status: string;
          obligation: { type: string; description: string };
        };
      }[];
      handoffRefs: {
        id: string;
        providerTenantId: string;
        routeType: string;
        providerRef: string | null;
        status: string;
        openedAt: string;
        externalOrders: {
          id: string;
          providerInstructionRef: string | null;
          providerBatchRef: string | null;
          endToEndId: string | null;
          nativeStatus: string;
          nativeStatusLabel: string | null;
          statusEvents: { id: string; nativeStatus: string }[];
        }[];
      }[];
    }[];
    reconRuns: {
      id: string;
      startedAt: string;
      finishedAt: string | null;
      findingsSummary: string | null;
      findings: {
        id: string;
        findingCode: string;
        severity: string;
        message: string;
        status: string;
        expectedValue: string | null;
        actualValue: string | null;
      }[];
    }[];
    exceptions: {
      id: string;
      category: string;
      severity: string;
      title: string;
      detail: string | null;
      ownerTenantId: string | null;
      status: string;
      slaDueAt: string | null;
      resolution: string | null;
      createdAt: string;
    }[];
    governorDecisions: {
      id: string;
      gateId: string;
      decision: string;
      reason: string;
      createdAt: string;
    }[];
    auditEvents: AuditRow[];
  };
  evidence: {
    id: string;
    evidenceType: string;
    payload: string;
    eventTime: string;
    sourceSystem: string;
    provenanceClass: string;
  }[];
  viewerRole: string;
}

export interface VesselPosition {
  mmsi: string;
  vesselName: string | null;
  imo: string | null;
  lat: number;
  lng: number;
  speedKn: number | null;
  destination: string | null;
  source: string;
  sourceTime: string;
}

export interface VesselsData {
  synthetic: VesselPosition[];
  live: VesselPosition[];
  liveAvailable: boolean;
}

/* ── Queries ─────────────────────────────────────────────────────────────── */

export function useBootstrap() {
  return useQuery<BootstrapData>({
    queryKey: ["bootstrap"],
    queryFn: () => api<BootstrapData>("/api/sgtx/bootstrap"),
    staleTime: 5 * 60_000,
  });
}

export function useOverview(tenantId: string | undefined) {
  return useQuery<OverviewData>({
    queryKey: ["overview", tenantId],
    queryFn: () => api<OverviewData>(`/api/sgtx/overview?tenantId=${tenantId}`),
    enabled: !!tenantId,
    staleTime: 30_000,
  });
}

export function useCases(tenantId: string | undefined) {
  return useQuery<unknown[]>({
    queryKey: ["cases", tenantId],
    queryFn: () => api<unknown[]>(`/api/sgtx/cases?tenantId=${tenantId}`),
    enabled: !!tenantId,
  });
}

export function useCaseGraph(caseId: string | null | undefined, tenantId: string | undefined) {
  return useQuery<CaseGraphData>({
    queryKey: ["case", caseId, tenantId],
    queryFn: () => api<CaseGraphData>(`/api/sgtx/cases/${caseId}?tenantId=${tenantId}`),
    enabled: !!caseId && !!tenantId,
  });
}

export function useVessels() {
  return useQuery<VesselsData>({
    queryKey: ["vessels"],
    queryFn: () => api<VesselsData>("/api/sgtx/vessels"),
    refetchInterval: 15_000,
  });
}

export function useAuditExport(caseId: string | null | undefined, tenantId: string | undefined) {
  return useQuery<AuditRow[]>({
    queryKey: ["audit", caseId, tenantId],
    queryFn: () => api<AuditRow[]>(`/api/sgtx/audit?caseId=${caseId}&tenantId=${tenantId}`),
    enabled: !!caseId && !!tenantId,
    staleTime: 0,
  });
}

/* ── Mutations ────────────────────────────────────────────────────────────── */

type MutationVars = Record<string, unknown>;
type AnyMutation = UseMutationResult<unknown, Error, MutationVars>;

/** Shared wiring: invalidate overview + case graphs, surface errors as toasts. */
function useSgtxMutation(
  fn: (vars: MutationVars) => Promise<unknown>,
  success?: (data: unknown, vars: MutationVars) => void,
): AnyMutation {
  const qc = useQueryClient();
  return useMutation<unknown, Error, MutationVars>({
    mutationFn: fn,
    onSuccess: (data, vars) => {
      qc.invalidateQueries({ queryKey: ["overview"] });
      qc.invalidateQueries({ queryKey: ["cases"] });
      if (typeof vars.caseId === "string") {
        qc.invalidateQueries({ queryKey: ["case", vars.caseId] });
        qc.invalidateQueries({ queryKey: ["audit", vars.caseId] });
      }
      success?.(data, vars);
    },
    onError: (err) => toast.error(err.message || "Action failed"),
  });
}

const post = (path: string, body: unknown) =>
  api<unknown>(path, { method: "POST", body: JSON.stringify(body) });

export function useCreateCase() {
  return useSgtxMutation((v) => post("/api/sgtx/cases", v));
}

export function useRunReconciliation() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/reconciliation`, { actorTenantId: v.actorTenantId }),
  );
}

export function useIssueDocument() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/documents`, {
      actorTenantId: v.actorTenantId,
      type: v.type,
      title: v.title,
      nativeRef: v.nativeRef,
      payload: v.payload,
      supersedesId: v.supersedesId,
    }),
  );
}

export function useExceptionAction() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/exceptions`, {
      actorTenantId: v.actorTenantId,
      exceptionId: v.exceptionId,
      action: v.action,
      note: v.note,
    }),
  );
}

export function useAssemblePayableGroup() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/payable-group`, {
      actorTenantId: v.actorTenantId,
      routes: v.routes,
    }),
  );
}

export function useOpenHandoff() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/handoff`, {
      actorTenantId: v.actorTenantId,
      providerTenantId: v.providerTenantId,
      routeType: v.routeType,
    }),
  );
}

export function useSimulateHandoff() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/handoff/simulate`, {
      actorTenantId: v.actorTenantId,
      handoffId: v.handoffId,
    }),
  );
}

export function useEmitProviderStatus() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/orders/${v.orderId}/status`, {
      actorTenantId: v.actorTenantId,
      nativeStatus: v.nativeStatus,
    }),
  );
}

export function useIngestAccountReport() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/account-report`, {
      actorTenantId: v.actorTenantId,
      lines: v.lines,
    }),
  );
}

export function useAdvanceMilestone() {
  return useSgtxMutation((v) =>
    post(`/api/sgtx/cases/${v.caseId}/milestone`, {
      actorTenantId: v.actorTenantId,
      shipmentId: v.shipmentId,
      milestone: v.milestone,
      note: v.note,
    }),
  );
}

/* ── Small formatting helpers shared across screens ──────────────────────── */

export function humanize(s: string | null | undefined): string {
  if (!s) return "—";
  return s
    .toLowerCase()
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return "—";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "—";
  const diff = Date.now() - t;
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

/* ── Wedjat AI copilot (advisory chat, §18) ──────────────────────────────── */

export interface WedjatChatVars {
  message: string;
  context?: { caseId?: string; tenantId?: string; portalType?: string };
}

export interface WedjatChatData {
  reply: string;
  synthetic: boolean;
}

export function useWedjatChat() {
  return useMutation<WedjatChatData, Error, WedjatChatVars>({
    mutationFn: (vars) =>
      api<WedjatChatData>("/api/sgtx/wedjat", {
        method: "POST",
        body: JSON.stringify(vars),
      }),
  });
}

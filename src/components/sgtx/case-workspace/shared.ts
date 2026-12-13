import type { SessionUser } from "@/store/app-store";
import type { CaseGraphData } from "@/hooks/use-sgtx";

/* ═══════════════════════════════════════════════════════════════════════════
   case-workspace/shared — types, helpers and authority matrices shared by
   the workspace shell and every tab. Server contracts are mirrored from
   src/app/api/sgtx/** (the runtime payloads carry more fields than the
   hook types — the local *Ext types below widen them for view rendering).
   ═══════════════════════════════════════════════════════════════════════════ */

/* ── JSON helpers ────────────────────────────────────────────────────────── */

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

export function shortDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? "—"
    : d.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/* ── Runtime-widened shapes of the case graph ─────────────────────────────── */

export interface FinancialExt {
  id?: string;
  amount: number;
  currency: string;
  status: string;
  payeeAccountMask: string | null;
  permittedRoutes: string;
  payerTenantId?: string;
  payeeTenantId?: string;
  basisRef?: string;
}

export interface ObligationExt {
  id: string;
  type: string;
  description: string;
  status: string;
  dueDate: string | null;
  owner: { id: string; name: string };
  beneficiary: { id: string; name: string };
  financial: FinancialExt | null;
}

export interface StatusEventExt {
  id: string;
  nativeStatus: string;
  sourceEventTime?: string | null;
  receivedAt?: string | null;
  payload?: string | null;
  sourceEventId?: string | null;
}

export interface ExternalOrderExt {
  id: string;
  providerInstructionRef: string | null;
  providerBatchRef: string | null;
  endToEndId: string | null;
  uetr?: string | null;
  nativeStatus: string;
  nativeStatusLabel: string | null;
  linkedObligationId?: string | null;
  statusEvents: StatusEventExt[];
}

export interface HandoffExt {
  id: string;
  providerTenantId: string;
  routeType: string;
  providerRef: string | null;
  status: string;
  openedAt: string;
  externalOrders: ExternalOrderExt[];
}

export interface PayableGroupExt {
  id: string;
  status: string;
  totalsByCurrency: string;
  routeSnapshot?: string | null;
  createdAt?: string;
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
  handoffRefs: HandoffExt[];
}

/** Obligations with the runtime financial fields (id, payer/payee, basis). */
export function obligationsOf(c: CaseGraphData["case"]): ObligationExt[] {
  return c.obligations as unknown as ObligationExt[];
}

/** Payable groups, newest first (the API default order is unspecified). */
export function payableGroupsOf(c: CaseGraphData["case"]): PayableGroupExt[] {
  const groups = c.payableGroups as unknown as PayableGroupExt[];
  return groups.slice().sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
}

/** All provider orders across handoffs, tagged with their handoff. */
export function allOrdersOf(c: CaseGraphData["case"]): { order: ExternalOrderExt; handoff: HandoffExt }[] {
  const out: { order: ExternalOrderExt; handoff: HandoffExt }[] = [];
  for (const pg of payableGroupsOf(c)) {
    for (const h of pg.handoffRefs as unknown as HandoffExt[]) {
      for (const o of h.externalOrders as unknown as ExternalOrderExt[]) {
        out.push({ order: o, handoff: h });
      }
    }
  }
  return out;
}

/** true once a final source status (settled/rejected/returned/reversed) is on record. */
export function orderIsFinal(order: ExternalOrderExt): boolean {
  const FINAL = ["settled", "rejected", "returned", "reversed"];
  if (FINAL.includes(order.nativeStatus)) return true;
  return order.statusEvents.some((ev) => FINAL.includes(ev.nativeStatus));
}

/* ── §14.5 native status catalogue (SOURCE_STATUS_MAP mirror) ─────────────── */

export const NATIVE_STATUSES: { value: string; label: string; final: boolean }[] = [
  { value: "received", label: "Received by provider", final: false },
  { value: "accepted", label: "Accepted", final: false },
  { value: "pending", label: "Pending", final: false },
  { value: "processing", label: "Processing", final: false },
  { value: "settled", label: "Settled (source-reported)", final: true },
  { value: "rejected", label: "Rejected by provider", final: true },
  { value: "returned", label: "Returned", final: true },
  { value: "reversed", label: "Reversed", final: true },
  { value: "unknown", label: "Unknown — quarantined for review", final: false },
];

/* ── §9.1 issuer-authority matrix (mirrors the documents route) ───────────── */

export const ISSUE_MATRIX: Record<string, string[]> = {
  INVOICE: ["SELLER"],
  PACKING_LIST: ["SELLER"],
  CONTRACT: ["SELLER"],
  PO: ["BUYER"],
  LAB_REPORT: ["LAB"],
  QC_REPORT: ["QC"],
  SERVICE_INVOICE: ["LAB", "QC", "LSP", "SHIP", "CBR"],
  PHYTO: ["GOV"],
  COO: ["GOV"],
  EBL: ["SHIP"],
  EXPORT_DECL: ["CBR"],
  CUSTOMS_REF: ["CBR"],
  BANK_REPORT: ["BANK"],
};

export function issueableTypes(portalType: string): string[] {
  return Object.entries(ISSUE_MATRIX)
    .filter(([, portals]) => portals.includes(portalType))
    .map(([type]) => type)
    .sort();
}

/* ── §5.2.3 milestone authority matrix (mirrors the milestone route) ──────── */

export interface MilestoneAuthority {
  portals: string[];
  roles: string[];
  label: string;
}

const MILESTONE_AUTHORITY: Record<string, MilestoneAuthority> = {
  LOADED: { portals: ["SHIP"], roles: ["CARRIER"], label: "the carrier (SHIP portal)" },
  DEPARTED: { portals: ["SHIP"], roles: ["CARRIER"], label: "the carrier (SHIP portal)" },
  ARRIVED: { portals: ["SHIP"], roles: ["CARRIER"], label: "the carrier (SHIP portal)" },
  BOOKED: { portals: ["LSP", "SHIP"], roles: ["LSP", "CARRIER"], label: "the LSP or SHIP portal" },
  CUSTOMS_SUBMITTED: { portals: ["CBR", "ADM"], roles: ["BROKER"], label: "the CBR or ADM portal" },
  CUSTOMS_IMPORT: { portals: ["CBR", "ADM"], roles: ["BROKER"], label: "the CBR or ADM portal" },
  DELIVERED: { portals: ["BUYER", "LSP", "ADM"], roles: ["BUYER", "LSP"], label: "the BUYER, LSP or ADM portal" },
  IN_TRANSIT: {
    portals: ["SHIP", "LSP", "ADM"],
    roles: ["CARRIER", "LSP"],
    label: "the SHIP, LSP or ADM portal",
  },
};

const DEFAULT_MILESTONE_AUTHORITY: MilestoneAuthority = {
  portals: ["ADM"],
  roles: [],
  label: "the platform authority (ADM portal)",
};

export function milestoneAuthority(milestone: string): MilestoneAuthority {
  return MILESTONE_AUTHORITY[milestone] ?? DEFAULT_MILESTONE_AUTHORITY;
}

/** May this viewer confirm the milestone? (portal type or case-party role) */
export function canConfirmMilestone(
  milestone: string,
  portalType: string,
  participantRole: string | null | undefined,
): boolean {
  if (portalType === "ADM") return true;
  const a = milestoneAuthority(milestone);
  return a.portals.includes(portalType) || (participantRole != null && a.roles.includes(participantRole));
}

/** Milestones that may legally follow `current` per SHIPMENT_MILESTONES order. */
export function nextMilestones(current: string): string[] {
  const ORDER = [
    "INITIATED", "FEE_QUOTED_AND_DISCLOSED", "FEE_SOURCE_REPORTED_PAID", "CUSTOMS_SUBMITTED",
    "BOOKED", "LOADED", "DEPARTED", "IN_TRANSIT", "ARRIVED", "CUSTOMS_IMPORT", "DELIVERED",
    "CLOSURE_EVIDENCE_COMPLETE", "COMPLETED", "CANCELLED",
  ];
  const idx = ORDER.indexOf(current);
  const out: string[] = [];
  if (idx >= 0 && idx < ORDER.length - 1 && ORDER[idx + 1] !== "CANCELLED") out.push(ORDER[idx + 1]);
  if (current !== "CANCELLED") out.push("CANCELLED");
  return out;
}

/* ── Exception workflow (§4.2) — forward-only transitions ─────────────────── */

export const EXCEPTION_ORDER = [
  "OPEN", "ACKNOWLEDGED", "INVESTIGATING", "RESPONSE_RECEIVED",
  "RESOLUTION_PROPOSED", "ACCEPTED_BY_AUTHORITY", "CLOSED",
] as const;

export type ExceptionAction =
  (typeof EXCEPTION_ORDER)[number];

export function exceptionActionsFor(
  status: string,
  isOwner: boolean,
  isAuthority: boolean,
): ExceptionAction[] {
  const idx = EXCEPTION_ORDER.indexOf(status as ExceptionAction);
  if (idx < 0 || status === "CLOSED") return [];
  const later = EXCEPTION_ORDER.slice(idx + 1);
  return later.filter((a) =>
    a === "ACCEPTED_BY_AUTHORITY" || a === "CLOSED" ? isAuthority : isOwner,
  );
}

export interface ExceptionTransition {
  action: string;
  note: string | null;
  by: string;
  at: string;
}

export interface ResolutionTrail {
  transitions?: ExceptionTransition[];
  outcome?: string;
  authority?: string;
  closedAt?: string;
  note?: string;
}

/* ── Party-name resolution ────────────────────────────────────────────────── */

export function tenantNameResolver(c: CaseGraphData["case"]): (id: string | null | undefined) => string {
  const names = new Map<string, string>();
  for (const p of c.parties) names.set(p.tenant.id, p.tenant.name);
  for (const o of c.obligations) {
    names.set(o.owner.id, o.owner.name);
    names.set(o.beneficiary.id, o.beneficiary.name);
  }
  for (const e of c.engagements) {
    names.set(e.provider.id, e.provider.name);
    names.set(e.customer.id, e.customer.name);
  }
  for (const d of c.documents) names.set(d.issuer.id, d.issuer.name);
  return (id) => (id ? names.get(id) ?? id.slice(0, 8) : "—");
}

export function partyByRole(c: CaseGraphData["case"], role: string) {
  return c.parties.find((p) => p.participantRole === role);
}

/* ── Golden-path demo guide (§23.2) ───────────────────────────────────────── */

export interface DemoGuideStep {
  n: number;
  title: string;
  role: string;
  detail: string;
}

export const DEMO_GUIDE_STEPS: DemoGuideStep[] = [
  {
    n: 1,
    title: "Buyer reviews the payable group",
    role: "BUYER",
    detail: "Open the Finance tab: obligations, routes and totals are visible before anything is assembled.",
  },
  {
    n: 2,
    title: "Buyer assembles the group with routes",
    role: "BUYER",
    detail: "Pick a route per obligation (bank-led / PSP-led / manual) and assemble the non-submittable package.",
  },
  {
    n: 3,
    title: "Buyer opens provider handoffs",
    role: "BUYER",
    detail: "The payer records handoffs to the bank and/or licensed PSP — SGTX never creates a session or redirect.",
  },
  {
    n: 4,
    title: "Bank / PSP process their batches",
    role: "BANK / PFI",
    detail: "Each provider simulator creates its own batch, instruction refs and EndToEndIds (idempotent replay).",
  },
  {
    n: 5,
    title: "Provider emits statuses",
    role: "BANK / PFI",
    detail: "Source-originated statuses are recorded verbatim and mapped per obligation — mixed outcomes are preserved.",
  },
  {
    n: 6,
    title: "Bank ingests account report",
    role: "BANK",
    detail: "Statement lines match by exact instruction reference; unmatched lines become REVIEW_REQUIRED (no fuzzy matching).",
  },
  {
    n: 7,
    title: "Seller issues corrected Packing List v2",
    role: "SELLER",
    detail: "Corrections arrive as a NEW source version that supersedes v1 — versions never overwrite (Documents tab).",
  },
  {
    n: 8,
    title: "Lab retest issues LAB_REPORT v2",
    role: "LAB",
    detail: "The source owner re-tests and issues v2 with an all-pass panel.",
  },
  {
    n: 9,
    title: "QC closes corrective action with QC_REPORT v2",
    role: "QC",
    detail: "The QC provider records the completed corrective action as a v2 verdict.",
  },
  {
    n: 10,
    title: "Run reconciliation — exceptions auto-close",
    role: "ANY",
    detail: "A fresh rule-pack run drops the corrected findings; driving exceptions auto-close as ACCEPTED_BY_AUTHORITY.",
  },
];

/* ── Tab component contract ──────────────────────────────────────────────── */

export interface CaseTabProps {
  caseId: string;
  tenantId: string;
  session: SessionUser;
  graph: CaseGraphData;
}

/* ── Document payload prefills (keys match prisma/seed.ts exactly) ───────── */

export interface PrefillCtx {
  sellerId: string;
  buyerId: string;
  labId: string;
  qcId: string;
  ownTenantId: string;
  incoterm: string;
  commodity: string;
  originCountry: string;
  portLoad: string;
  portDischarge: string;
  vesselName: string;
  voyage: string;
}

export function prefillPayload(type: string, ctx: PrefillCtx): Record<string, unknown> {
  switch (type) {
    case "PACKING_LIST":
      return {
        seller: ctx.sellerId,
        buyer: ctx.buyerId,
        plNo: "PL-2026-00388",
        cartons: 800,
        netKg: 20000,
        grossKg: 21450,
        pallets: 44,
        containerNo: "MSCU-471128-0 / MSCU-471129-0",
        note: "v2 corrected after reconciliation finding",
      };
    case "LAB_REPORT":
      return {
        lab: ctx.labId,
        sampleRef: "SMP-2026-1187-R1",
        sampledAt: new Date().toISOString(),
        verdict: "PASS",
        panel: [
          { analyte: "Cypermethrin", result: 0.017, unit: "mg/kg", limit: 0.05, pass: true },
          { analyte: "Chlorpyrifos", result: 0.005, unit: "mg/kg", limit: 0.01, pass: true },
          { analyte: "Thiabendazole", result: 0.008, unit: "mg/kg", limit: 0.01, pass: true },
        ],
      };
    case "QC_REPORT":
      return {
        qcProvider: ctx.qcId,
        scope: "AQL General Level II, 5 random pallets",
        result: "PASS",
        defects: [],
        correctiveAction: {
          plan: "Re-ice and re-pack 3 affected cartons",
          owner: ctx.qcId,
          dueDate: "2026-06-19T21:00:00.000Z",
          status: "COMPLETED",
        },
      };
    case "INVOICE":
      return {
        seller: ctx.sellerId,
        buyer: ctx.buyerId,
        invoiceNo: "INV-2026-00417",
        quantityKg: 20000,
        cartons: 800,
        netKg: 20000,
        grossKg: 21450,
        unitPrice: 2.25,
        currency: "USD",
        totalValue: 45000,
        incoterm: ctx.incoterm,
        poRef: "PO-RF-2026-0733",
      };
    case "PO":
      return {
        seller: ctx.sellerId,
        buyer: ctx.buyerId,
        quantityKg: 20000,
        cartons: 800,
        unitPrice: 2.25,
        currency: "USD",
        totalValue: 45000,
        incoterm: ctx.incoterm,
        lotBatch: "LOT-2026-0611-A",
      };
    case "CONTRACT":
      return {
        seller: ctx.sellerId,
        buyer: ctx.buyerId,
        commodity: ctx.commodity,
        hsCode: "0811.10",
        quantityKg: 20000,
        unitPrice: 2.25,
        currency: "USD",
        totalValue: 45000,
        incoterm: ctx.incoterm,
        paymentTerms: "Documents against payment, 30-day credit",
        tolerancePct: 5,
      };
    case "SERVICE_INVOICE":
      return {
        provider: ctx.ownTenantId,
        serviceType: "LAB",
        amount: 350,
        currency: "USD",
        invoiceNo: "SVC-INV-2026-0001",
      };
    case "PHYTO":
      return {
        authority: ctx.ownTenantId,
        certNo: "EG-PHYTO-2026-33128",
        commodity: ctx.commodity,
        lotBatch: "LOT-2026-0611-A",
        inspectionDate: new Date().toISOString().slice(0, 10),
      };
    case "COO":
      return {
        authority: ctx.ownTenantId,
        certNo: "EG-COO-2026-22145",
        originCountry: ctx.originCountry,
        commodity: ctx.commodity,
      };
    case "EBL":
      return {
        blNo: "MSCU-DAM-6620417",
        vessel: ctx.vesselName || "MSC FIONA",
        voyage: ctx.voyage || "MSF123E",
        portLoad: ctx.portLoad,
        portDischarge: ctx.portDischarge,
        shipper: ctx.sellerId,
        consignee: ctx.buyerId,
      };
    case "EXPORT_DECL":
      return {
        sadRef: "SAD20260619-000147",
        acid: "ACI20260615-0001",
        declarant: ctx.ownTenantId,
        customsOffice: "Damietta Customs",
        status: "cleared",
      };
    case "CUSTOMS_REF":
      return {
        declarant: ctx.ownTenantId,
        customsRef: "CR-2026-0001",
        note: "Customs reference recorded verbatim from source",
      };
    case "BANK_REPORT":
      return {
        bank: ctx.ownTenantId,
        reportRef: "ACC-RPT-2026-0001",
        lines: [
          { instructionRef: "INS-9KM4XTZ6PD", amount: 2400, currency: "USD", status: "settled" },
        ],
      };
    default:
      return { note: "Synthetic document payload" };
  }
}

export function prefillCtxFromCase(c: CaseGraphData["case"], tenantId: string): PrefillCtx {
  const shipment = c.shipments[0];
  return {
    sellerId: partyByRole(c, "SELLER")?.tenant.id ?? "",
    buyerId: partyByRole(c, "BUYER")?.tenant.id ?? "",
    labId: partyByRole(c, "LAB")?.tenant.id ?? "",
    qcId: partyByRole(c, "QC")?.tenant.id ?? "",
    ownTenantId: tenantId,
    incoterm: c.incoterm,
    commodity: c.commodity,
    originCountry: c.originCountry,
    portLoad: shipment?.portLoad ?? c.portLoad ?? "",
    portDischarge: shipment?.portDischarge ?? c.portDischarge ?? "",
    vesselName: shipment?.vesselName ?? "",
    voyage: shipment?.voyage ?? "",
  };
}
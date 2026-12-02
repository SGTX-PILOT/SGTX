"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — REVERSE-TRADE LINEAGE SURFACE
// ═══════════════════════════════════════════════════════════════════════════════
// Cinematic modal exposing the §G-06 Reverse Trade, Returns and Recovery
// engine on the SGTX landing page. Mirrors air-freight-surface.tsx,
// roro-surface.tsx and multimodal-surface.tsx: fixed inset, backdrop blur,
// scale-in, body scroll lock, Esc to close, 4-tab system, dark cinematic
// aesthetic.
//
// Accent: ROSE / RED (#e11d48 rose-600 primary, #fb7185 rose-400 bright
// highlight) — symbolises reversal, returns, recovery. Emerald for
// COMPLETED / SETTLED, amber for PENDING / warning, red for BLOCKED /
// REJECTED / OPEN_DISPUTE. NO blue / indigo as primary.
//
// Backend reference:
//   • lib:          src/lib/sgtx/reverse-trade/index.ts (G-06)
//   • GET route:    GET  /api/sgtx/reverse-trade/lineage/[ustn]
//   • authorize:    POST /api/sgtx/reverse-trade/authorize
//   • adjustment:    POST /api/sgtx/reverse-trade/adjustment
//
// Presentational showcase — all data below is mock; no live API calls on
// render. Cumulative values (lineage aggregates, unsettled count, total
// financial exposure, settled count) are pre-computed with
// Array.prototype.reduce BEFORE the JSX return — no mutation during render.
// ═══════════════════════════════════════════════════════════════════════════════

import { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  GitBranch,
  Repeat,
  RotateCcw,
  AlertTriangle,
  Shield,
  FileText,
  DollarSign,
  CheckCircle2,
  X,
  Clock,
  ArrowRight,
  Package,
  Scale,
  Users,
  Truck,
  Lock,
  Camera,
  Landmark,
  ShieldCheck,
  Banknote,
  ArrowDown,
  CircleDashed,
} from "lucide-react";

// ─── Props ──────────────────────────────────────────────────────────────────
export interface ReverseTradeSurfaceProps {
  open: boolean;
  onClose: () => void;
}

// ─── Accent system (NO blue/indigo as primary) ───────────────────────────────
// Rose/red family — distinctive reverse-trade accent.
const ACCENT_ROSE = "#B85433"; // primary — brand violet (reversal / return)
const ACCENT_ROSE_BRIGHT = "#fb7185"; // bright highlight
const ACCENT_AMBER = "#fbbf24"; // PENDING / warning
const ACCENT_EMERALD = "#34d399"; // COMPLETED / SETTLED
const ACCENT_RED = "#f87171"; // BLOCKED / REJECTED / OPEN_DISPUTE

// ─── Lineage kinds & statuses (mirrors lib/sgtx/reverse-trade/index.ts) ──────
type LineageKind =
  | "ORIGINAL"
  | "RETURN"
  | "RECOVERY"
  | "DISTRESSED"
  | "REPLACEMENT";

type LineageStatus =
  | "OPEN"
  | "PENDING_AUTHORIZATION"
  | "AUTHORIZED"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "REJECTED"
  | "RECONCILED"
  | "CLOSED";

interface LineageFinancialAdjustment {
  type: "REFUND" | "CREDIT" | "REPLACEMENT" | "PENALTY";
  amount: number;
  currency: string;
  settled: boolean;
  mandateRef?: string;
}

interface LineageNode {
  ustn: string;
  parentUstn?: string;
  tradeId?: string;
  shipmentId?: string;
  kind: LineageKind;
  status: LineageStatus;
  reason?: string;
  reasonCode?: string;
  authorizedBy?: string;
  authorizedAt?: string;
  financialAdjustment?: LineageFinancialAdjustment;
  evidenceRefs: string[];
  createdAt: string;
  childUstns: string[];
}

interface LineageTree {
  root: LineageNode;
  totalNodes: number;
  totalFinancialExposure: number;
  unsettledAdjustments: number;
  hasOpenDispute: boolean;
  closureEligible: boolean;
}

// ─── Kind metadata (icon + colour) ────────────────────────────────────────────
const KIND_META: Record<
  LineageKind,
  {
    label: string;
    color: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  ORIGINAL: { label: "ORIGINAL", color: ACCENT_EMERALD, icon: Package },
  RETURN: { label: "RETURN", color: ACCENT_ROSE, icon: Repeat },
  RECOVERY: { label: "RECOVERY", color: ACCENT_ROSE_BRIGHT, icon: RotateCcw },
  DISTRESSED: { label: "DISTRESSED", color: ACCENT_AMBER, icon: AlertTriangle },
  REPLACEMENT: { label: "REPLACEMENT", color: "#22d3ee", icon: Shield },
};

// ─── Status metadata (label + colour) ─────────────────────────────────────────
const STATUS_META: Record<LineageStatus, { label: string; color: string }> = {
  OPEN: { label: "OPEN", color: "#94a3b8" },
  PENDING_AUTHORIZATION: { label: "PENDING_AUTH", color: ACCENT_AMBER },
  AUTHORIZED: { label: "AUTHORIZED", color: "#22d3ee" },
  IN_TRANSIT: { label: "IN_TRANSIT", color: ACCENT_ROSE_BRIGHT },
  DELIVERED: { label: "DELIVERED", color: ACCENT_EMERALD },
  REJECTED: { label: "REJECTED", color: ACCENT_RED },
  RECONCILED: { label: "RECONCILED", color: ACCENT_EMERALD },
  CLOSED: { label: "CLOSED", color: ACCENT_EMERALD },
};

// ─── Reason code labels (mirrors REASON_CODES in lib module) ──────────────────
const REASON_CODE_LABELS: Record<string, string> = {
  DEFECT_AQL: "Defect — AQL Failure",
  SHORTAGE: "Quantity Shortage",
  NON_CONFORMANCE: "Specification Non-Conformance",
  DAMAGE_TRANSIT: "Damage in Transit",
  FORCE_MAJURE: "Force Majeure",
  PERISHABLE_SPOILAGE: "Perishable Spoilage",
  REGULATORY_HOLD: "Regulatory Hold",
  INSOLVENCY: "Counterparty Insolvency",
  MIS_SHIPMENT: "Mis-Shipment",
  WARRANTY_CLAIM: "Warranty Claim",
};

// ─── Mock lineage tree (5 nodes — must match lib mock topology) ───────────────
//
//   ORIGINAL ──┬── RETURN (has nested RECOVERY grandchild)
//              ├── DISTRESSED
//              └── REPLACEMENT
//
// The RECOVERY is a grandchild of ORIGINAL (child of RETURN) → 5 total nodes.

const MOCK_ROOT: LineageNode = {
  ustn: "USTN-2026-CAIRO-00891",
  kind: "ORIGINAL",
  status: "DELIVERED",
  tradeId: "SGTX-EG-TRD-002139-7F3A",
  shipmentId: "SHP-2026-EG-DE-0001",
  reason: "Original shipment — Cairo to Munich, 24,000 kg textiles, CIF Munich.",
  evidenceRefs: [
    "EV-ORIG-0001-POD",
    "EV-ORIG-0002-BL",
    "EV-ORIG-0003-INVOICE",
    "EV-ORIG-0004-QC-AQL",
  ],
  createdAt: "2026-01-12T08:14:00Z",
  childUstns: [
    "USTN-2026-CAIRO-RT-00012",
    "USTN-2026-CAIRO-DS-00007",
    "USTN-2026-CAIRO-RP-00003",
  ],
};

const MOCK_RETURN: LineageNode = {
  ustn: "USTN-2026-CAIRO-RT-00012",
  parentUstn: "USTN-2026-CAIRO-00891",
  kind: "RETURN",
  status: "AUTHORIZED",
  tradeId: "SGTX-EG-TRD-002139-7F3A",
  shipmentId: "RET-2026-0012",
  reason:
    "Buyer raised return under contract return clause §7 — AQL defect rate 4.2% exceeded tolerance of 2.5%.",
  reasonCode: "DEFECT_AQL",
  authorizedBy: "MULTISIG-3OF5:MND-2026-0001",
  authorizedAt: "2026-02-04T14:22:00Z",
  financialAdjustment: {
    type: "REFUND",
    amount: 45000,
    currency: "USD",
    settled: true,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0001",
  },
  evidenceRefs: [
    "EV-RET-0012-AQL-REPORT",
    "EV-RET-0012-PHOTO-PKG",
    "EV-RET-0012-VIDEO-UNBOX",
    "EV-RET-0012-INSPECTOR-QC",
  ],
  createdAt: "2026-02-01T09:30:00Z",
  childUstns: ["USTN-2026-CAIRO-RC-00004"],
};

const MOCK_RECOVERY: LineageNode = {
  ustn: "USTN-2026-CAIRO-RC-00004",
  parentUstn: "USTN-2026-CAIRO-RT-00012",
  kind: "RECOVERY",
  status: "IN_TRANSIT",
  tradeId: "SGTX-EG-TRD-002139-7F3A",
  shipmentId: "REC-2026-0004",
  reason:
    "Return shipment damaged in transit — carrier insurance invoked; goods re-routed to seller's recovery facility in Alexandria.",
  reasonCode: "DAMAGE_TRANSIT",
  authorizedBy: "MULTISIG-3OF5:MND-2026-0007",
  authorizedAt: "2026-02-09T11:05:00Z",
  financialAdjustment: {
    type: "CREDIT",
    amount: 3200,
    currency: "USD",
    settled: true,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0002",
  },
  evidenceRefs: [
    "EV-REC-0004-CARRIER-CLAIM",
    "EV-REC-0004-INSPECT-RECEIVE",
    "EV-REC-0004-PHOTO-DAMAGE",
  ],
  createdAt: "2026-02-08T16:45:00Z",
  childUstns: [],
};

const MOCK_DISTRESSED: LineageNode = {
  ustn: "USTN-2026-CAIRO-DS-00007",
  parentUstn: "USTN-2026-CAIRO-00891",
  kind: "DISTRESSED",
  status: "RECONCILED",
  tradeId: "SGTX-EG-TRD-002139-7F3A",
  shipmentId: "DST-2026-0007",
  reason:
    "A portion of the cargo (3,200 kg) declared distressed at port of arrival — MicroUSTN minted under §14.2 for distressed sub-sale to secondary buyer.",
  reasonCode: "INSOLVENCY",
  authorizedBy: "GOV-G6:DST-2026-0007",
  authorizedAt: "2026-01-28T07:12:00Z",
  financialAdjustment: {
    type: "PENALTY",
    amount: 1150,
    currency: "USD",
    settled: true,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0003",
  },
  evidenceRefs: [
    "EV-DST-0007-LISTING",
    "EV-DST-0007-MICRO-CONTRACT",
    "EV-DST-0007-FEE-LOCK",
  ],
  createdAt: "2026-01-27T10:00:00Z",
  childUstns: [],
};

const MOCK_REPLACEMENT: LineageNode = {
  ustn: "USTN-2026-CAIRO-RP-00003",
  parentUstn: "USTN-2026-CAIRO-00891",
  kind: "REPLACEMENT",
  status: "IN_TRANSIT",
  tradeId: "SGTX-EG-TRD-002139-7F3A",
  shipmentId: "REP-2026-0003",
  reason:
    "Seller ships replacement lot for rejected quantity — child USTN linked to parent for provenance; delivery acceptance at buyer's warehouse pending.",
  reasonCode: "MIS_SHIPMENT",
  authorizedBy: "MULTISIG-3OF5:MND-2026-0011",
  authorizedAt: "2026-02-06T18:30:00Z",
  financialAdjustment: {
    type: "REPLACEMENT",
    amount: 12400,
    currency: "USD",
    settled: false,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0004",
  },
  evidenceRefs: [
    "EV-REP-0003-PICKING-SLIP",
    "EV-REP-0003-QC-PRE-DISPATCH",
    "EV-REP-0003-CMR",
  ],
  createdAt: "2026-02-05T13:20:00Z",
  childUstns: [],
};

const MOCK_NODES: LineageNode[] = [
  MOCK_ROOT,
  MOCK_RETURN,
  MOCK_RECOVERY,
  MOCK_DISTRESSED,
  MOCK_REPLACEMENT,
];

// ─── Pure format helpers ──────────────────────────────────────────────────────
function formatUsd(usd: number): string {
  return "$" + usd.toLocaleString("en-US");
}

function formatTimestamp(iso: string): string {
  if (!iso) return "—";
  try {
    const d = new Date(iso);
    return d.toISOString().slice(0, 16).replace("T", " ") + "Z";
  } catch {
    return iso;
  }
}

function truncate(s: string, n: number): string {
  if (!s) return "";
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

// ─── Mock authorization workflow steps (canonical 7-step) ─────────────────────
type AuthStepStatus = "COMPLETED" | "PENDING" | "BLOCKED";

interface AuthStep {
  step: number;
  actor: "buyer" | "seller" | "governor" | "multisig" | "carrier";
  title: string;
  description: string;
  evidenceRequired: string[];
  status: AuthStepStatus;
  completedAt?: string;
}

const AUTH_STEPS: AuthStep[] = [
  {
    step: 1,
    actor: "buyer",
    title: "Return request initiated",
    description:
      "Buyer raises a return request against the parent USTN. Captures reason (machine code) + contractual basis (clause reference).",
    evidenceRequired: ["Return request form", "Reason code", "Contract clause ref"],
    status: "COMPLETED",
    completedAt: "2026-02-01T09:30:00Z",
  },
  {
    step: 2,
    actor: "buyer",
    title: "Evidence package attached",
    description:
      "Buyer attaches photo/video evidence and an AQL defect report from a licensed inspector. Evidence is hashed and anchored to the loom.",
    evidenceRequired: ["Photo package", "Video unboxing", "AQL defect report"],
    status: "COMPLETED",
    completedAt: "2026-02-01T15:45:00Z",
  },
  {
    step: 3,
    actor: "seller",
    title: "Seller acknowledgement",
    description:
      "Seller must acknowledge the return request within 48h SLA. Failure to acknowledge escalates to the governor G6 gate automatically.",
    evidenceRequired: ["Acknowledgement timestamp", "Seller KYB signature"],
    status: "COMPLETED",
    completedAt: "2026-02-02T11:12:00Z",
  },
  {
    step: 4,
    actor: "governor",
    title: "Governor G6 gate review",
    description:
      "Governor G6 gate evaluates return eligibility: original shipment closure state, contract return clause validity, dispute window, regulatory dependencies. Holds or proceeds.",
    evidenceRequired: [
      "Original shipment closure state",
      "Contract return clause",
      "Dispute window check",
    ],
    status: "COMPLETED",
    completedAt: "2026-02-03T08:20:00Z",
  },
  {
    step: 5,
    actor: "multisig",
    title: "Multisig authorization (3-of-5)",
    description:
      "For amounts > $50K, a 3-of-5 multisig authorization is required. Five designated signers; 3 signatures threshold the authorization. Currently 2 of 5 collected.",
    evidenceRequired: [
      "QES signature × 3",
      "Signer quorum: 3 of 5",
      "Signed authorization manifest",
    ],
    status: "PENDING",
  },
  {
    step: 6,
    actor: "governor",
    title: "Child USTN minted",
    description:
      "Only after multisig authorization can a child USTN be minted — an independent lifecycle traceably linked to the parent. One-click UI cannot bypass this.",
    evidenceRequired: ["Multisig manifest hash", "Child USTN anchor"],
    status: "BLOCKED",
  },
  {
    step: 7,
    actor: "carrier",
    title: "Logistics authorisation + carrier assignment",
    description:
      "Carrier assigned to the child shipment. Customs and phytosanitary gates run against the child USTN — independent of the parent shipment's gates.",
    evidenceRequired: ["Carrier acceptance", "Customs pre-clearance", "Route assignment"],
    status: "BLOCKED",
  },
];

// ─── Mock financial adjustments ──────────────────────────────────────────────
interface AdjustmentRecord {
  id: string;
  ustn: string;
  parentNode: string;
  type: LineageFinancialAdjustment["type"];
  amount: number;
  currency: string;
  settled: boolean;
  mandateRef: string;
  payerPayee: string;
  obligationRef: string;
}

const ADJUSTMENTS: AdjustmentRecord[] = [
  {
    id: "ADJ-2026-0001",
    ustn: "USTN-2026-CAIRO-00891",
    parentNode: "Parent USTN (original)",
    type: "REFUND",
    amount: 45000,
    currency: "USD",
    settled: true,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0001",
    payerPayee: "Seller → Buyer",
    obligationRef: "OBL-REF-2026-0001",
  },
  {
    id: "ADJ-2026-0002",
    ustn: "USTN-2026-CAIRO-RT-00012",
    parentNode: "Return child USTN",
    type: "CREDIT",
    amount: 3200,
    currency: "USD",
    settled: true,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0002",
    payerPayee: "Seller (restocking) → Seller ledger",
    obligationRef: "OBL-REF-2026-0002",
  },
  {
    id: "ADJ-2026-0003",
    ustn: "USTN-2026-CAIRO-DS-00007",
    parentNode: "Distressed child USTN",
    type: "PENALTY",
    amount: 1150,
    currency: "USD",
    settled: true,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0003",
    payerPayee: "Seller (penalty) → SGTX fee vault",
    obligationRef: "OBL-REF-2026-0003",
  },
  {
    id: "ADJ-2026-0004",
    ustn: "USTN-2026-CAIRO-RP-00003",
    parentNode: "Replacement child USTN",
    type: "REPLACEMENT",
    amount: 12400,
    currency: "USD",
    settled: false,
    mandateRef: "ISO20022-PAIN.008-MND-2026-0004",
    payerPayee: "Buyer (replacement) → Seller",
    obligationRef: "OBL-REF-2026-0004",
  },
];

// ─── Mock closure conditions (canonical 7-condition check) ───────────────────
type ClosureConditionStatus = "PASS" | "OPEN" | "PENDING";

interface ClosureCondition {
  id: number;
  label: string;
  specRef: string;
  status: ClosureConditionStatus;
  detail: string;
}

const CLOSURE_CONDITIONS: ClosureCondition[] = [
  {
    id: 1,
    label: "All shipments delivered or returned",
    specRef: "§G-06.1",
    status: "PASS",
    detail:
      "ORIGINAL delivered + RETURN authorized + DISTRESSED reconciled + REPLACEMENT in transit (returnable).",
  },
  {
    id: 2,
    label: "All financial obligations settled",
    specRef: "§G-06.2",
    status: "PASS",
    detail:
      "3 of 4 adjustments settled. 1 REPLACEMENT ($12,400) pending settlement — tracked under mandate MND-2026-0004.",
  },
  {
    id: 3,
    label: "All disputes resolved",
    specRef: "§G-06.3",
    status: "OPEN",
    detail:
      "1 open dispute (DISP-2026-0042) — carrier liability for in-transit damage on the RECOVERY child. In arbitration.",
  },
  {
    id: 4,
    label: "All evidence packages complete",
    specRef: "§G-06.4",
    status: "PASS",
    detail:
      "14 evidence references across 5 lineage nodes. All hashes anchored to the loom chain.",
  },
  {
    id: 5,
    label: "All government gates passed",
    specRef: "§G-06.5",
    status: "PASS",
    detail:
      "Customs release (EGALY), phytosanitary (EG-MOA-2026-0014), REACH compliance (EU) — all green.",
  },
  {
    id: 6,
    label: "All QES signatures valid",
    specRef: "§G-06.6",
    status: "PASS",
    detail:
      "All QES signatures verified via eIDAS-compliant Qualified Trust Service Provider. No expired certificates.",
  },
  {
    id: 7,
    label: "Multisig closure authorization (3-of-5)",
    specRef: "§G-06.7",
    status: "PENDING",
    detail:
      "2 of 5 signer signatures collected. Awaiting 3rd signer (3-of-5 threshold not met). Closure BLOCKED until threshold reached.",
  },
];

// ─── Custom scrollbar styling scoped to this surface ─────────────────────────
// Injected once with a stable string so React doesn't re-render the <style>.
const RT_SCROLLBAR_CSS = `
.rt-surface-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
.rt-surface-scroll::-webkit-scrollbar-track { background: transparent; }
.rt-surface-scroll::-webkit-scrollbar-thumb {
  background: rgba(225, 29, 72, 0.30);
  border-radius: 999px;
}
.rt-surface-scroll::-webkit-scrollbar-thumb:hover {
  background: rgba(251, 113, 133, 0.50);
}
.rt-surface-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgba(225, 29, 72, 0.30) transparent;
}
`;

// ─── Tabs ────────────────────────────────────────────────────────────────────
const TABS = [
  { id: "lineage", label: "Lineage Tree", icon: GitBranch },
  { id: "workflow", label: "Authorization Workflow", icon: Repeat },
  { id: "adjustments", label: "Financial Adjustments", icon: DollarSign },
  { id: "closure", label: "Closure Conditions", icon: ShieldCheck },
] as const;

type TabId = (typeof TABS)[number]["id"];

// ═══════════════════════════════════════════════════════════════════════════════
// COMPONENT
// ═══════════════════════════════════════════════════════════════════════════════

export function ReverseTradeSurface({ open, onClose }: ReverseTradeSurfaceProps) {
  const [activeTab, setActiveTab] = useState<TabId>("lineage");

  // Lock body scroll while open.
  useEffect(() => {
    if (open) {
      const prev = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = prev;
      };
    }
  }, [open]);

  // Esc to close.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && open) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Pre-compute lineage aggregates via reduce (no mutation during render).
  const tree: LineageTree = useMemo(() => {
    const root = MOCK_NODES[0];
    const totalNodes = MOCK_NODES.length;
    const totalFinancialExposure = MOCK_NODES.reduce((sum, n) => {
      const adj = n.financialAdjustment;
      if (!adj || adj.currency !== "USD") return sum;
      return sum + (Number.isFinite(adj.amount) ? adj.amount : 0);
    }, 0);
    const unsettledAdjustments = MOCK_NODES.reduce((sum, n) => {
      const adj = n.financialAdjustment;
      if (!adj || !adj.amount || adj.settled) return sum;
      return sum + 1;
    }, 0);
    return {
      root,
      totalNodes,
      totalFinancialExposure,
      unsettledAdjustments,
      hasOpenDispute: true,
      closureEligible: false,
    };
  }, []);

  const settledAdjustments = useMemo(
    () => ADJUSTMENTS.reduce((s, a) => s + (a.settled ? 1 : 0), 0),
    [],
  );
  const totalAdjustmentValue = useMemo(
    () =>
      ADJUSTMENTS.reduce(
        (s, a) => s + (a.currency === "USD" ? a.amount : 0),
        0,
      ),
    [],
  );
  const completedAuthSteps = useMemo(
    () => AUTH_STEPS.reduce((s, a) => s + (a.status === "COMPLETED" ? 1 : 0), 0),
    [],
  );
  const passedClosureConditions = useMemo(
    () =>
      CLOSURE_CONDITIONS.reduce(
        (s, c) => s + (c.status === "PASS" ? 1 : 0),
        0,
      ),
    [],
  );

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25 }}
          className="fixed inset-0 z-[75] bg-[rgba(2,4,12,0.85)] backdrop-blur-2xl flex items-center justify-center p-0 sm:p-3 lg:p-6"
          onClick={onClose}
          role="dialog"
          aria-modal="true"
          aria-label="Reverse-Trade Lineage Surface"
        >
          {/* Inject scoped scrollbar styling once */}
          <style dangerouslySetInnerHTML={{ __html: RT_SCROLLBAR_CSS }} />

          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.97, opacity: 0, y: 8 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-[1200px] max-h-[calc(100vh-0rem)] sm:max-h-[calc(100vh-1.5rem)] lg:max-h-[calc(100vh-3rem)] rounded-none sm:rounded-2xl border border-white/[0.08] bg-[#050816]/95 shadow-2xl overflow-hidden flex flex-col"
          >
            {/* Header */}
            <header
              className="flex items-center justify-between gap-3 px-4 lg:px-6 h-14 border-b border-white/[0.06] flex-shrink-0"
              style={{
                background: `linear-gradient(to right, ${ACCENT_ROSE}18, transparent)`,
              }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                  style={{
                    background: `${ACCENT_ROSE}15`,
                    border: `1px solid ${ACCENT_ROSE}40`,
                    boxShadow: `0 0 20px ${ACCENT_ROSE}30`,
                  }}
                >
                  <GitBranch
                    className="w-4 h-4"
                    style={{ color: ACCENT_ROSE_BRIGHT }}
                  />
                </div>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-bold text-white tracking-tight">
                    Reverse-Trade Lineage Surface
                  </h2>
                  <p className="text-[10px] font-mono text-slate-500 truncate">
                    §G-06 · PARENT USTN → CHILD USTN LINEAGE · RETURNS · RECOVERY · DISTRESSED · REPLACEMENT
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors flex-shrink-0"
                aria-label="Close reverse-trade surface"
              >
                <X className="w-4 h-4" />
              </button>
            </header>

            {/* Tabs */}
            <nav
              aria-label="Reverse-trade sections"
              className="flex items-center gap-1 px-3 lg:px-5 py-2 border-b border-white/[0.06] flex-shrink-0 overflow-x-auto rt-surface-scroll"
            >
              {TABS.map((t) => {
                const TIcon = t.icon;
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => setActiveTab(t.id)}
                    aria-current={active ? "page" : undefined}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-all ${
                      active
                        ? "bg-white/[0.08] text-white border border-white/[0.1]"
                        : "text-slate-400 border border-transparent hover:text-white hover:bg-white/[0.04]"
                    }`}
                  >
                    <TIcon
                      className="w-3.5 h-3.5"
                      style={{ color: active ? ACCENT_ROSE_BRIGHT : undefined }}
                    />
                    {t.label}
                  </button>
                );
              })}
            </nav>

            {/* Body */}
            <div className="flex-1 overflow-y-auto rt-surface-scroll bg-[#02040c]/40 p-4 lg:p-6">
              {activeTab === "lineage" && (
                <LineageTreeTab tree={tree} />
              )}
              {activeTab === "workflow" && (
                <AuthorizationWorkflowTab
                  completedAuthSteps={completedAuthSteps}
                />
              )}
              {activeTab === "adjustments" && (
                <FinancialAdjustmentsTab
                  settledAdjustments={settledAdjustments}
                  totalAdjustmentValue={totalAdjustmentValue}
                />
              )}
              {activeTab === "closure" && (
                <ClosureConditionsTab
                  passedClosureConditions={passedClosureConditions}
                />
              )}
            </div>

            {/* Footer — backend reference */}
            <footer className="px-4 lg:px-6 py-2.5 border-t border-white/[0.06] flex items-center justify-between gap-3 text-[10px] text-slate-500 flex-shrink-0 flex-wrap">
              <span className="font-mono">
                <span className="text-slate-600">backend:</span>{" "}
                <span className="text-slate-400">
                  src/lib/sgtx/reverse-trade/index.ts (G-06)
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  3 API routes
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  GET /api/sgtx/reverse-trade/lineage/[ustn]
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  POST /api/sgtx/reverse-trade/authorize
                </span>{" "}
                <span className="text-slate-600">·</span>{" "}
                <span className="text-slate-400">
                  POST /api/sgtx/reverse-trade/adjustment
                </span>
              </span>
              <span className="font-mono text-slate-400">
                SGTX · REVERSE-TRADE LINEAGE (G-06)
              </span>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 1 — LINEAGE TREE (5-node mock lineage visualized horizontally)
// ═══════════════════════════════════════════════════════════════════════════════

function LineageTreeTab({ tree }: { tree: LineageTree }) {
  // Build lookup map of USTN → node for parent→child resolution (pure).
  const nodeMap = useMemo(() => {
    const m = new Map<string, LineageNode>();
    MOCK_NODES.forEach((n) => m.set(n.ustn, n));
    return m;
  }, []);

  // Children of the root (depth 1).
  const rootChildren = useMemo(
    () =>
      MOCK_ROOT.childUstns
        .map((u) => nodeMap.get(u))
        .filter((n): n is LineageNode => !!n),
    [nodeMap],
  );

  // Grandchildren of the root (depth 2) — children of rootChildren.
  const grandchildrenByParent = useMemo(() => {
    const map = new Map<string, LineageNode[]>();
    rootChildren.forEach((c) => {
      const gc = (c.childUstns || [])
        .map((u) => nodeMap.get(u))
        .filter((n): n is LineageNode => !!n);
      map.set(c.ustn, gc);
    });
    return map;
  }, [rootChildren, nodeMap]);

  return (
    <div className="space-y-5">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={GitBranch}
          label="Total lineage nodes"
          value={String(tree.totalNodes)}
          accent={ACCENT_ROSE_BRIGHT}
        />
        <StatCard
          icon={DollarSign}
          label="Total financial exposure"
          value={formatUsd(tree.totalFinancialExposure)}
          accent={ACCENT_AMBER}
        />
        <StatCard
          icon={CircleDashed}
          label="Unsettled adjustments"
          value={String(tree.unsettledAdjustments)}
          accent={tree.unsettledAdjustments > 0 ? ACCENT_RED : ACCENT_EMERALD}
        />
        <StatCard
          icon={tree.closureEligible ? CheckCircle2 : Lock}
          label="Closure eligible"
          value={tree.closureEligible ? "YES" : "BLOCKED"}
          accent={tree.closureEligible ? ACCENT_EMERALD : ACCENT_RED}
        />
      </div>

      {/* G-06 explanation banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_ROSE}08`,
          borderColor: `${ACCENT_ROSE}25`,
        }}
      >
        <FileText
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_ROSE_BRIGHT }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Per §G-06
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            Parent USTN is preserved. Child shipments carry their own
            independent lifecycle histories — traceably linked to the parent
            but never mutating the parent&apos;s state. A return, recovery,
            distressed sub-sale, or replacement each mints its own child USTN
            with its own authorization manifest and its own evidence package.
          </p>
        </div>
      </div>

      {/* The lineage tree visualization */}
      <div className="rounded-lg border border-white/[0.08] bg-white/[0.015] p-3 lg:p-4 overflow-x-auto rt-surface-scroll">
        <div className="min-w-[760px] space-y-4">
          {/* Root node */}
          <div className="flex items-center justify-center">
            <LineageNodeCard node={MOCK_ROOT} isRoot />
          </div>

          {/* Connector down to children row */}
          <div className="flex justify-center">
            <div
              className="w-px h-6"
              style={{ background: `${ACCENT_ROSE}40` }}
            />
          </div>

          {/* Children row (3 nodes) */}
          <div className="grid grid-cols-3 gap-3">
            {rootChildren.map((child) => {
              const gc = grandchildrenByParent.get(child.ustn) || [];
              return (
                <div key={child.ustn} className="space-y-2">
                  <LineageNodeCard node={child} />
                  {/* Grandchild (if any) */}
                  {gc.length > 0 && (
                    <>
                      <div className="flex justify-center">
                        <div
                          className="w-px h-4"
                          style={{ background: `${ACCENT_ROSE_BRIGHT}40` }}
                        />
                      </div>
                      {gc.map((g) => (
                        <LineageNodeCard key={g.ustn} node={g} compact />
                      ))}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Legend strip */}
      <div className="flex flex-wrap gap-2 items-center text-[10px] font-mono text-slate-400">
        <span className="text-slate-600 uppercase tracking-wider mr-1">
          kinds:
        </span>
        {(Object.keys(KIND_META) as LineageKind[]).map((k) => {
          const meta = KIND_META[k];
          const KIcon = meta.icon;
          return (
            <span
              key={k}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border"
              style={{
                borderColor: `${meta.color}30`,
                background: `${meta.color}08`,
              }}
            >
              <KIcon
                className="w-2.5 h-2.5"
                style={{ color: meta.color }}
              />
              <span style={{ color: meta.color }}>{meta.label}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}

// ─── Lineage node card ───────────────────────────────────────────────────────
interface LineageNodeCardProps {
  node: LineageNode;
  isRoot?: boolean;
  compact?: boolean;
}

function LineageNodeCard({
  node,
  isRoot = false,
  compact = false,
}: LineageNodeCardProps) {
  const meta = KIND_META[node.kind];
  const status = STATUS_META[node.status];
  const KIcon = meta.icon;
  const evidenceCount = node.evidenceRefs.length;
  const reasonLabel = node.reasonCode
    ? REASON_CODE_LABELS[node.reasonCode] || node.reasonCode
    : "—";

  return (
    <div
      className="rounded-lg border p-3 transition-colors"
      style={{
        borderColor: isRoot ? `${meta.color}60` : `${meta.color}30`,
        background: isRoot ? `${meta.color}10` : `${meta.color}06`,
        boxShadow: isRoot ? `0 0 24px ${meta.color}20` : undefined,
      }}
    >
      {/* Kind badge + status */}
      <div className="flex items-center justify-between gap-2 mb-2">
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
          style={{
            background: `${meta.color}15`,
            color: meta.color,
            border: `1px solid ${meta.color}30`,
          }}
        >
          <KIcon className="w-2.5 h-2.5" />
          {meta.label}
        </span>
        <span
          className="text-[9px] font-mono uppercase tracking-wider"
          style={{ color: status.color }}
        >
          {status.label}
        </span>
      </div>

      {/* USTN */}
      <div
        className="text-[11px] font-mono font-bold mb-1 truncate"
        style={{ color: meta.color }}
        title={node.ustn}
      >
        {node.ustn}
      </div>

      {!compact && (
        <>
          {/* Parent USTN (if a child) */}
          {node.parentUstn && (
            <div className="text-[9px] font-mono text-slate-500 truncate mb-1">
              parent: <span className="text-slate-400">{node.parentUstn}</span>
            </div>
          )}

          {/* Reason code */}
          <div className="text-[10px] text-slate-300 mb-2">
            <span className="text-slate-600 font-mono uppercase tracking-wider text-[9px]">
              reason:{" "}
            </span>
            <span className="font-mono text-slate-300">{reasonLabel}</span>
          </div>

          {/* Authorized by */}
          {node.authorizedBy && (
            <div className="text-[9px] font-mono text-slate-500 truncate mb-1">
              <Shield
                className="w-2.5 h-2.5 inline-block mr-1"
                style={{ color: ACCENT_ROSE_BRIGHT }}
              />
              {node.authorizedBy}
            </div>
          )}

          {/* Financial adjustment summary */}
          {node.financialAdjustment && (
            <div
              className="rounded border px-2 py-1 mb-2 flex items-center justify-between gap-2"
              style={{
                borderColor: `${ACCENT_AMBER}30`,
                background: `${ACCENT_AMBER}08`,
              }}
            >
              <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500">
                {node.financialAdjustment.type}
              </div>
              <div
                className="text-[11px] font-mono font-bold"
                style={{ color: ACCENT_AMBER }}
              >
                {node.financialAdjustment.currency}{" "}
                {node.financialAdjustment.amount.toLocaleString("en-US")}
              </div>
              <span
                className="text-[9px] font-mono uppercase"
                style={{
                  color: node.financialAdjustment.settled
                    ? ACCENT_EMERALD
                    : ACCENT_RED,
                }}
              >
                {node.financialAdjustment.settled ? "SETTLED" : "PENDING"}
              </span>
            </div>
          )}

          {/* Evidence count badge */}
          <div className="flex items-center justify-between gap-2">
            <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600">
              evidence
            </div>
            <span
              className="text-[9px] font-mono px-1.5 py-0.5 rounded border"
              style={{
                borderColor: `${ACCENT_ROSE_BRIGHT}30`,
                color: ACCENT_ROSE_BRIGHT,
                background: `${ACCENT_ROSE_BRIGHT}08`,
              }}
            >
              {evidenceCount} ref{evidenceCount === 1 ? "" : "s"}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 2 — AUTHORIZATION WORKFLOW (canonical 7-step)
// ═══════════════════════════════════════════════════════════════════════════════

function AuthorizationWorkflowTab({
  completedAuthSteps,
}: {
  completedAuthSteps: number;
}) {
  // Pre-compute counts via reduce (no mutation during render).
  const pendingCount = AUTH_STEPS.reduce(
    (s, a) => s + (a.status === "PENDING" ? 1 : 0),
    0,
  );
  const blockedCount = AUTH_STEPS.reduce(
    (s, a) => s + (a.status === "BLOCKED" ? 1 : 0),
    0,
  );

  return (
    <div className="space-y-5">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={CheckCircle2}
          label="Steps completed"
          value={`${completedAuthSteps} / ${AUTH_STEPS.length}`}
          accent={ACCENT_EMERALD}
        />
        <StatCard
          icon={Clock}
          label="Pending steps"
          value={String(pendingCount)}
          accent={ACCENT_AMBER}
        />
        <StatCard
          icon={Lock}
          label="Blocked steps"
          value={String(blockedCount)}
          accent={ACCENT_RED}
        />
        <StatCard
          icon={Users}
          label="Multisig threshold"
          value="3 of 5"
          accent={ACCENT_ROSE_BRIGHT}
        />
      </div>

      {/* G-06 multisig note banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_AMBER}08`,
          borderColor: `${ACCENT_AMBER}25`,
        }}
      >
        <AlertTriangle
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_AMBER }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Canonical gate — do not bypass
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            A child USTN can only be minted{" "}
            <span className="font-semibold" style={{ color: ACCENT_AMBER }}>
              AFTER
            </span>{" "}
            multisig authorization (step 5). One-click UI cannot bypass this
            — the multisig manifest hash is a required field on the child
            USTN anchor record. Steps 6 and 7 are blocked until step 5
            completes the 3-of-5 threshold.
          </p>
        </div>
      </div>

      {/* 7-step workflow as vertical timeline */}
      <div className="space-y-2.5">
        {AUTH_STEPS.map((step) => (
          <AuthStepCard key={step.step} step={step} />
        ))}
      </div>
    </div>
  );
}

function AuthStepCard({ step }: { step: AuthStep }) {
  const meta = AUTH_STEP_META[step.status];
  const actorMeta = ACTOR_META[step.actor];
  const AIcon = meta.icon;

  return (
    <div
      className="rounded-lg border p-3 transition-colors"
      style={{
        borderColor: `${meta.color}30`,
        background: `${meta.color}06`,
      }}
    >
      <div className="flex items-start gap-3">
        {/* Step number circle */}
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 font-mono font-bold text-[12px]"
          style={{
            background: `${meta.color}15`,
            border: `1px solid ${meta.color}40`,
            color: meta.color,
          }}
        >
          {step.step}
        </div>

        <div className="flex-1 min-w-0">
          {/* Title row */}
          <div className="flex items-center justify-between gap-2 flex-wrap mb-1">
            <h3 className="text-[13px] font-bold text-white">
              {step.title}
            </h3>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
              style={{
                background: `${meta.color}15`,
                color: meta.color,
                border: `1px solid ${meta.color}30`,
              }}
            >
              <AIcon className="w-2.5 h-2.5" />
              {meta.label}
            </span>
          </div>

          {/* Actor badge */}
          <div className="mb-2 flex items-center gap-2">
            <span
              className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded"
              style={{
                background: `${actorMeta.color}15`,
                color: actorMeta.color,
                border: `1px solid ${actorMeta.color}25`,
              }}
            >
              {actorMeta.label}
            </span>
            {step.completedAt && (
              <span className="text-[9px] font-mono text-slate-500">
                {formatTimestamp(step.completedAt)}
              </span>
            )}
          </div>

          {/* Description */}
          <p className="text-[12px] text-slate-400 leading-relaxed mb-2">
            {step.description}
          </p>

          {/* Evidence required */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[9px] font-mono uppercase tracking-wider text-slate-600 mr-1">
              evidence:
            </span>
            {step.evidenceRequired.map((e, i) => (
              <span
                key={i}
                className="text-[9px] font-mono px-1.5 py-0.5 rounded border text-slate-400"
                style={{ borderColor: "rgba(255,255,255,0.08)" }}
              >
                {e}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const AUTH_STEP_META: Record<
  AuthStepStatus,
  {
    label: string;
    color: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  COMPLETED: { label: "COMPLETED", color: ACCENT_EMERALD, icon: CheckCircle2 },
  PENDING: { label: "PENDING", color: ACCENT_AMBER, icon: Clock },
  BLOCKED: { label: "BLOCKED", color: ACCENT_RED, icon: Lock },
};

const ACTOR_META: Record<
  AuthStep["actor"],
  { label: string; color: string }
> = {
  buyer: { label: "BUYER", color: ACCENT_ROSE_BRIGHT },
  seller: { label: "SELLER", color: "#22d3ee" },
  governor: { label: "GOVERNOR G6", color: ACCENT_AMBER },
  multisig: { label: "MULTISIG 3-of-5", color: ACCENT_ROSE },
  carrier: { label: "CARRIER", color: ACCENT_EMERALD },
};

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 3 — FINANCIAL ADJUSTMENTS (4 sample records)
// ═══════════════════════════════════════════════════════════════════════════════

function FinancialAdjustmentsTab({
  settledAdjustments,
  totalAdjustmentValue,
}: {
  settledAdjustments: number;
  totalAdjustmentValue: number;
}) {
  // Pre-compute counts via reduce (no mutation during render).
  const unsettledCount = ADJUSTMENTS.length - settledAdjustments;
  const settledValue = ADJUSTMENTS.reduce(
    (s, a) => s + (a.currency === "USD" && a.settled ? a.amount : 0),
    0,
  );

  return (
    <div className="space-y-5">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={Banknote}
          label="Total adjustments"
          value={String(ADJUSTMENTS.length)}
          accent={ACCENT_ROSE_BRIGHT}
        />
        <StatCard
          icon={CheckCircle2}
          label="Settled"
          value={`${settledAdjustments} / ${ADJUSTMENTS.length}`}
          accent={ACCENT_EMERALD}
        />
        <StatCard
          icon={CircleDashed}
          label="Unsettled"
          value={String(unsettledCount)}
          accent={unsettledCount > 0 ? ACCENT_RED : ACCENT_EMERALD}
        />
        <StatCard
          icon={DollarSign}
          label="Total value"
          value={formatUsd(totalAdjustmentValue)}
          accent={ACCENT_AMBER}
        />
      </div>

      {/* G-06 financial preservation banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: `${ACCENT_ROSE}08`,
          borderColor: `${ACCENT_ROSE}25`,
        }}
      >
        <FileText
          className="w-4 h-4 flex-shrink-0 mt-0.5"
          style={{ color: ACCENT_ROSE_BRIGHT }}
        />
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Per §G-06
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            Financial adjustments preserve original financial history. A
            refund does{" "}
            <span className="font-semibold" style={{ color: ACCENT_ROSE_BRIGHT }}>
              NOT
            </span>{" "}
            erase the original payment; it creates a separate adjustment with
            its own ISO 20022 mandate reference. Every adjustment is
            traceably linked to a lineage node and an obligation reference.
          </p>
        </div>
      </div>

      {/* Settled vs unsettled value sub-strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div
          className="rounded-lg border p-3"
          style={{
            borderColor: `${ACCENT_EMERALD}25`,
            background: `${ACCENT_EMERALD}06`,
          }}
        >
          <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 mb-1">
            Settled value
          </div>
          <div
            className="text-[16px] font-mono font-bold"
            style={{ color: ACCENT_EMERALD }}
          >
            {formatUsd(settledValue)}
          </div>
        </div>
        <div
          className="rounded-lg border p-3"
          style={{
            borderColor: `${ACCENT_RED}25`,
            background: `${ACCENT_RED}06`,
          }}
        >
          <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 mb-1">
            Unsettled value
          </div>
          <div
            className="text-[16px] font-mono font-bold"
            style={{ color: ACCENT_RED }}
          >
            {formatUsd(totalAdjustmentValue - settledValue)}
          </div>
        </div>
      </div>

      {/* Adjustment records */}
      <div className="space-y-2.5 max-h-96 overflow-y-auto rt-surface-scroll pr-1">
        {ADJUSTMENTS.map((a) => (
          <AdjustmentCard key={a.id} adj={a} />
        ))}
      </div>
    </div>
  );
}

function AdjustmentCard({ adj }: { adj: AdjustmentRecord }) {
  const meta = ADJUSTMENT_TYPE_META[adj.type];
  const TIcon = meta.icon;
  const settled = adj.settled;

  return (
    <div
      className="rounded-lg border p-3 transition-colors"
      style={{
        borderColor: `${meta.color}30`,
        background: `${meta.color}06`,
      }}
    >
      {/* Header: ID + type badge + settled status */}
      <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
            style={{
              background: `${meta.color}15`,
              color: meta.color,
              border: `1px solid ${meta.color}30`,
            }}
          >
            <TIcon className="w-2.5 h-2.5" />
            {meta.label}
          </span>
          <span className="text-[10px] font-mono text-slate-500">
            {adj.id}
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider"
          style={{
            background: settled ? `${ACCENT_EMERALD}15` : `${ACCENT_RED}15`,
            color: settled ? ACCENT_EMERALD : ACCENT_RED,
            border: `1px solid ${settled ? ACCENT_EMERALD : ACCENT_RED}30`,
          }}
        >
          {settled ? "SETTLED" : "PENDING"}
        </span>
      </div>

      {/* Amount */}
      <div className="flex items-baseline gap-2 mb-2">
        <span
          className="text-[20px] font-mono font-bold"
          style={{ color: meta.color }}
        >
          {adj.currency} {adj.amount.toLocaleString("en-US")}
        </span>
      </div>

      {/* Detail grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
        <MiniField label="Lineage node" value={truncate(adj.ustn, 22)} mono />
        <MiniField label="Parent node" value={adj.parentNode} />
        <MiniField label="Payer → Payee" value={adj.payerPayee} />
        <MiniField label="Obligation ref" value={adj.obligationRef} mono />
      </div>

      {/* Mandate reference */}
      <div className="mt-2 pt-2 border-t border-white/[0.06] flex items-center gap-2">
        <Landmark
          className="w-3 h-3 flex-shrink-0"
          style={{ color: ACCENT_ROSE_BRIGHT }}
        />
        <span className="text-[9px] font-mono uppercase tracking-wider text-slate-600">
          mandate:
        </span>
        <span className="text-[10px] font-mono text-slate-400 truncate">
          {adj.mandateRef}
        </span>
      </div>
    </div>
  );
}

const ADJUSTMENT_TYPE_META: Record<
  LineageFinancialAdjustment["type"],
  {
    label: string;
    color: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  REFUND: { label: "REFUND", color: ACCENT_ROSE, icon: RotateCcw },
  CREDIT: { label: "CREDIT", color: ACCENT_EMERALD, icon: Banknote },
  PENALTY: { label: "PENALTY", color: ACCENT_RED, icon: Scale },
  REPLACEMENT: { label: "REPLACEMENT", color: "#22d3ee", icon: Package },
};

// ═══════════════════════════════════════════════════════════════════════════════
// TAB 4 — CLOSURE CONDITIONS (canonical 7-condition check)
// ═══════════════════════════════════════════════════════════════════════════════

function ClosureConditionsTab({
  passedClosureConditions,
}: {
  passedClosureConditions: number;
}) {
  // Pre-compute counts via reduce (no mutation during render).
  const openCount = CLOSURE_CONDITIONS.reduce(
    (s, c) => s + (c.status === "OPEN" ? 1 : 0),
    0,
  );
  const pendingCount = CLOSURE_CONDITIONS.reduce(
    (s, c) => s + (c.status === "PENDING" ? 1 : 0),
    0,
  );
  const unmetCount = openCount + pendingCount;
  const closureBlocked = unmetCount > 0;

  return (
    <div className="space-y-5">
      {/* Aggregate stats strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <StatCard
          icon={CheckCircle2}
          label="Conditions passed"
          value={`${passedClosureConditions} / ${CLOSURE_CONDITIONS.length}`}
          accent={ACCENT_EMERALD}
        />
        <StatCard
          icon={AlertTriangle}
          label="Open disputes"
          value={String(openCount)}
          accent={openCount > 0 ? ACCENT_RED : ACCENT_EMERALD}
        />
        <StatCard
          icon={Clock}
          label="Pending signatures"
          value={String(pendingCount)}
          accent={pendingCount > 0 ? ACCENT_AMBER : ACCENT_EMERALD}
        />
        <StatCard
          icon={closureBlocked ? Lock : ShieldCheck}
          label="Closure state"
          value={closureBlocked ? "BLOCKED" : "ELIGIBLE"}
          accent={closureBlocked ? ACCENT_RED : ACCENT_EMERALD}
        />
      </div>

      {/* 7-condition checklist */}
      <div className="space-y-2">
        {CLOSURE_CONDITIONS.map((c) => (
          <ClosureConditionRow key={c.id} condition={c} />
        ))}
      </div>

      {/* Footer banner */}
      <div
        className="rounded-lg border p-3 flex items-start gap-3"
        style={{
          background: closureBlocked
            ? `${ACCENT_RED}08`
            : `${ACCENT_EMERALD}08`,
          borderColor: closureBlocked
            ? `${ACCENT_RED}25`
            : `${ACCENT_EMERALD}25`,
        }}
      >
        {closureBlocked ? (
          <Lock
            className="w-4 h-4 flex-shrink-0 mt-0.5"
            style={{ color: ACCENT_RED }}
          />
        ) : (
          <ShieldCheck
            className="w-4 h-4 flex-shrink-0 mt-0.5"
            style={{ color: ACCENT_EMERALD }}
          />
        )}
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1">
            Closure gate — {closureBlocked ? "BLOCKED" : "ELIGIBLE"}
          </p>
          <p className="text-[12px] text-slate-300 leading-relaxed">
            {closureBlocked ? (
              <>
                Closure is{" "}
                <span
                  className="font-semibold"
                  style={{ color: ACCENT_RED }}
                >
                  BLOCKED
                </span>{" "}
                because {unmetCount}{" "}
                {unmetCount === 1 ? "condition is" : "conditions are"} not yet
                met. The reverse-trade lineage cannot be closed until all 7
                conditions are satisfied.
              </>
            ) : (
              <>
                All 7 conditions satisfied. The reverse-trade lineage is
                eligible for the USTN-CLOSE ceremony.
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

function ClosureConditionRow({ condition }: { condition: ClosureCondition }) {
  const meta = CLOSURE_STATUS_META[condition.status];
  const SIcon = meta.icon;

  return (
    <div
      className="rounded-lg border p-3 flex items-start gap-3 transition-colors"
      style={{
        borderColor: `${meta.color}25`,
        background: `${meta.color}05`,
      }}
    >
      {/* Status icon */}
      <div
        className="w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0"
        style={{
          background: `${meta.color}15`,
          border: `1px solid ${meta.color}30`,
        }}
      >
        <SIcon className="w-3.5 h-3.5" style={{ color: meta.color }} />
      </div>

      <div className="flex-1 min-w-0">
        {/* Condition label + spec ref */}
        <div className="flex items-center justify-between gap-2 mb-1 flex-wrap">
          <h3 className="text-[13px] font-semibold text-white">
            <span className="text-slate-600 font-mono mr-2">
              {String(condition.id).padStart(2, "0")}
            </span>
            {condition.label}
          </h3>
          <span className="text-[9px] font-mono uppercase tracking-wider text-slate-600">
            {condition.specRef}
          </span>
        </div>

        {/* Detail */}
        <p className="text-[11px] text-slate-400 leading-relaxed">
          {condition.detail}
        </p>
      </div>

      {/* Status badge */}
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider flex-shrink-0"
        style={{
          background: `${meta.color}15`,
          color: meta.color,
          border: `1px solid ${meta.color}30`,
        }}
      >
        {meta.label}
      </span>
    </div>
  );
}

const CLOSURE_STATUS_META: Record<
  ClosureConditionStatus,
  {
    label: string;
    color: string;
    icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  }
> = {
  PASS: { label: "PASS", color: ACCENT_EMERALD, icon: CheckCircle2 },
  OPEN: { label: "OPEN", color: ACCENT_RED, icon: AlertTriangle },
  PENDING: { label: "PENDING", color: ACCENT_AMBER, icon: Clock },
};

// ═══════════════════════════════════════════════════════════════════════════════
// Small presentational helpers
// ═══════════════════════════════════════════════════════════════════════════════

interface StatCardProps {
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  label: string;
  value: string;
  accent: string;
}

function StatCard({ icon: Icon, label, value, accent }: StatCardProps) {
  return (
    <div
      className="rounded-lg border bg-white/[0.02] p-3 flex items-center gap-2.5"
      style={{
        borderColor: `${accent}25`,
        background: `${accent}08`,
      }}
    >
      <div
        className="w-8 h-8 rounded-md flex items-center justify-center flex-shrink-0"
        style={{
          background: `${accent}15`,
          border: `1px solid ${accent}30`,
        }}
      >
        <Icon className="w-4 h-4" style={{ color: accent }} />
      </div>
      <div className="min-w-0">
        <div className="text-[9px] font-mono uppercase tracking-wider text-slate-500 truncate">
          {label}
        </div>
        <div
          className="text-[13px] font-mono font-bold truncate"
          style={{ color: accent }}
        >
          {value}
        </div>
      </div>
    </div>
  );
}

interface MiniFieldProps {
  label: string;
  value: string;
  mono?: boolean;
  highlight?: boolean;
}

function MiniField({
  label,
  value,
  mono = false,
  highlight = false,
}: MiniFieldProps) {
  return (
    <div className="min-w-0">
      <div className="text-[9px] font-mono uppercase tracking-wider text-slate-600 mb-0.5 truncate">
        {label}
      </div>
      <div
        className={`text-[11px] ${mono ? "font-mono" : ""} ${
          highlight ? "font-semibold" : "text-slate-300"
        } truncate`}
        style={highlight ? { color: ACCENT_AMBER } : undefined}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}

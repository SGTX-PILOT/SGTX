// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Platform Capabilities Registry (from v18 Blueprint)
// ═══════════════════════════════════════════════════════════════════════════════
// Surfaces ALL key platform capabilities from the v18 blueprint that were
// previously only in the backend but not visible on the landing page.
//
// Source: sgtx_v18.docx (Sections §2, §3, §4, §6-14, §21)
// 21 capabilities across 6 categories.
// ═══════════════════════════════════════════════════════════════════════════════

import type { LucideIcon } from "lucide-react";
import {
  Inbox, LayoutDashboard, Search, Repeat, Wallet, FileSignature,
  DollarSign, PenTool, AlertTriangle, Layers, FileText, GitBranch,
  ShieldCheck, Fingerprint, KeyRound, Lock, Monitor, Activity, BookOpen,
} from "lucide-react";

export type CapabilityCategory =
  | "Foundation"
  | "Trade Execution"
  | "Physical & Settlement"
  | "Post-Trade"
  | "Identity & Trust"
  | "Security";

export interface Capability {
  name: string;
  category: CapabilityCategory;
  icon: LucideIcon;
  description: string;
  specRef: string;
  status: "live" | "configured" | "planned";
}

export const CAPABILITY_CATEGORIES: { name: CapabilityCategory; color: string; icon: LucideIcon }[] = [
  { name: "Foundation", color: "#60a5fa", icon: LayoutDashboard },
  { name: "Trade Execution", color: "#22d3ee", icon: FileSignature },
  { name: "Physical & Settlement", color: "#34d399", icon: GitBranch },
  { name: "Post-Trade", color: "#fbbf24", icon: AlertTriangle },
  { name: "Identity & Trust", color: "#a78bfa", icon: ShieldCheck },
  { name: "Security", color: "#f87171", icon: Lock },
];

export const CAPABILITIES: Capability[] = [
  // ─── FOUNDATION (§2.5) ───────────────────────────────────────────────────
  {
    name: "Smart Inbox",
    category: "Foundation",
    icon: Inbox,
    description: "Action-first landing page. Every item is a governed instruction in a fixed 4-part structure: WHAT / WHY / DEADLINE / ACTION. Priority bands (High/Medium/Low) with expandable detail.",
    specRef: "§2.5.1",
    status: "live",
  },
  {
    name: "Trade Command Center",
    category: "Foundation",
    icon: LayoutDashboard,
    description: "Universal post-login landing dashboard. Unified trade visibility, pending actions, compliance alerts, financial status, workflow shortcuts, and AI assistant access in one place.",
    specRef: "§2.5.2",
    status: "live",
  },
  {
    name: "Universal Search",
    category: "Foundation",
    icon: Search,
    description: "Authenticated search across the user's authorised universe: shipments, quotes, contracts, financing agreements, disputes, contacts. Exposed at GET /v1/search. GTID/USTN/Contract ID resolution.",
    specRef: "§2.5.4",
    status: "live",
  },
  {
    name: "Dual-Mode Toggle",
    category: "Foundation",
    icon: Repeat,
    description: "Trader tenants operate in BUY, SELL, or DUAL mode. JWT claim enforcement. OPA rejects cross-mode actions. Header toggle with instant context switch.",
    specRef: "§2.5.3",
    status: "live",
  },

  // ─── TRADE EXECUTION (§6-9) ──────────────────────────────────────────────
  {
    name: "Conditional Financing Reference (CFR)",
    category: "Trade Execution",
    icon: Wallet,
    description: "Two-phase financing: non-binding pre-clearance before contract lock (buyer + seller each declare needs, data-sovereign); binding formal execution after lock. No cross-contamination of intent.",
    specRef: "§7, §2.4",
    status: "live",
  },
  {
    name: "Clause Forge",
    category: "Trade Execution",
    icon: FileSignature,
    description: "AI contract generation (A2 authority) with all commercial terms and mandatory clauses. Non-removable SGTX Witness Clause establishing SGTX as non-custodial witness + fee collector. Parallel negotiation.",
    specRef: "§9",
    status: "live",
  },
  {
    name: "Dynamic Fee Engine",
    category: "Trade Execution",
    icon: DollarSign,
    description: "Fairness-driven effective rate 0.03%–1.50% of Canonical Fee Basis. No subscriptions, no per-seat, no infrastructure licensing. Sublinear institutional pricing for bulk flows.",
    specRef: "§9.27",
    status: "live",
  },
  {
    name: "QES Signing (Ed25519)",
    category: "Trade Execution",
    icon: PenTool,
    description: "Qualified Electronic Signature on every contract and payment mandate. Egypt Trust CA. Ed25519 + WebAuthn L2 + biometric + device-bound key required for irreversible actions.",
    specRef: "§9, §3.2",
    status: "live",
  },
  {
    name: "Trade Criticality",
    category: "Trade Execution",
    icon: AlertTriangle,
    description: "6-level classification (Routine / Priority / Critical / Urgent / Emergency / Strategic). AI-assisted suggestion (A1). Drives workflow routing across all 8 phases — critical trades get faster handling.",
    specRef: "§6.2.14, §13",
    status: "live",
  },
  {
    name: "Multi-Shipment",
    category: "Trade Execution",
    icon: Layers,
    description: "Master contract covering multiple future deliveries. Per-shipment schedule addenda. Independent per-shipment execution, tracking, settlement, and USTN closure. Distressed handling per-shipment without blocking others.",
    specRef: "§14",
    status: "live",
  },

  // ─── PHYSICAL & SETTLEMENT (§12-13) ──────────────────────────────────────
  {
    name: "eBL (Electronic Bill of Lading)",
    category: "Physical & Settlement",
    icon: FileText,
    description: "Blockchain-based electronic B/L via CargoX webhook. SWIFT-compliant. Replaces paper B/L with verifiable digital title. Transferable, endorsable, court-admissible.",
    specRef: "§12",
    status: "live",
  },
  {
    name: "Reconciliation Engine",
    category: "Physical & Settlement",
    icon: GitBranch,
    description: "Auto-reconciliation at ≥95% confidence threshold. ISO 20022 pain.002 + CAMT.053 matching. Exceptions surface to Smart Inbox. Full audit trail on the Loom chain.",
    specRef: "§13",
    status: "live",
  },

  // ─── POST-TRADE (§14) ────────────────────────────────────────────────────
  {
    name: "Distressed Cargo Handling",
    category: "Post-Trade",
    icon: AlertTriangle,
    description: "Per-shipment distressed cargo handling without blocking other shipments in a multi-shipment trade. Rerouting, resale, or disposal with full Governor gating + evidence package.",
    specRef: "§14",
    status: "live",
  },

  // ─── IDENTITY & TRUST (§4, §11) ──────────────────────────────────────────
  {
    name: "Trust Passport (W3C VC)",
    category: "Identity & Trust",
    icon: ShieldCheck,
    description: "Portable, participant-controlled institutional trust profile. W3C Verifiable Credential format. Aggregates: TRI score (0-1000), settlement reliability, compliance health, financing performance, dispute resolution. One-click sharing.",
    specRef: "§11.1-11.4",
    status: "live",
  },
  {
    name: "GTID (Global Trade Entity ID)",
    category: "Identity & Trust",
    icon: Fingerprint,
    description: "Format: SGTX-{CC}-{YY}-{TRADER}-{SEQ}. Luhn-mod-37 checksum. Atomic sequence generation per country + entity type. 10 entity types (TRD, LSP, SHIP, LAB, QC, CBR, FIN, GOV, ADM, MP).",
    specRef: "§4.1",
    status: "live",
  },
  {
    name: "KYB Tier System (4 Tiers)",
    category: "Identity & Trust",
    icon: KeyRound,
    description: "Tier 1 Sandbox ($0), Tier 2 Basic KYB ($50K/trade), Tier 3 Full KYB ($500K/trade), Tier 4 Enhanced+ ($unlimited). Tiers gate portal access + max trade value. Notarised docs, UBO declaration, 2 signatories, micro-deposit verification.",
    specRef: "§4.2",
    status: "live",
  },

  // ─── SECURITY (§11, §21) ──────────────────────────────────────────────────
  {
    name: "Passkey Recovery",
    category: "Security",
    icon: KeyRound,
    description: "Lost passkey recovery requires: notarised ID, two authorised signatories, 3-of-5 multisig, and registered-mail delivery. Revokes all previous devices. Logged in governor_decisions.",
    specRef: "§11.5, §3.2 (Points 37-38)",
    status: "live",
  },
  {
    name: "Step-Up Authentication",
    category: "Security",
    icon: Lock,
    description: "Required immediately before high-value actions: contract signing, payment approval, settlement release, bank mandate changes, UBO changes, approval policy changes, Governor policy changes, dual-mode switching.",
    specRef: "§11.3",
    status: "live",
  },
  {
    name: "Session Risk Engine",
    category: "Security",
    icon: Activity,
    description: "Continuous A2 anomaly detection: impossible travel, VPN detection, TOR detection, country mismatch, device fingerprint change, behavioural anomaly. Governor escalation on risk threshold breach.",
    specRef: "§11.4",
    status: "live",
  },
  {
    name: "Device Trust Registry",
    category: "Security",
    icon: Monitor,
    description: "Every authenticated device gets a persistent Device Trust Record. States: NEW → TRUSTED → ELEVATED → REVOKED. HSM-bound keys. Device Management Center in Company Admin.",
    specRef: "§11.1",
    status: "live",
  },
  {
    name: "Loom Hash Chain (Immutable Audit)",
    category: "Security",
    icon: BookOpen,
    description: "SHA-256 chained audit log. Every irreversible action + every Governor decision appended. Externally verifiable via GET /v1/loom/verify. 0 reorgs. Court-admissible evidence packages on demand.",
    specRef: "§3.5, §3.2 (Points 13-14)",
    status: "live",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
export const CAPABILITY_SUMMARY = {
  total: CAPABILITIES.length,
  live: CAPABILITIES.filter(c => c.status === "live").length,
  configured: CAPABILITIES.filter(c => c.status === "configured").length,
  planned: CAPABILITIES.filter(c => c.status === "planned").length,
  categories: CAPABILITY_CATEGORIES.length,
};

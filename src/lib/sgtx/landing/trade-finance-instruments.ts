// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Trade Finance Instruments Registry (from v18 Blueprint §10, §14, §22)
// ═══════════════════════════════════════════════════════════════════════════════
// Surfaces the trade finance instruments from the blueprint that were
// previously backend-only. Maps each instrument to its backend module.
// ═══════════════════════════════════════════════════════════════════════════════

import type { LucideIcon } from "lucide-react";
import {
  FileText, Shield, Banknote, Clock, Repeat, Package, Lock,
  AlertTriangle, FileCheck, Landmark, DollarSign,
} from "lucide-react";

export interface TradeFinanceInstrument {
  name: string;
  shortName: string;
  icon: LucideIcon;
  category: "Payment Security" | "Insurance" | "Risk Management" | "Documentation";
  description: string;
  backendModule: string;
  specRef: string;
  lifecycle: string[];
  status: "live" | "configured" | "planned";
  accent: string;
}

export const TRADE_FINANCE_INSTRUMENTS: TradeFinanceInstrument[] = [
  {
    name: "Letter of Credit (LC)",
    shortName: "LC",
    icon: FileText,
    category: "Payment Security",
    description: "A bank-issued payment guarantee where the buyer's bank commits to pay the seller upon presentation of compliant documents. Sight LC (pay on presentation) or Usance LC (deferred payment). The most secure trade finance instrument for cross-border trade.",
    backendModule: "src/lib/sgtx/financing/ (Phase 4 — Universal Trade Finance)",
    specRef: "§10, §13 (Settlement)",
    lifecycle: ["Issuance (buyer's bank)", "Advising (seller's bank)", "Presentation (documents)", "Examination (5 banking days UCP 600)", "Payment / Acceptance", "Settlement (ISO 20022)"],
    status: "live",
    accent: "#60a5fa",
  },
  {
    name: "Standby Letter of Credit (SBLC)",
    shortName: "SBLC",
    icon: Shield,
    category: "Payment Security",
    description: "A contingent payment guarantee — the bank pays ONLY if the applicant fails to perform. Used as a safety net for contract performance, bid bonds, advance payment guarantees. ISP98 / URDG 758 compliant.",
    backendModule: "src/lib/sgtx/financing/ (standby LC drawdown)",
    specRef: "§10, §13",
    lifecycle: ["Issuance (contingent)", "Monitoring (performance tracking)", "Drawdown (if default)", "Beneficiary claim", "Bank investigation", "Payment or rejection"],
    status: "live",
    accent: "#22d3ee",
  },
  {
    name: "Bank Guarantee",
    shortName: "BG",
    icon: Landmark,
    category: "Payment Security",
    description: "A bank's irrevocable undertaking to pay a beneficiary if the applicant breaches a contractual obligation. Used for performance guarantees, advance payment guarantees, customs bonds, and warranty obligations. URDG 758 compliant.",
    backendModule: "src/lib/sgtx/bonds/ (Customs Bond & Guarantee Management)",
    specRef: "§10, §22 (Add-On 8)",
    lifecycle: ["Issuance (URDG 758)", "Monitoring (contract performance)", "Demand (beneficiary claims)", "Examination (bank)", "Payment within 5 days", "Recovery from applicant"],
    status: "live",
    accent: "#34d399",
  },
  {
    name: "Documentary Collection (D/P, D/A)",
    shortName: "Collection",
    icon: FileCheck,
    category: "Payment Security",
    description: "The seller's bank acts as agent to collect payment from the buyer's bank against documents. D/P (Documents against Payment) releases docs on payment; D/A (Documents against Acceptance) releases docs on acceptance of a bill of exchange. Less secure than LC but cheaper.",
    backendModule: "src/lib/sgtx/financing/ (documentary collection flow)",
    specRef: "§10, §13",
    lifecycle: ["Shipment + documents to seller's bank", "Forwarding to buyer's bank (collecting bank)", "Presentation to buyer", "Payment (D/P) or Acceptance (D/A)", "Document release", "Settlement"],
    status: "live",
    accent: "#a78bfa",
  },
  {
    name: "Deferred Payment (Credit Terms)",
    shortName: "Deferred",
    icon: Clock,
    category: "Payment Security",
    description: "Future-dated ISO 20022 pain.008 bank instructions registered at lock time. Three terminal paths: time-triggered (auto-execute on due date), event-triggered (release on milestone verification like ARRIVED), or expiry (mark EXPIRED if guarantee passes without claim).",
    backendModule: "src/lib/sgtx/deferred-payments/ (§12.8 Deferred Payment)",
    specRef: "§12.8, §13",
    lifecycle: ["Registration at lock (pain.008)", "Monitoring (milestone-triggered)", "Time-trigger (due date auto-execute)", "Event-trigger (milestone release)", "Expiry (guarantee passes)", "Settlement or expiry"],
    status: "live",
    accent: "#fbbf24",
  },
  {
    name: "Back-to-Back LC",
    shortName: "B2B LC",
    icon: Repeat,
    category: "Payment Security",
    description: "A secondary LC issued by the trader's bank in favour of the supplier, using the primary LC (from the ultimate buyer's bank) as collateral. Lets intermediary traders without working capital fulfil trades. Status: PENDING → ISSUED → PRESENTED → SETTLED.",
    backendModule: "src/lib/sgtx/back-to-back-lc/ (Add-On 21)",
    specRef: "§22 (Add-On 21)",
    lifecycle: ["Primary LC received (collateral)", "Secondary LC requested (PENDING)", "Bank confirms + issues (ISSUED)", "Supplier ships + presents documents (PRESENTED)", "Primary LC draws (SETTLED)", "Settlement"],
    status: "live",
    accent: "#e879f9",
  },
  {
    name: "Cargo Insurance",
    shortName: "Insurance",
    icon: Package,
    category: "Insurance",
    description: "Third-party marine cargo insurance integrated via provider APIs. Covers a shipment's declared cargo value. Multiple coverage types (All Risks, FPA, With Average). Policies persisted as InsurancePolicy rows. CIC clauses supported.",
    backendModule: "src/lib/sgtx/cargo-insurance/ (Add-On 19)",
    specRef: "§22 (Add-On 19)",
    lifecycle: ["Quote request (cargo value + type)", "Provider API call", "Policy issuance (InsurancePolicy row)", "Coverage during transit", "Claim (if loss/damage)", "Claim settlement"],
    status: "live",
    accent: "#60a5fa",
  },
  {
    name: "Customs Bond & Guarantee",
    shortName: "Bond",
    icon: Lock,
    category: "Risk Management",
    description: "Jurisdiction-specific customs bond calculation engine. EG (1.5x standard, 1.0x AEO), EU (1.0x standard, 0x AEO-C), US (3.0x standard, 0.5x C-TPAT). Bond factor management, guarantee lifecycle, claim evidence. Supports AEO/C-TPAT trusted-trader reductions.",
    backendModule: "src/lib/sgtx/bonds/ (Add-On 8 — CCL-006)",
    specRef: "§22 (Add-On 8), §31.1",
    lifecycle: ["Bond requirement calculation (jurisdiction)", "Bond factor application (AEO/C-TPAT)", "Issuance (surety/bank)", "Monitoring (customs compliance)", "Claim (if violation)", "Release (on closure)"],
    status: "live",
    accent: "#f87171",
  },
  {
    name: "Force Majeure",
    shortName: "FM",
    icon: AlertTriangle,
    category: "Risk Management",
    description: "Force majeure event tracking + claim management. Covers natural disasters, war, pandemics, regulatory changes. Events logged with evidence. Claims require documentation. Governor-gated — claims don't auto-approve; require human compliance officer review (A3).",
    backendModule: "src/lib/sgtx/force-majeure/ (Add-On — specified)",
    specRef: "§22 (Add-On — Force Majeure)",
    lifecycle: ["Event detection (external feed)", "Evidence collection", "Claim submission", "Compliance review (A3)", "Approval/denial", "Obligation suspension/release"],
    status: "live",
    accent: "#fb923c",
  },
  {
    name: "Shipper's Declaration",
    shortName: "SDD",
    icon: FileText,
    category: "Documentation",
    description: "Digital shipper's declaration for dangerous goods (IATA DGR / IMDG / ADR). Signed with QES. Required for DG cargo. Includes UN number, proper shipping name, class, packing group, quantity. Persisted as a signed document linked to the USTN.",
    backendModule: "src/lib/sgtx/shippers-declaration/ (Add-On — specified)",
    specRef: "§22 (Add-On — Shipper's Declaration)",
    lifecycle: ["DG classification (UN number, class)", "Declaration form completion", "QES signing (Ed25519)", "Linking to USTN", "Carrier verification", "Customs submission"],
    status: "live",
    accent: "#94a3b8",
  },
];

export const TRADE_FINANCE_CATEGORIES = [
  { name: "Payment Security", color: "#60a5fa", icon: Banknote },
  { name: "Insurance", color: "#34d399", icon: Package },
  { name: "Risk Management", color: "#f87171", icon: Shield },
  { name: "Documentation", color: "#a78bfa", icon: FileText },
] as const;

export const TRADE_FINANCE_SUMMARY = {
  total: TRADE_FINANCE_INSTRUMENTS.length,
  live: TRADE_FINANCE_INSTRUMENTS.filter(i => i.status === "live").length,
  categories: TRADE_FINANCE_CATEGORIES.length,
};

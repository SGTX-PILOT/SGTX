// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Developer Reference Data (Blueprint §17 Data Model + §18 API Index)
// ═══════════════════════════════════════════════════════════════════════════════

import type { LucideIcon } from "lucide-react";
import { Database, Server, GitBranch, Users, FileText, DollarSign, Truck, ShieldCheck, Brain, Globe2, Layers } from "lucide-react";

export interface ModelDomain {
  name: string;
  icon: LucideIcon;
  modelCount: number;
  keyModels: string[];
  color: string;
}

export const MODEL_DOMAINS: ModelDomain[] = [
  { name: "Identity & Tenancy", icon: Users, modelCount: 24, keyModels: ["Tenant", "Employee", "TenantInvite", "DeviceRegistry", "SessionRiskScore"], color: "#60a5fa" },
  { name: "Trade & Contracts", icon: FileText, modelCount: 42, keyModels: ["Trade", "BuyerSubmission", "TradeContract", "TradeDraft", "TradeMessage"], color: "#22d3ee" },
  { name: "Financing", icon: DollarSign, modelCount: 38, keyModels: ["FinancingRequest", "FinancingBid", "FinancingAgreement", "FinancingPreClearanceRequest", "DeFiPosition"], color: "#34d399" },
  { name: "Physical Execution", icon: Truck, modelCount: 56, keyModels: ["Shipment", "TradeContainer", "LabTest", "QcInspection", "CustomsDeclaration"], color: "#fbbf24" },
  { name: "Settlement & Payment", icon: DollarSign, modelCount: 28, keyModels: ["Invoice", "PaymentAttempt", "FeeLock", "SettlementInstruction", "BankMandate"], color: "#a78bfa" },
  { name: "Documents & Evidence", icon: FileText, modelCount: 22, keyModels: ["Document", "DocumentRequirement", "EvidencePackage", "LoomEntry", "TimelineEvent"], color: "#e879f9" },
  { name: "Governance & Security", icon: ShieldCheck, modelCount: 31, keyModels: ["GovernorDecision", "ConstitutionalAmendment", "AuditLog", "ApiKey", "SecurityIncident"], color: "#f87171" },
  { name: "AI & Analytics", icon: Brain, modelCount: 19, keyModels: ["AiInferenceRecord", "AiAgentRegistry", "RiskScore", "AnomalyDetection", "TrustScore"], color: "#fb923c" },
  { name: "Network & Jurisdiction", icon: Globe2, modelCount: 23, keyModels: ["Jurisdiction", "TradeCorridor", "Port", "ShippingLine", "ServiceProvider"], color: "#94a3b8" },
  { name: "Add-Ons & Integrations", icon: Layers, modelCount: 38, keyModels: ["CargoInsurance", "CustomsBond", "ForceMajeureEvent", "CurrencyHedge", "TradeMemory"], color: "#22d3ee" },
  { name: "DCSA & IoT", icon: Server, modelCount: 28, keyModels: ["DcsaIoTReading", "DcsaGateMove", "DcsaLoadListBayPlan", "VesselSchedule", "TerminalEvent"], color: "#60a5fa" },
  { name: "Other / System", icon: Database, modelCount: 54, keyModels: ["Activity", "InboxItem", "Dispute", "ServiceQuotation", "UstnCounter"], color: "#94a3b8" },
];

export const TOTAL_MODELS = 403;

export interface ApiCategory {
  name: string;
  icon: LucideIcon;
  routeCount: number;
  keyRoutes: string[];
  color: string;
  publicAccess: boolean;
}

export const API_CATEGORIES: ApiCategory[] = [
  { name: "Payments & Settlement", icon: DollarSign, routeCount: 85, keyRoutes: ["/api/sgtx/payments/summary", "/api/sgtx/payments/country/:cc", "/api/sgtx/payments/finance-checklist/:cc", "/api/sgtx/payments/route", "/api/sgtx/settlement/*"], color: "#34d399", publicAccess: true },
  { name: "Finance & Trade Finance", icon: DollarSign, routeCount: 85, keyRoutes: ["/api/sgtx/financing/*", "/api/sgtx/back-to-back-lc/*", "/api/sgtx/bonds/*", "/api/sgtx/cargo-insurance/*", "/api/sgtx/deferred-payments/*"], color: "#60a5fa", publicAccess: false },
  { name: "Compliance & Regulatory", icon: ShieldCheck, routeCount: 65, keyRoutes: ["/api/sgtx/compliance-calendar/*", "/api/sgtx/fta/*", "/api/sgtx/valuation/*", "/api/sgtx/cold-chain/*", "/api/sgtx/inspection/*"], color: "#f87171", publicAccess: false },
  { name: "Transport & Logistics", icon: Truck, routeCount: 56, keyRoutes: ["/api/sgtx/demurrage/*", "/api/sgtx/terminal/*", "/api/sgtx/shipping-lines", "/api/sgtx/port", "/api/sgtx/corridor"], color: "#fbbf24", publicAccess: true },
  { name: "Government & Customs", icon: Globe2, routeCount: 53, keyRoutes: ["/api/sgtx/gov-sandbox/*", "/api/sgtx/customs-gateway/*", "/api/sgtx/governor/*", "/api/sgtx/ustn/*"], color: "#a78bfa", publicAccess: false },
  { name: "Admin & Governance", icon: ShieldCheck, routeCount: 36, keyRoutes: ["/api/sgtx/admin/control-panel", "/api/sgtx/admin/metrics", "/api/sgtx/admin/config/*", "/api/sgtx/admin/tenant/*"], color: "#e879f9", publicAccess: true },
  { name: "AI & Intelligence", icon: Brain, routeCount: 36, keyRoutes: ["/api/sgtx/ai/hs-code", "/api/sgtx/agri-forecast/*", "/api/sgtx/agmarket/*", "/api/sgtx/currency-risk/*"], color: "#fb923c", publicAccess: true },
  { name: "Constitutional & Loom", icon: GitBranch, routeCount: 34, keyRoutes: ["/api/sgtx/governor/verify-loom", "/api/sgtx/trust-passport/verify", "/api/sgtx/release/*", "/api/sgtx/onboarding/*"], color: "#22d3ee", publicAccess: true },
  { name: "Identity & Access", icon: Users, routeCount: 28, keyRoutes: ["/api/sgtx/gtid/resolve", "/api/sgtx/gtid/autocomplete", "/api/sgtx/ustn/resolve", "/api/sgtx/tenants", "/api/sgtx/banks"], color: "#60a5fa", publicAccess: true },
  { name: "Add-Ons (28 modules)", icon: Layers, routeCount: 28, keyRoutes: ["/api/sgtx/payment-guarantee/*", "/api/sgtx/force-majeure/*", "/api/sgtx/shippers-declaration/*", "/api/sgtx/security/*"], color: "#94a3b8", publicAccess: true },
];

export const TOTAL_API_ROUTES = 1796;

export const DEV_REF_SUMMARY = {
  totalModels: TOTAL_MODELS,
  totalApiRoutes: TOTAL_API_ROUTES,
  modelDomains: MODEL_DOMAINS.length,
  apiCategories: API_CATEGORIES.length,
  publicRoutes: API_CATEGORIES.filter(c => c.publicAccess).length,
};

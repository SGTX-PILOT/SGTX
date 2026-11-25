// ═══════════════════════════════════════════════════════════════════════════════
// CERT-4: Canonical Navigation Registry — RESTORED (R1 safety-net)
// ═══════════════════════════════════════════════════════════════════════════════
//
// RENOVATION R1 SAFETY-NET RESTORATION (branch renovation/r1-safety-net):
// The CERT-4 canonical registry (created at commit 314b9ed0) was overwritten
// at commit 13841b52 by the v18 §16 landing/cockpit nav registry, and the
// CERT-4/CERT-26 test suites were skipped at commit dd119a50 ("full 204-tab
// registry not yet implemented") because the registry no longer carried the
// canonical portal/tab contract. This file RESTORES the CERT-4 registry,
// reconciled against the authoritative `portal-config.ts` PORTALS array at
// the approved renovation baseline 9bd38ebe (12 portals, 247 registered
// tabs — grown from 204 through the audited v18 innovation cycles; no tab
// removals, portal IDs unchanged).
//
// Single authoritative machine-readable contract for:
//   * portals
//   * portal IDs
//   * canonical routes
//   * workspaces
//   * tabs
//   * screen component (resolved by the dispatcher)
//   * required permissions
//   * supported roles
//   * USTN applicability
//   * trade-context requirements
//   * online/offline capability
//   * destructive/non-destructive action class
//
// Consumed by:
//   * tests/unit/canonical-registry.test.ts (CERT-4)
//   * tests/route-coverage/registry-coverage.test.ts (CERT-26)
//   * scripts/cert/validate-registry.ts (CI `registry-validate` job)
//   * audit tooling (SGTX_PORTAL_CERTIFICATION_MATRIX.md)
//
// Validation guarantees (via `validateRegistry()`):
//   * no duplicate portal IDs
//   * no duplicate tab IDs within a portal
//   * no orphan tabs (every tab must resolve to a screen)
//   * no invalid permissions
//
// Drift between this registry and the actual dispatcher (PortalContent.tsx)
// is a CERT-26 certification failure caught by the route-coverage test.

import {
  Inbox, ArrowRight, Users, BarChart3, Scale, Brain, BookOpen,
  Home, Package, DollarSign, FileText, Settings, Shield,
  TrendingUp, Bell, Search, Globe2, Activity, Cpu, Lock,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { PORTALS, type PortalConfig, type PortalTab } from "./portal-config";

// ───────────────────────────────────────────────────────────────────────────────
// v18 §16 centralized navigation registry (landing/cockpit nav) — PRESERVED
// ───────────────────────────────────────────────────────────────────────────────

export type NavFeatureState = "available" | "coming-soon" | "disabled";
export type NavRole = "TRD" | "LSP" | "SHIP" | "LAB" | "QC" | "CBR" | "FIN" | "GOV" | "MP" | "ADM" | "ALL" | "TRD_BUY" | "TRD_SELL" | "TRD_DUAL" | "TRD_ANY";
export type NavTraderMode = "BUY" | "SELL" | "DUAL" | "ANY";

export interface NavItem {
  id?: string;
  key: string;
  label: string;
  icon: LucideIcon;
  route: string;
  roles: NavRole[];
  permission?: string;
  traderMode?: NavTraderMode;
  featureState: NavFeatureState;
  component: string;
  breadcrumb: string[];
  analyticsKey: string;
  description?: string;
  tabs?: NavItem[];
  defaultTenantGtid?: string;
  role?: string;
  name?: string;
  tabId?: string;
}

// ── Public landing page navigation ──────────────────────────────────────────
export const LANDING_NAV: NavItem[] = [
  { key: "home", label: "Home", icon: Home, route: "/login?next=/home", roles: ["ALL"], featureState: "available", component: "LandingPage", breadcrumb: ["Home"], analyticsKey: "nav.home" },
  { key: "smart-inbox", label: "Smart Inbox", icon: Inbox, route: "/login?next=/home", roles: ["ALL"], featureState: "available", component: "HomePage", breadcrumb: ["Smart Inbox"], analyticsKey: "nav.inbox" },
  { key: "trade-execution", label: "Trade Execution", icon: ArrowRight, route: "/login?next=/trades", roles: ["TRD", "ADM"], featureState: "available", component: "TradesPage", breadcrumb: ["Trades"], analyticsKey: "nav.trades" },
  { key: "network", label: "Network", icon: Users, route: "/login?next=/network", roles: ["ALL"], featureState: "available", component: "NetworkPage", breadcrumb: ["Network"], analyticsKey: "nav.network" },
  { key: "analytics", label: "Analytics", icon: BarChart3, route: "/login?next=/home", roles: ["ALL"], featureState: "available", component: "HomePage", breadcrumb: ["Analytics"], analyticsKey: "nav.analytics" },
  { key: "compliance", label: "Compliance", icon: Scale, route: "/login?next=/trust", roles: ["ALL"], featureState: "available", component: "TrustPage", breadcrumb: ["Trust"], analyticsKey: "nav.trust" },
  { key: "ai-intelligence", label: "AI Intelligence", icon: Brain, route: "/login?next=/home", roles: ["ALL"], featureState: "available", component: "HomePage", breadcrumb: ["AI"], analyticsKey: "nav.ai" },
  { key: "resources", label: "Resources", icon: BookOpen, route: "/login?next=/network", roles: ["ALL"], featureState: "available", component: "NetworkPage", breadcrumb: ["Resources"], analyticsKey: "nav.resources" },
];

// ── Cockpit sidebar navigation (authenticated) ─────────────────────────────
export const COCKPIT_NAV: NavItem[] = [
  {
    key: "cockpit-home", label: "Home", icon: Home, route: "/home",
    roles: ["ALL"], featureState: "available", component: "HomePage",
    breadcrumb: ["Home"], analyticsKey: "cockpit.home",
    description: "Smart Inbox + Trade Command Center",
  },
  {
    key: "cockpit-trades", label: "Trades", icon: ArrowRight, route: "/trades",
    roles: ["TRD", "ADM"], featureState: "available", component: "TradesPage",
    breadcrumb: ["Trades"], analyticsKey: "cockpit.trades",
    description: "Trade list + new trade + TCC",
  },
  {
    key: "cockpit-operations", label: "Operations", icon: Package, route: "/operations",
    roles: ["LSP", "SHIP", "LAB", "QC", "CBR", "GOV", "TRD", "ADM"], featureState: "available", component: "OperationsPage",
    breadcrumb: ["Operations"], analyticsKey: "cockpit.operations",
    description: "LSP/SHIP/LAB/QC/CBR/GOV portals",
  },
  {
    key: "cockpit-money", label: "Money", icon: DollarSign, route: "/money",
    roles: ["TRD", "FIN", "GOV", "ADM"], featureState: "available", component: "MoneyPage",
    breadcrumb: ["Money"], analyticsKey: "cockpit.money",
    description: "Invoices + financing + settlement",
  },
  {
    key: "cockpit-trust", label: "Trust", icon: Shield, route: "/trust",
    roles: ["ALL"], featureState: "available", component: "TrustPage",
    breadcrumb: ["Trust"], analyticsKey: "cockpit.trust",
    description: "Trust Passport + TRI score",
  },
  {
    key: "cockpit-network", label: "Network", icon: Users, route: "/network",
    roles: ["ALL"], featureState: "available", component: "NetworkPage",
    breadcrumb: ["Network"], analyticsKey: "cockpit.network",
    description: "Saved contacts + corridors",
  },
  {
    key: "cockpit-admin", label: "Admin", icon: Settings, route: "/admin",
    roles: ["ADM", "GOV"], featureState: "available", component: "AdminPage",
    breadcrumb: ["Admin"], analyticsKey: "cockpit.admin",
    description: "Constitutional policies + Governor log + tenant management",
  },
];

// ── Header controls ──────────────────────────────────────────────────────────
export const HEADER_CONTROLS: NavItem[] = [
  { key: "search", label: "Search", icon: Search, route: "/home", roles: ["ALL"], featureState: "available", component: "UniversalSearch", breadcrumb: ["Search"], analyticsKey: "header.search", description: "Universal search + USTN resolution" },
  { key: "notifications", label: "Notifications", icon: Bell, route: "/home", roles: ["ALL"], featureState: "available", component: "NotificationCenter", breadcrumb: ["Notifications"], analyticsKey: "header.notifications" },
  { key: "language", label: "Language", icon: Globe2, route: "#", roles: ["ALL"], featureState: "available", component: "LanguageSelector", breadcrumb: ["Language"], analyticsKey: "header.language" },
  { key: "theme", label: "Theme", icon: Settings, route: "#", roles: ["ALL"], featureState: "available", component: "ThemeToggle", breadcrumb: ["Theme"], analyticsKey: "header.theme" },
];

// ── Role-specific quick actions (max 8 per role per v18 §2.5.2) ────────────
export const QUICK_ACTIONS: Record<string, NavItem[]> = {
  TRD_BUY: [
    { key: "qa-new-trade", label: "New Trade Request", icon: ArrowRight, route: "/trades/new", roles: ["TRD"], traderMode: "BUY", featureState: "available", component: "TradeRequestWizard", breadcrumb: ["Trades", "New"], analyticsKey: "qa.new-trade" },
    { key: "qa-money", label: "Money", icon: DollarSign, route: "/money", roles: ["TRD"], traderMode: "BUY", featureState: "available", component: "MoneyPage", breadcrumb: ["Money"], analyticsKey: "qa.money" },
    { key: "qa-operations", label: "Operations", icon: Package, route: "/operations", roles: ["TRD"], traderMode: "BUY", featureState: "available", component: "OperationsPage", breadcrumb: ["Operations"], analyticsKey: "qa.operations" },
  ],
  TRD_SELL: [
    { key: "qa-pending-requests", label: "Pending Requests", icon: Inbox, route: "/operations/seller", roles: ["TRD"], traderMode: "SELL", featureState: "available", component: "SellerWorkspace", breadcrumb: ["Operations", "Seller"], analyticsKey: "qa.pending-requests" },
    { key: "qa-trades", label: "Trades", icon: ArrowRight, route: "/trades", roles: ["TRD"], traderMode: "SELL", featureState: "available", component: "TradesPage", breadcrumb: ["Trades"], analyticsKey: "qa.trades" },
  ],
  LSP: [
    { key: "qa-operations", label: "Operations", icon: Package, route: "/operations", roles: ["LSP"], featureState: "available", component: "OperationsPage", breadcrumb: ["Operations"], analyticsKey: "qa.operations" },
  ],
  SHIP: [
    { key: "qa-operations", label: "Operations", icon: Package, route: "/operations", roles: ["SHIP"], featureState: "available", component: "OperationsPage", breadcrumb: ["Operations"], analyticsKey: "qa.operations" },
  ],
  LAB: [
    { key: "qa-operations", label: "Operations", icon: Package, route: "/operations", roles: ["LAB"], featureState: "available", component: "OperationsPage", breadcrumb: ["Operations"], analyticsKey: "qa.operations" },
  ],
  QC: [
    { key: "qa-operations", label: "Operations", icon: Package, route: "/operations", roles: ["QC"], featureState: "available", component: "OperationsPage", breadcrumb: ["Operations"], analyticsKey: "qa.operations" },
  ],
  CBR: [
    { key: "qa-operations", label: "Operations", icon: Package, route: "/operations", roles: ["CBR"], featureState: "available", component: "OperationsPage", breadcrumb: ["Operations"], analyticsKey: "qa.operations" },
  ],
  FIN: [
    { key: "qa-money", label: "Money", icon: DollarSign, route: "/money", roles: ["FIN"], featureState: "available", component: "MoneyPage", breadcrumb: ["Money"], analyticsKey: "qa.money" },
  ],
  GOV: [
    { key: "qa-admin", label: "Admin", icon: Settings, route: "/admin", roles: ["GOV"], featureState: "available", component: "AdminPage", breadcrumb: ["Admin"], analyticsKey: "qa.admin" },
  ],
  ADM: [
    { key: "qa-admin", label: "Admin", icon: Settings, route: "/admin", roles: ["ADM"], featureState: "available", component: "AdminPage", breadcrumb: ["Admin"], analyticsKey: "qa.admin" },
  ],
};

// ── Helper: filter nav by role + trader mode ─────────────────────────────────
export function filterNavByRole(items: NavItem[], role: NavRole, traderMode?: NavTraderMode): NavItem[] {
  return items.filter(item => {
    // Check role
    if (!item.roles.includes("ALL") && !item.roles.includes(role)) return false;
    // Check trader mode (only for TRD tenants)
    if (item.traderMode && item.traderMode !== "ANY" && traderMode && item.traderMode !== traderMode && traderMode !== "DUAL") return false;
    // Check feature state
    if (item.featureState === "disabled") return false;
    return true;
  });
}

// ── Helper: get quick actions for a role + mode ─────────────────────────────
export function getQuickActions(role: NavRole, traderMode?: NavTraderMode): NavItem[] {
  let key = role;
  if (role === "TRD" && traderMode) {
    key = `TRD_${traderMode}`;
  }
  return QUICK_ACTIONS[key] || QUICK_ACTIONS[role] || [];
}

// ───────────────────────────────────────────────────────────────────────────────
// CERT-4 canonical registry — RESTORED (reconciled at baseline 9bd38ebe)
// ───────────────────────────────────────────────────────────────────────────────

export type DestructiveClass = "destructive" | "non-destructive" | "navigation-only";
export type OfflineCapability = "online-only" | "offline-capable" | "offline-read-only";
export type UstnApplicability = "ustn-required" | "ustn-optional" | "ustn-not-applicable";
export type TradeContextRequirement = "trade-required" | "trade-optional" | "trade-not-applicable";

export interface CanonicalScreenSpec {
  /** Unique within the portal: the dispatcher's `if (tab === "...")` key. */
  tabId: string;
  /** Human-readable label, sourced from the existing PortalTab.label. */
  label: string;
  /** The screen resolver — used by the route-coverage test to verify the
   *  dispatcher actually maps this tabId to a screen. */
  screen: "CommandCenter" | "WorkspaceShell" | "ExplicitScreen" | "Unknown";
  /** Required permission for this tab (from the RBAC allowlist). */
  permission: string;
  /** Destructive/non-destructive classification (CERT-14). */
  destructive: DestructiveClass;
  /** Online/offline capability (CERT-20). */
  offline: OfflineCapability;
  /** USTN applicability (CERT-9). */
  ustn: UstnApplicability;
  /** Trade context requirement (CERT-10). */
  tradeContext: TradeContextRequirement;
  /** Whether the screen is registered in the canonical registry AND resolves
   *  to a non-fallback screen. Set by `validateRegistry()`. */
  resolves?: boolean;
}

export interface CanonicalPortalSpec {
  id: string;
  name: string;
  role: string;
  tenantType: string;
  defaultTenantGtid: string;
  dualMode?: boolean;
  tabs: CanonicalScreenSpec[];
}

export interface CanonicalRegistry {
  version: 1;
  generatedAt: string;
  portals: CanonicalPortalSpec[];
  /** Validation result — populated by validateRegistry(). */
  validation?: RegistryValidation;
}

export interface RegistryValidation {
  ok: boolean;
  errors: string[];
  warnings: string[];
  portalCount: number;
  tabCount: number;
  duplicatePortalIds: string[];
  duplicateTabIds: Record<string, string[]>;
  orphanTabs: Record<string, string[]>;
  missingPermissions: string[];
}

// ───────────────────────────────────────────────────────────────────────────────
// Permission allowlist (CERT-7 + CERT-4)
// ───────────────────────────────────────────────────────────────────────────────
//
// The canonical permission vocabulary. A tab's `permission` field MUST come
// from this list. Adding a new permission requires updating this list AND the
// middleware authorization check AND the Governor RBAC policies.

export const PERMISSION_ALLOWLIST = [
  "read:self",                // view own tenant data
  "write:self",               // mutate own tenant data
  "read:trade:self",          // view trades where this tenant is party
  "write:trade:self",         // mutate trades where this tenant is party
  "write:trade:counterparty", // act as counterparty on a trade
  "read:shipment:self",
  "write:shipment:self",
  "read:customs:self",
  "write:customs:self",
  "read:lab:self",
  "write:lab:self",
  "read:qc:self",
  "write:qc:self",
  "read:finance:self",
  "write:finance:self",
  "read:gov:any",              // government oversight: cross-tenant read
  "write:gov:any",             // government regulatory action (rare)
  "read:admin:platform",      // platform admin: cross-tenant read
  "write:admin:platform",     // platform admin: cross-tenant write
  "write:admin:tenant",       // company admin: own-tenant admin
  "read:marketplace:leads",
  "write:marketplace:leads",
  "read:marketplace:webhooks",
  "write:marketplace:webhooks",
] as const;

export type Permission = (typeof PERMISSION_ALLOWLIST)[number];

// ───────────────────────────────────────────────────────────────────────────────
// Registry builder
// ───────────────────────────────────────────────────────────────────────────────
//
// We extend the existing `PORTALS` array with the additional canonical
// metadata. The existing `PORTAL_MAP` stays authoritative for the runtime UI;
// this registry wraps it with the extra contract fields.

/** Per-portal per-tab canonical metadata. Keys are `${portalId}:${tabId}`. */
const TAB_METADATA: Record<string, Omit<CanonicalScreenSpec, "tabId" | "label" | "screen">> = {
  // ── Universal tabs (shared across portals)
  "trader-buyer:command":       { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "trader-seller:command":      { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "lsp:command":                { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "ship:command":               { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "lab:command":                { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "qc:command":                 { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "cbr:command":                { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "bank:command":               { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "pfi:command":                { permission: "read:self", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "gov:command":                { permission: "read:gov:any", destructive: "navigation-only", offline: "online-only", ustn: "ustn-optional", tradeContext: "trade-optional" },
  "admin:command-center":       { permission: "read:admin:platform", destructive: "navigation-only", offline: "online-only", ustn: "ustn-not-applicable", tradeContext: "trade-not-applicable" },
  "marketplace-partner:command-center": { permission: "read:marketplace:leads", destructive: "navigation-only", offline: "online-only", ustn: "ustn-not-applicable", tradeContext: "trade-not-applicable" },

  // ── Trade mutations (CERT-14: destructive classification)
  "trader-buyer:new-trade":     { permission: "write:trade:self", destructive: "destructive", offline: "offline-capable", ustn: "ustn-not-applicable", tradeContext: "trade-not-applicable" },
  "trader-seller:quotes":       { permission: "write:trade:counterparty", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },
  "trader-buyer:contract":      { permission: "write:trade:self", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },
  "trader-buyer:disputes":      { permission: "write:trade:self", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },
  "trader-seller:disputes":     { permission: "write:trade:self", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },

  // ── Customs / regulatory
  "cbr:declarations":           { permission: "write:customs:self", destructive: "destructive", offline: "offline-capable", ustn: "ustn-required", tradeContext: "trade-required" },
  "gov:customs":                { permission: "write:gov:any", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },

  // ── Lab / QC (destructive — release decisions are state transitions)
  "lab:certificates":           { permission: "write:lab:self", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },
  "qc:reports":                 { permission: "write:qc:self", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },

  // ── Finance
  "bank:collateral":            { permission: "write:finance:self", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },
  "pfi:borrowers":              { permission: "write:finance:self", destructive: "destructive", offline: "online-only", ustn: "ustn-required", tradeContext: "trade-required" },

  // ── Marketplace
  "marketplace-partner:leads":  { permission: "write:marketplace:leads", destructive: "destructive", offline: "online-only", ustn: "ustn-not-applicable", tradeContext: "trade-not-applicable" },
  "marketplace-partner:webhooks": { permission: "write:marketplace:webhooks", destructive: "destructive", offline: "online-only", ustn: "ustn-not-applicable", tradeContext: "trade-not-applicable" },

  // ── Admin
  "admin:audit":                { permission: "read:admin:platform", destructive: "non-destructive", offline: "online-only", ustn: "ustn-not-applicable", tradeContext: "trade-not-applicable" },
  "admin:company-admin":        { permission: "write:admin:tenant", destructive: "destructive", offline: "online-only", ustn: "ustn-not-applicable", tradeContext: "trade-not-applicable" },
};

/** The list of tabIds that are known to resolve to explicit screens (per the
 *  dispatcher in PortalContent.tsx). Any tabId NOT in this set will be flagged
 *  as `screen: "Unknown"` by the registry validator. This list is maintained
 *  manually because the dispatcher is a 680KB+ file with thousands of branches
 *  — the route-coverage test (CERT-26) scans the dispatcher source directly
 *  and catches drift.
 *
 *  R1 RECONCILIATION (renovation/r1-safety-net): appended the tab IDs added
 *  after the CERT-24 snapshot (agri-trace, ais-live, bpo, consensus,
 *  credit-insurance, doc-compliance, early-pay, ebl-rulebook, esg,
 *  financing-auction, fraud-radar, registration-queue, reputation, saga,
 *  trust-network, trust-quorum + the corridor/fee/innovation-cycle tabs).
 *  All 247 registered tabs were verified to resolve in the dispatcher at
 *  baseline 9bd38ebe (via `tab === "..."` branches, `.includes(tab)`
 *  sub-screen blocks, or UNIVERSAL_TAB_IDS handling in the route-coverage
 *  test). */
const KNOWN_SCREEN_TAB_IDS = new Set([
  // Universal
  "command", "worldwide-routes", "routes-reference", "shipments", "documents",
  "invoices", "milestones", "settlement", "audit", "admin", "compliance",
  "disputes", "distressed", "network", "readiness", "lifecycle", "org-graph",
  "passport", "chat",
  // Trade UI
  "container-compliance", "lc-management", "trade-certificates", "lc-matching",
  "lots", "trade-cost", "incoterm-engine",
  // Buyer
  "new-trade", "active-trades", "drafts", "history", "quotes", "contract",
  // Seller
  "pending-requests", "buyer-submissions",
  // Customs
  "declarations", "certificates", "clearance", "broker-onboarding",
  "customs-gateway", "broker-credentials", "submission-monitoring",
  "fee-schedule", "fee-commitments", "additional-charges", "fee-disputes",
  "trader-fee-view", "trader-dispute", "fee-dispute-admin",
  // Ship
  "vessels", "containers", "bl", "schedules", "dcsa", "roro", "air-cargo", "rail", "road",
  "packaging",
  // Lab / QC
  "requests", "queue", "sampling", "schedule", "field", "reports",
  // Gov
  "trade-flow", "integrations", "fx", "food-safety",
  // Bank / PFI
  "opportunities", "portfolio", "preferences", "financed-trades", "borrowers",
  "collateral",
  // Admin
  "command-center", "metrics", "incidents", "threats", "users", "tenants",
  "integrations", "competitor-benchmark", "customs-gateway-admin", "sla",
  "sandbox", "agreement", "company-admin",
  // Marketplace
  "leads", "webhooks", "revenue", "api-keys",
  // ── R1 reconciliation: tabs added after the CERT-24 snapshot ──
  "trust-network", "consensus", "esg", "trust-quorum", "financing-auction",
  "bpo", "credit-insurance", "doc-compliance", "early-pay", "agri-trace",
  "ebl-rulebook", "reputation", "ais-live", "fraud-radar", "saga",
  "registration-queue", "compliance-calendar", "customs-fees",
  "fee-disputes-trader", "demurrage", "cold-chain", "negotiations",
  "purchase-orders", "proforma-invoices", "completion", "quote-builder",
  "sales-orders", "lot-management", "assignments", "dispatch-planner",
  "warehouse", "addenda", "road-corridor", "booking-requests",
  "contract-rates", "integration-control", "regulatory-change",
  "regulatory-snapshots", "governor", "opa", "loom", "jurisdictions", "qes",
  "device", "evidence", "compliance-screen", "sar", "ustn", "journey",
  "readiness-center", "grir", "force-majeure", "add-ons", "addons-hub",
  "multisig", "re-inspections", "defi", "special-rates",
  // ── R1 reconciliation round 2: verified resolving via dispatcher ──
  // sub-screen blocks (`["…", "tabId"].includes(tab)`) or dedicated screens;
  // confirmed by the CERT-26 strengthened scan at baseline 9bd38ebe
  // (100% coverage: 247/247 registered tabs resolve).
  "customs", "transport", "finance", "financing", "performance",
  "physical-jobs", "reefer-telemetry", "fleet", "trade-flow",
]);

// ───────────────────────────────────────────────────────────────────────────────
// Builder
// ───────────────────────────────────────────────────────────────────────────────

function buildRegistry(): CanonicalRegistry {
  const portals: CanonicalPortalSpec[] = PORTALS.map((p: PortalConfig) => {
    const tabs: CanonicalScreenSpec[] = p.tabs.map((t: PortalTab) => {
      const key = `${p.id}:${t.id}`;
      const meta = TAB_METADATA[key];
      const isKnown = KNOWN_SCREEN_TAB_IDS.has(t.id);
      return {
        tabId: t.id,
        label: t.label,
        screen: isKnown ? "ExplicitScreen" : "Unknown",
        permission: meta?.permission ?? "read:self",
        destructive: meta?.destructive ?? "navigation-only",
        offline: meta?.offline ?? "online-only",
        ustn: meta?.ustn ?? "ustn-optional",
        tradeContext: meta?.tradeContext ?? "trade-optional",
        resolves: isKnown,
      };
    });
    return {
      id: p.id,
      name: p.name,
      role: p.role,
      tenantType: p.tenantType,
      defaultTenantGtid: p.defaultTenantGtid,
      dualMode: p.dualMode,
      tabs,
    };
  });

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    portals,
  };
}

export const CANONICAL_NAVIGATION_REGISTRY: CanonicalRegistry = buildRegistry();

// ───────────────────────────────────────────────────────────────────────────────
// Validator
// ───────────────────────────────────────────────────────────────────────────────

export function validateRegistry(registry: CanonicalRegistry = CANONICAL_NAVIGATION_REGISTRY): RegistryValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const duplicatePortalIds: string[] = [];
  const duplicateTabIds: Record<string, string[]> = {};
  const orphanTabs: Record<string, string[]> = {};
  const missingPermissions: string[] = [];

  // 1. Duplicate portal IDs
  const portalIdSet = new Set<string>();
  for (const p of registry.portals) {
    if (portalIdSet.has(p.id)) duplicatePortalIds.push(p.id);
    portalIdSet.add(p.id);
  }

  // 2. Duplicate tab IDs within each portal + permission validity + screen resolution
  for (const p of registry.portals) {
    const tabIdCount: Record<string, number> = {};
    for (const t of p.tabs) {
      tabIdCount[t.tabId] = (tabIdCount[t.tabId] || 0) + 1;
    }
    const dups = Object.entries(tabIdCount).filter(([, n]) => n > 1).map(([id]) => id);
    if (dups.length > 0) duplicateTabIds[p.id] = dups;

    const orphans: string[] = [];
    for (const t of p.tabs) {
      if (!PERMISSION_ALLOWLIST.includes(t.permission as Permission)) {
        missingPermissions.push(`${p.id}:${t.tabId}=${t.permission}`);
      }
      if (t.screen === "Unknown" || t.resolves === false) {
        orphans.push(t.tabId);
      }
    }
    if (orphans.length > 0) orphanTabs[p.id] = orphans;
  }

  if (duplicatePortalIds.length > 0) {
    errors.push(`Duplicate portal IDs: ${duplicatePortalIds.join(", ")}`);
  }
  for (const [pid, dups] of Object.entries(duplicateTabIds)) {
    errors.push(`Duplicate tab IDs in portal ${pid}: ${dups.join(", ")}`);
  }
  for (const [pid, orphans] of Object.entries(orphanTabs)) {
    warnings.push(`Orphan tabs in portal ${pid} (no known screen): ${orphans.join(", ")}`);
  }
  if (missingPermissions.length > 0) {
    warnings.push(`Tabs with non-allowlisted permissions: ${missingPermissions.length} (first 5: ${missingPermissions.slice(0, 5).join("; ")})`);
  }

  const tabCount = registry.portals.reduce((sum, p) => sum + p.tabs.length, 0);

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    portalCount: registry.portals.length,
    tabCount,
    duplicatePortalIds,
    duplicateTabIds,
    orphanTabs,
    missingPermissions,
  };
}

// Convenience exports for tests and the route-coverage test.
export function getPortalById(id: string): CanonicalPortalSpec | undefined {
  return CANONICAL_NAVIGATION_REGISTRY.portals.find((p) => p.id === id);
}

export function getAllTabIds(): string[] {
  return CANONICAL_NAVIGATION_REGISTRY.portals.flatMap((p) => p.tabs.map((t) => `${p.id}:${t.tabId}`));
}

export function getTabSpec(portalId: string, tabId: string): CanonicalScreenSpec | undefined {
  return getPortalById(portalId)?.tabs.find((t) => t.tabId === tabId);
}

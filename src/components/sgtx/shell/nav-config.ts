import {
  Activity,
  Anchor,
  BadgeCheck,
  CalendarCheck,
  CheckSquare,
  Database,
  FileBarChart,
  FileCheck2,
  FileStack,
  FileText,
  FlaskConical,
  FolderOpen,
  Gauge,
  Hash,
  History,
  Inbox,
  Landmark,
  Layers,
  LayoutDashboard,
  Package,
  Plug,
  PlusCircle,
  Radar,
  ReceiptText,
  Route,
  Scale,
  SearchCheck,
  Settings2,
  ShieldCheck,
  Ship,
  ShoppingCart,
  Stamp,
  Store,
  TestTube2,
  Truck,
  Users,
  Wallet,
  ArrowLeftRight,
  ClipboardCheck,
  CreditCard,
  type LucideIcon,
} from "lucide-react";
import type { PortalType } from "@/store/app-store";

/* ═══════════════════════════════════════════════════════════════════════════
   Portal registry — the 12 participant roles of the SGTX synthetic demo.
   Drives the landing "Portals" grid, the app-shell sidebar and the auth screen.
   ═══════════════════════════════════════════════════════════════════════════ */

export interface NavItem {
  key: string;
  label: string;
  icon: LucideIcon;
}

export interface PortalMeta {
  label: string;
  blurb: string;
  icon: LucideIcon;
  color: string;
  nav: NavItem[];
}

export const PORTALS: Record<PortalType, PortalMeta> = {
  BUYER: {
    label: "Buyer",
    blurb: "Issue purchase requirements, approve evidence and coordinate payment preparation.",
    icon: ShoppingCart,
    color: "#254441",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "new-trade", label: "New Trade", icon: PlusCircle },
      { key: "trades", label: "Trades", icon: FolderOpen },
      { key: "obligations", label: "Obligations", icon: ReceiptText },
      { key: "payments", label: "Payments", icon: Landmark },
      { key: "approvals", label: "Approvals", icon: CheckSquare },
    ],
  },
  SELLER: {
    label: "Seller / Exporter",
    blurb: "Respond to trade requests, issue commercial documents and track settlements.",
    icon: Package,
    color: "#2f7d5d",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "requests", label: "Requests", icon: Inbox },
      { key: "trades", label: "Trades", icon: FolderOpen },
      { key: "documents", label: "Documents", icon: FileText },
      { key: "money", label: "Money", icon: Wallet },
    ],
  },
  LAB: {
    label: "Laboratory",
    blurb: "Receive sample requests, run agreed panels and issue source-owned results.",
    icon: FlaskConical,
    color: "#4a7e8c",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "requests", label: "Sample Requests", icon: Inbox },
      { key: "samples", label: "Samples", icon: TestTube2 },
      { key: "results", label: "Results", icon: FileCheck2 },
    ],
  },
  QC: {
    label: "QC / Inspection",
    blurb: "Inspect to agreed AQL scope, record verdicts and corrective actions.",
    icon: ClipboardCheck,
    color: "#6b8f85",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "inspections", label: "Inspections", icon: SearchCheck },
      { key: "verdicts", label: "Verdicts", icon: BadgeCheck },
    ],
  },
  LSP: {
    label: "Forwarder / LSP",
    blurb: "Coordinate bookings, inland legs and provider invoices.",
    icon: Truck,
    color: "#c98a12",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "bookings", label: "Bookings", icon: CalendarCheck },
      { key: "fleet", label: "Fleet", icon: Ship },
      { key: "invoices", label: "Invoices", icon: ReceiptText },
    ],
  },
  SHIP: {
    label: "Carrier",
    blurb: "Publish voyage milestones; eBL stays with authorized issuers.",
    icon: Ship,
    color: "#3a5c50",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "fleet", label: "Fleet", icon: Anchor },
      { key: "voyages", label: "Voyages", icon: Route },
      { key: "tracking", label: "Live Tracking", icon: Radar },
    ],
  },
  CBR: {
    label: "Customs Broker",
    blurb: "File export/import declarations and keep customs references verbatim.",
    icon: Stamp,
    color: "#b85433",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "declarations", label: "Declarations", icon: FileStack },
      { key: "references", label: "References", icon: Hash },
    ],
  },
  BANK: {
    label: "Bank",
    blurb: "Simulated bank: owns mock order creation and source statuses.",
    icon: Landmark,
    color: "#254441",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "handoffs", label: "Handoff Inbox", icon: Inbox },
      { key: "batches", label: "Batches", icon: Layers },
      { key: "reports", label: "Account Reports", icon: FileBarChart },
    ],
  },
  PFI: {
    label: "Licensed PSP",
    blurb: "Licensed-PSP simulator: PIS consents and own initiation journeys.",
    icon: CreditCard,
    color: "#c05a2e",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "handoffs", label: "PIS Inbox", icon: Inbox },
      { key: "consents", label: "Consents", icon: ShieldCheck },
      { key: "outcomes", label: "Outcomes", icon: ArrowLeftRight },
    ],
  },
  GOV: {
    label: "Regulator",
    blurb: "Read-only regulatory oversight of the governed trade context.",
    icon: Scale,
    color: "#8a7b3c",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "monitor", label: "Trade Monitor", icon: Activity },
      { key: "registry", label: "Registries", icon: Database },
    ],
  },
  ADM: {
    label: "Platform Admin",
    blurb: "Platform operator workspace — scoped permissions only.",
    icon: Settings2,
    color: "#14211e",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "audit", label: "Audit Trail", icon: History },
      { key: "connectors", label: "Connectors", icon: Plug },
      { key: "readiness", label: "Readiness", icon: Gauge },
    ],
  },
  MP: {
    label: "Registry",
    blurb: "Saved-contacts registry. No open marketplace or ranking (§2.4).",
    icon: Store,
    color: "#5c5a54",
    nav: [
      { key: "home", label: "Dashboard", icon: LayoutDashboard },
      { key: "contacts", label: "Saved Contacts", icon: Users },
      { key: "capabilities", label: "Capabilities", icon: BadgeCheck },
    ],
  },
};

export const PORTAL_ORDER: PortalType[] = [
  "BUYER",
  "SELLER",
  "LAB",
  "QC",
  "LSP",
  "SHIP",
  "CBR",
  "BANK",
  "PFI",
  "GOV",
  "ADM",
  "MP",
];

/** Fallback for unknown portal strings (defensive — data is synthetic). */
const FALLBACK: PortalMeta = {
  label: "Workspace",
  blurb: "Participant workspace.",
  icon: LayoutDashboard,
  color: "#254441",
  nav: [{ key: "home", label: "Dashboard", icon: LayoutDashboard }],
};

export function getPortalMeta(portal: string | null | undefined): PortalMeta {
  if (!portal) return FALLBACK;
  return PORTALS[portal as PortalType] ?? FALLBACK;
}

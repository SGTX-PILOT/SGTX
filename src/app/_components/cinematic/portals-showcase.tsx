// AUDIT FIX: the orphaned PortalsShowcase section component was removed — the
// live landing uses ProPortals (pro-sections). Only the PORTAL_SHOWCASE data
// remains (single source for the cinematic launcher modal).

import type { LucideIcon } from "lucide-react";

export interface PortalShowcaseItem {
  number: number;
  name: string;
  shortName: string;
  role: string;
  tenantType: string;
  devicePriority: "Mobile-First" | "Web-First" | "Hybrid";
  icon: LucideIcon;
  accent: string;       // primary hex
  accentSoft: string;   // rgba for backgrounds
  gradient: string;     // gradient string
  tagline: string;
}

// 12 portals — each with a unique accent (no two look alike)
export const PORTAL_SHOWCASE: PortalShowcaseItem[] = [
  // React 19 + Lucide: LucideIcon is `ForwardRefExoticComponent<…>` which
  // requires a `$$typeof` symbol; an inline arrow `({ ...p }) => <Icon {...p} />`
  // is a plain function and lacks `$$typeof`. Cast to `LucideIcon` so the
  // field type-checks — the wrappers render identically at runtime.
  { number: 1, name: "Trader Portal — Buyer Mode", shortName: "Buyer", role: "Importers & procurement", tenantType: "TRD · BUY", devicePriority: "Hybrid", icon: (({ ...p }) => <ShoppingBag {...p} />) as LucideIcon, accent: "#60a5fa", accentSoft: "rgba(96,165,250,0.14)", gradient: "linear-gradient(135deg,#3b82f6,#60a5fa)", tagline: "13-section trade request" },
  { number: 2, name: "Trader Portal — Seller Mode", shortName: "Seller", role: "Exporters & sales", tenantType: "TRD · SELL", devicePriority: "Hybrid", icon: (({ ...p }) => <Store {...p} />) as LucideIcon, accent: "#a78bfa", accentSoft: "rgba(167,139,250,0.14)", gradient: "linear-gradient(135deg,#8b5cf6,#a78bfa)", tagline: "EXW lock + 3-mode logistics" },
  { number: 3, name: "LSP Portal", shortName: "LSP", role: "Trucking · forwarding · warehousing", tenantType: "LSP", devicePriority: "Hybrid", icon: (({ ...p }) => <Truck {...p} />) as LucideIcon, accent: "#22d3ee", accentSoft: "rgba(34,211,238,0.14)", gradient: "linear-gradient(135deg,#06b6d4,#22d3ee)", tagline: "VRP routes · driver app" },
  { number: 4, name: "Shipping Line Portal", shortName: "SHIP", role: "Ocean carriers · NVOCCs", tenantType: "SHIP", devicePriority: "Web-First", icon: (({ ...p }) => <Ship {...p} />) as LucideIcon, accent: "#38bdf8", accentSoft: "rgba(56,189,248,0.14)", gradient: "linear-gradient(135deg,#0ea5e9,#38bdf8)", tagline: "Vessel schedule · eBL" },
  { number: 5, name: "Laboratory Portal", shortName: "LAB", role: "ISO 17025 accredited labs", tenantType: "LAB", devicePriority: "Web-First", icon: (({ ...p }) => <FlaskConical {...p} />) as LucideIcon, accent: "#818cf8", accentSoft: "rgba(129,140,248,0.14)", gradient: "linear-gradient(135deg,#6366f1,#818cf8)", tagline: "MRL validation · calibration" },
  { number: 6, name: "QC Inspection Portal", shortName: "QC", role: "ISO 17020 inspection", tenantType: "QC", devicePriority: "Hybrid", icon: (({ ...p }) => <ClipboardCheck {...p} />) as LucideIcon, accent: "#2dd4bf", accentSoft: "rgba(45,212,191,0.14)", gradient: "linear-gradient(135deg,#14b8a6,#2dd4bf)", tagline: "AQL · HF ViT · AR overlay" },
  { number: 7, name: "Customs Broker Portal", shortName: "CBR", role: "Licensed customs brokers", tenantType: "CBR", devicePriority: "Hybrid", icon: (({ ...p }) => <Building2 {...p} />) as LucideIcon, accent: "#fbbf24", accentSoft: "rgba(251,191,36,0.14)", gradient: "linear-gradient(135deg,#f59e0b,#fbbf24)", tagline: "QR + GPS digital seal" },
  { number: 8, name: "Financier (Bank) Portal", shortName: "FIN Bank", role: "Banks · ISO 20022", tenantType: "FIN · BANK", devicePriority: "Web-First", icon: (({ ...p }) => <Landmark {...p} />) as LucideIcon, accent: "#34d399", accentSoft: "rgba(52,211,153,0.14)", gradient: "linear-gradient(135deg,#10b981,#34d399)", tagline: "Risk sim · GNN · LP waterfall" },
  { number: 9, name: "Financier (PFI) Portal", shortName: "PFI", role: "Private financiers", tenantType: "FIN · PRIVATE", devicePriority: "Web-First", icon: (({ ...p }) => <Wallet {...p} />) as LucideIcon, accent: "#fb7185", accentSoft: "rgba(251,113,133,0.14)", gradient: "linear-gradient(135deg,#e11d48,#fb7185)", tagline: "Niche matrix · appetite slider" },
  { number: 10, name: "Government Portal", shortName: "GOV", role: "Customs · ports · ministries", tenantType: "GOV", devicePriority: "Web-First", icon: (({ ...p }) => <ShieldHalf {...p} />) as LucideIcon, accent: "#facc15", accentSoft: "rgba(250,204,21,0.14)", gradient: "linear-gradient(135deg,#ca8a04,#facc15)", tagline: "Trade flow map · fraud radar" },
  { number: 11, name: "Admin Portal", shortName: "Admin", role: "Governance Authority · multisig", tenantType: "ADM", devicePriority: "Web-First", icon: (({ ...p }) => <ShieldCheck {...p} />) as LucideIcon, accent: "#c084fc", accentSoft: "rgba(192,132,252,0.14)", gradient: "linear-gradient(135deg,#a855f7,#c084fc)", tagline: "Blast radius · 3-of-5 ceremony" },
  { number: 12, name: "Marketplace Partner Portal", shortName: "MP", role: "External platforms · Marketplace API", tenantType: "MP", devicePriority: "Web-First", icon: (({ ...p }) => <Network {...p} />) as LucideIcon, accent: "#e879f9", accentSoft: "rgba(232,121,249,0.14)", gradient: "linear-gradient(135deg,#c026d3,#e879f9)", tagline: "Leads funnel · revenue donut" },
];

// Lazy icon imports kept inline to avoid circular deps
import { ShoppingBag, Store, Truck, Ship, FlaskConical, ClipboardCheck, Building2, Landmark, Wallet, ShieldHalf, ShieldCheck, Network } from "lucide-react";

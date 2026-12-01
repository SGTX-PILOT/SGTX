// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PRO GLOSSARY (shared informational content for clickable surfaces)
// ═══════════════════════════════════════════════════════════════════════════════
// Definitions for every previously-static informational element on the landing
// page: standards, principles, trust signals, and stat breakdowns. Surfaced via
// ProInfoDialog so what looked "unclickable" now opens a real glossary entry.

import type { InfoDialogItem } from "./pro-info-dialog";

// ── Standards (footer column + hero meta strip) ──────────────────────────────
export const STANDARDS_GLOSSARY: InfoDialogItem[] = [
  {
    name: "ISO 20022",
    description:
      "The global financial-messaging standard SGTX uses for bank-to-bank settlement. pain.001 carries the payment instruction; camt.054 returns the bank reconciliation proof. Enables ≥ 95% auto-reconciliation.",
    detail: "Settlement",
  },
  {
    name: "SWIFT gpi",
    description:
      "SWIFT's global payments innovation tracking layer. Every SGTX-routed payment carries a gpi tracker UPRN so the buyer, seller, and bank see the same status in real time — no reconciliation gap.",
    detail: "Tracking",
  },
  {
    name: "QES · eIDAS",
    description:
      "Qualified Electronic Signature under the EU eIDAS regulation. Contract lock (G1) requires a QES from a trusted list — legally equivalent to a handwritten signature across all 35 supported jurisdictions.",
    detail: "Signature",
  },
  {
    name: "OPA",
    description:
      "Open Policy Agent. The Governor compiles every constitutional policy to a Wasm module and evaluates it at every gate transition. Policy-as-code, not policy-as-config — fail-closed by construction.",
    detail: "Policy",
  },
  {
    name: "WasmEdge",
    description:
      "The WebAssembly runtime that executes compiled OPA policies and jurisdiction adapters inside a sandboxed, deterministic, air-gap-capable host. No native code touches the settlement path.",
    detail: "Runtime",
  },
  {
    name: "ISO 17025 / 17020",
    description:
      "The accreditation standards every Laboratory (17025) and QC Inspection body (17020) must hold before their test results are accepted at the G3 cargo-verification gate.",
    detail: "Accreditation",
  },
];

// ── Principles (footer column) ───────────────────────────────────────────────
export const PRINCIPLES_GLOSSARY: InfoDialogItem[] = [
  {
    name: "Non-custodial by structure",
    description:
      "SGTX never holds funds. Settlement is direct bank-to-bank via ISO 20022 — the platform only routes instructions and proofs. Zero custody means zero counterparty risk on the platform itself.",
    detail: "0 funds held",
  },
  {
    name: "Governor-gated G1–G7",
    description:
      "Seven constitutional gates — Contract lock, USTN mint, Cargo verify, Logistics, Customs, Finance, Settlement — every transition verified before the next can fire. No gate, no movement.",
    detail: "7 gates",
  },
  {
    name: "38 constitutional points",
    description:
      "The immutable constitution — 38 points that cannot be amended without a 3-of-5 multisig ceremony. Enforced at compile time via OPA + WasmEdge, not at runtime by an admin.",
    detail: "Immutable",
  },
  {
    name: "Air-gap capable",
    description:
      "The entire platform — Governor, portals, settlement router — runs offline behind an air gap. Sync happens over signed manifests. For jurisdictions that demand on-premise sovereignty.",
    detail: "Offline",
  },
];

// ── Trust signals (CTA pills) ────────────────────────────────────────────────
export const TRUST_GLOSSARY: InfoDialogItem[] = [
  {
    name: "Non-custodial by structure",
    description:
      "Funds move direct bank-to-bank. The platform routes instructions and proofs only — your capital is never trapped by a third-party escrow or marketplace.",
    detail: "0 custody",
  },
  {
    name: "Air-gap capable",
    description:
      "Full offline operation behind an air gap. Signed-manifest sync means trade execution continues without an internet connection — for sovereign on-premise deployments.",
    detail: "Offline",
  },
  {
    name: "Self-hostable",
    description:
      "The entire stack — Governor, portals, Brain OS, settlement router — ships as a self-hostable distribution. No vendor lock-in, no cloud dependency you don't control.",
    detail: "Self-host",
  },
  {
    name: "3-of-5 multisig governed",
    description:
      "Constitutional amendments require 3-of-5 signatures from the Governance Authority quorum. No single party — not even the platform operator — can change the rules alone.",
    detail: "Multisig",
  },
];

// ── Stat breakdowns (hero + CTA metrics) ─────────────────────────────────────
export const HERO_STATS_GLOSSARY: InfoDialogItem[] = [
  {
    name: "$24B trade value routed",
    description:
      "Cumulative trade value routed through SGTX settlement instructions since the platform's first governed trade. Routed, not held — every dollar settled direct bank-to-bank.",
    detail: "Routed",
  },
  {
    name: "212 countries covered",
    description:
      "Country-specific jurisdiction adapters covering 212 customs regimes — the strictest applicable rule always wins at every gate.",
    detail: "Jurisdictions",
  },
  {
    name: "12 purpose-built portals",
    description:
      "One portal per actor in the trade — buyer, seller, carrier, lab, customs, bank. Not a generic dashboard: each is engineered for that role's exact workflow.",
    detail: "Portals",
  },
  {
    name: "0 funds in custody",
    description:
      "The structural guarantee. SGTX touches instructions and proofs only. Your money lives in your bank until the moment it settles — direct to the counterparty's bank.",
    detail: "Non-custodial",
  },
];

// ── Platform capabilities (surfaces accessible from the landing page) ────────
export interface CapabilityTile {
  key: "air" | "roro" | "multimodal" | "reverse-trade" | "canonical";
  index: string;
  title: string;
  tagline: string;
  description: string;
  accent: string;
}

export const CAPABILITIES: CapabilityTile[] = [
  {
    key: "air",
    index: "01",
    title: "Air Freight",
    tagline: "IATA One Record · eAWB",
    description:
      "End-to-end air cargo orchestration on the IATA One Record standard — eAWB issuance, ACI/ENS filing, Reefer + DG telemetry, and HS-classified customs valuation.",
    accent: "text-[#3FA9FF]",
  },
  {
    key: "roro",
    index: "02",
    title: "RoRo & Roll-on/Roll-off",
    tagline: "Vehicle manifest · VGM",
    description:
      "Roll-on/roll-off vessel scheduling, vehicle manifest management, verified gross mass, and port-terminal handoff proofs for wheeled cargo.",
    accent: "text-[#5FCBFF]",
  },
  {
    key: "multimodal",
    index: "03",
    title: "Multi-modal",
    tagline: "Sea · rail · road · air",
    description:
      "Combined-transport orchestration across sea, rail, road and air — single USTN across every leg, with dwell-time and demurrage tracking at each modal handoff.",
    accent: "text-[#C060E8]",
  },
  {
    key: "reverse-trade",
    index: "04",
    title: "Reverse Trade",
    tagline: "Returns · distressed · reclaim",
    description:
      "The reverse path: returns processing, distressed-cargo dynamic pricing, post-closure reclaim, and broker-liability allocation for reversed shipments.",
    accent: "text-[#8B5CF6]",
  },
  {
    key: "canonical",
    index: "05",
    title: "Canonical Architecture",
    tagline: "The full blueprint",
    description:
      "The complete canonical reference — every module, every gate, every data flow, every documentary trail. The architectural blueprint behind all 12 portals.",
    accent: "text-[#5FCBFF]",
  },
];

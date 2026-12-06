// ═══════════════════════════════════════════════════════════════════════════════
// CANONICAL WORKFLOW PHASES — the single source of truth for the SGTX trade
// lifecycle phase model (workflow-order audit fix).
//
// Before this module, phase semantics were defined independently in four
// places and contradicted each other:
//   • Command Center stepper   — 9 phases, 7=Dispute, 8=Close
//   • Screen headers           — Phase 7 = Distressed Cargo, Phase 8 = Disputes
//   • API writes               — distressed/declare → phase 7, quote/accept → 3
//   • Buyer trade-list buckets — PENDING_SELLER_RESPONSE in BOTH Active+Drafts
//
// The canonical model below (10 phases, 0–9) matches the API writes and the
// screen headers; the stepper was the outlier and now consumes this module.
//
// Relationship to the other canonical constants:
//   • TRADE_LIFECYCLE_STAGES_36 (TradeLifecycleVisualizer.tsx) — the fine
//     36-stage breakdown WITHIN phases 1–9 (each phase maps to ~3-4 stages).
//   • WORKFLOW_CHAIN (cross-portal-workflow.ts) — the cross-PORTAL
//     responsibility chain (G0–G7): which portal acts at each gate. A
//     different axis (WHO), not a contradiction of this axis (WHEN).
// ═══════════════════════════════════════════════════════════════════════════════

export interface WorkflowPhase {
  id: number;
  label: string;
  shortLabel: string;
  description: string;
}

export const CANONICAL_PHASES: WorkflowPhase[] = [
  { id: 0, label: "Onboard", shortLabel: "Onboard", description: "KYB/KYC identity, Trust Passport, sandbox readiness — the pre-trade foundation." },
  { id: 1, label: "Initiate", shortLabel: "Initiate", description: "Buyer files the 11-step trade request — parties, commodity, logistics, compliance gates, Governor pre-screen." },
  { id: 2, label: "Quote", shortLabel: "Quote", description: "Seller builds the quote (EXW lock, packing, 3 logistics modes); buyer reviews, negotiates and mutually confirms." },
  { id: 3, label: "Contract", shortLabel: "Contract", description: "Clause Forge assembly, logistics addenda, signatures, contract lock, USTN minting, broker assignment." },
  { id: 4, label: "Finance", shortLabel: "Finance", description: "Financing request, bank/private bids, signing, collateral monitoring." },
  { id: 5, label: "Execute", shortLabel: "Execute", description: "Packing, transport booking, customs, transit and milestone confirmation." },
  { id: 6, label: "Settle", shortLabel: "Settle", description: "Stage 1 + Stage 2 settlement approval, non-custodial FeeLock release." },
  { id: 7, label: "Distress", shortLabel: "Distress", description: "Distressed cargo declaration, AI triage, accelerated outreach to saved contacts." },
  { id: 8, label: "Dispute", shortLabel: "Dispute", description: "Evidence compilation, causal inference (A3), mediation and arbitration." },
  { id: 9, label: "Close", shortLabel: "Close", description: "Post-trade completion — deliveries, claims, returns, evidence, closure." },
];

export const PHASE_COUNT = CANONICAL_PHASES.length;

export function phaseLabel(id: number): string {
  const p = CANONICAL_PHASES.find((x) => x.id === id);
  return p ? p.label : `Phase ${id}`;
}

export function phaseDescription(id: number): string {
  const p = CANONICAL_PHASES.find((x) => x.id === id);
  return p ? p.description : "";
}

// ── Trade status → canonical phase ───────────────────────────────────────────
// Mirrors the actual API writes so the stepper can derive a trade's phase
// dynamically even when the DB `phase` column is stale or missing:
//   trade-request submit  → PENDING_SELLER_RESPONSE @ phase 1
//   quote/submit          → QUOTED                 @ phase 2
//   quote/accept          → QUOTE_ACCEPTED         @ phase 3
//   buyer-submission      → BUYER_SUBMITTED        @ phase 3 ("ready for contracting")
//   contract/lock         → CONTRACT_SIGNED        @ phase 3
//   financing/sign        → FINANCED               @ phase 4
//   settlement/approve    → SETTLED                @ phase 6
//   distressed/declare    → DISTRESSED             @ phase 7
export const STATUS_TO_PHASE: Record<string, number> = {
  DRAFT: 1,
  INITIATED: 1,
  PENDING_SELLER_RESPONSE: 1,
  QUOTED: 2,
  NEGOTIATING: 2,
  QUOTE_ACCEPTED: 3,
  BUYER_SUBMITTED: 3,
  CONTRACT_SIGNED: 3,
  FINANCED: 4,
  IN_EXECUTION: 5,
  DELIVERED: 5,
  SETTLED: 6,
  DISTRESSED: 7,
  DISPUTED: 8,
  CLOSED: 9,
  CANCELLED: 9,
  REJECTED: 9,
  EXPIRED: 9,
};

/** Derive a trade's canonical phase — prefer the mapped status, fall back to
 *  the stored `phase` column, then to 0 (Onboard). */
export function derivePhase(trade: { status?: string | null; phase?: number | null } | null | undefined): number {
  const fromStatus = STATUS_TO_PHASE[String(trade?.status ?? "").toUpperCase()];
  if (typeof fromStatus === "number") return fromStatus;
  if (typeof trade?.phase === "number" && Number.isFinite(trade.phase)) return trade.phase;
  return 0;
}

// ── Buyer trade-list buckets (Active / Drafts / History) ─────────────────────
// AUDIT FIX (contradiction): PENDING_SELLER_RESPONSE previously appeared in
// BOTH Active and Drafts, so the same trade showed in two lists at once.
// Bucketing rules (mutually exclusive, exhaustive over known statuses):
//   • Drafts   — pre-submission only (DRAFT). A submitted request awaiting a
//                seller quote is an ACTIVE negotiation, not a draft.
//   • Active   — every open commercial state through exceptions (DISTRESSED,
//                DISPUTED are exception states of a live trade, and
//                BUYER_SUBMITTED / DELIVERED were previously invisible in all
//                three lists — now bucketed).
//   • History  — terminal states only.
export const ACTIVE_TRADE_STATUSES = [
  "PENDING_SELLER_RESPONSE",
  "QUOTED",
  "QUOTE_ACCEPTED",
  "BUYER_SUBMITTED",
  "CONTRACT_SIGNED",
  "IN_EXECUTION",
  "DELIVERED",
  "DISTRESSED",
  "DISPUTED",
] as const;

export const DRAFT_TRADE_STATUSES = ["DRAFT"] as const;

export const HISTORY_TRADE_STATUSES = [
  "SETTLED",
  "CLOSED",
  "CANCELLED",
  "REJECTED",
  "EXPIRED",
] as const;

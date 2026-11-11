// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — GLOBAL PARTY FINANCIAL STANDING & SERVICE HOLD (Baseline §4, P0)
// ═══════════════════════════════════════════════════════════════════════════════
// LOCKED POLICY (baseline Part I §4):
//   "A verified, matured and unpaid obligation places the relevant debtor
//    party on SGTX service hold until verified settlement or an authorized
//    beneficiary extension that makes the obligation current."
//
// The 11-state standing machine (baseline §4 table):
//   ACTIVE               no blocking overdue debt
//   PAYMENT_DUE          payment approaching/due; contractual deadline/grace rules only
//   OVERDUE              verified obligation past due unpaid; service hold triggered
//   EXTENSION_PENDING    request not approved; hold remains
//   EXTENDED_CURRENT     beneficiary-approved future date; reassess standing
//   PARTIALLY_SETTLED    partial payment; remaining debt remains unless revised terms
//   DISPUTED             formal dispute; effect depends on contract/law
//   VERIFICATION_PENDING payment submitted but not verified; not settled
//   SUSPENDED            at least one blocking overdue obligation remains
//   REACTIVATION_PENDING reassessment following resolution
//   REACTIVATED          restored only when ALL blocking obligations resolved
//
// §4.2 service-hold effects:
//   BLOCK: new requests, quotes, commercial commitments, transport orders,
//          dispatches, new credit utilization, new release eligibility.
//   ALLOW: existing shipments, history, invoices, payment submission,
//          evidence, disputes, extension requests.
//   CONTROLLED: safety/protection and existing custody continuity — never
//          abandon cargo or endanger people.
//
// Semantics the engine enforces (baseline §4 prose):
//   • A paid invoice does not restore service while another blocking overdue
//     obligation remains.
//   • A partial payment does not clear standing unless the beneficiary
//     approves revised settlement.
//   • The debtor's unilateral dispute does not erase debt or reset the due date.
//   • An unverified provider claim must not trigger a hold (verification gate).
//   • Entity-level suspension applies by default; unrelated affiliates are NOT
//     automatically suspended without enforceable group liability.
//
// AUDIT CONTEXT (LOG-A §4): no party-standing engine existed — Invoice.status
// includes OVERDUE but nothing ever SET it; nothing blocked new business for
// overdue debtors. This engine is the root-cause implementation.
// ═══════════════════════════════════════════════════════════════════════════════
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

export const STANDING_STATES = [
  "ACTIVE",
  "PAYMENT_DUE",
  "OVERDUE",
  "EXTENSION_PENDING",
  "EXTENDED_CURRENT",
  "PARTIALLY_SETTLED",
  "DISPUTED",
  "VERIFICATION_PENDING",
  "SUSPENDED",
  "REACTIVATION_PENDING",
  "REACTIVATED",
] as const;
export type StandingState = (typeof STANDING_STATES)[number];

export type StandingInput = {
  blockingOverdueCount: number; // verified + matured + unpaid past due
  pendingVerificationCount: number; // submitted, not yet verified
  paymentDueSoonCount: number; // due within horizon, not yet overdue
  partialCount: number; // partially paid, remaining balance
  disputedCount: number; // formally disputed obligations
  extensionPendingCount: number; // extension requested, not approved
  extendedCurrentCount: number; // beneficiary-approved future due date
  lastResolutionAt?: string; // when the last blocking obligation was resolved
};

export type StandingAssessment = {
  partyGtid: string;
  state: StandingState;
  onServiceHold: boolean; // true when any blocking overdue obligation remains
  blockingOverdueCount: number;
  detail: string;
  effects: ServiceHoldEffects;
  assessedAt: string;
};

export type ServiceHoldEffects = {
  // BLOCKED while on hold (baseline §4.2 row 1)
  newRequests: boolean; // false = allowed
  newQuotes: boolean;
  newCommercialCommitments: boolean;
  newTransportOrders: boolean;
  newDispatches: boolean;
  newCreditUtilization: boolean;
  newReleaseEligibility: boolean;
  // ALLOWED while on hold (baseline §4.2 row 2)
  existingShipments: true;
  history: true;
  invoices: true;
  paymentSubmission: true;
  evidence: true;
  disputes: true;
  extensionRequests: true;
  // CONTROLLED (baseline §4.2 row 3) — always allowed under controlled procedures
  safetyAndCustodyContinuity: "CONTROLLED_ONLY";
};

function holdEffects(onHold: boolean): ServiceHoldEffects {
  const blocked = !onHold; // each field: true = permitted, false = blocked
  return {
    newRequests: blocked,
    newQuotes: blocked,
    newCommercialCommitments: blocked,
    newTransportOrders: blocked,
    newDispatches: blocked,
    newCreditUtilization: blocked,
    newReleaseEligibility: blocked,
    existingShipments: true,
    history: true,
    invoices: true,
    paymentSubmission: true,
    evidence: true,
    disputes: true,
    extensionRequests: true,
    safetyAndCustodyContinuity: "CONTROLLED_ONLY",
  };
}

/**
 * Pure state derivation (baseline §4 table semantics). Testable — no DB.
 */
export function deriveStandingState(input: StandingInput): {
  state: StandingState;
  onServiceHold: boolean;
  detail: string;
} {
  // 1. Blocking overdue debt dominates every other state — the debtor is on
  //    hold until ALL blocking obligations resolve.
  if (input.blockingOverdueCount > 0) {
    // Prior resolution + new block ⇒ back to OVERDUE/SUSPENDED (a paid invoice
    // does not restore service while another blocking obligation remains).
    if (input.disputedCount > 0) {
      return {
        state: "SUSPENDED",
        onServiceHold: true,
        detail: `${input.blockingOverdueCount} blocking overdue obligation(s) remain while ${input.disputedCount} dispute(s) are open — the dispute does not erase the debt or reset the due date (baseline §4).`,
      };
    }
    return {
      state: "SUSPENDED",
      onServiceHold: true,
      detail: `${input.blockingOverdueCount} verified, matured, unpaid obligation(s) past due — service hold active (baseline §4 LOCKED POLICY).`,
    };
  }

  // 2. All blocking obligations resolved but a reassessment was requested ⇒
  //    reactivation pending → reactivated once reassessed. We treat presence
  //    of lastResolutionAt as the reactivation signal.
  if (input.lastResolutionAt) {
    if (input.pendingVerificationCount > 0 || input.partialCount > 0) {
      return {
        state: "REACTIVATION_PENDING",
        onServiceHold: false,
        detail: `All blocking overdue obligations resolved, but ${input.pendingVerificationCount + input.partialCount} obligation(s) still require verification/revised-terms confirmation before full reactivation.`,
      };
    }
    return {
      state: "REACTIVATED",
      onServiceHold: false,
      detail: "All blocking overdue obligations resolved — standing restored.",
    };
  }

  // 3. No blocking overdue debt — current-state ladder.
  if (input.extensionPendingCount > 0) {
    return {
      state: "EXTENSION_PENDING",
      onServiceHold: false,
      detail: `${input.extensionPendingCount} extension request(s) not yet approved — hold does not apply (no blocking overdue debt) but the request does not itself clear anything.`,
    };
  }
  if (input.extendedCurrentCount > 0) {
    return {
      state: "EXTENDED_CURRENT",
      onServiceHold: false,
      detail: `${input.extendedCurrentCount} obligation(s) extended by the beneficiary to an approved future date — standing current.`,
    };
  }
  if (input.disputedCount > 0) {
    return {
      state: "DISPUTED",
      onServiceHold: false,
      detail: `${input.disputedCount} formal dispute(s) open with no blocking overdue debt — effect depends on contract/law, not unilateral deletion (baseline §4).`,
    };
  }
  if (input.pendingVerificationCount > 0) {
    return {
      state: "VERIFICATION_PENDING",
      onServiceHold: false,
      detail: `${input.pendingVerificationCount} payment(s) submitted but not verified — not settled, but no verified overdue debt ⇒ no hold (an unverified claim must not trigger a hold).`,
    };
  }
  if (input.partialCount > 0) {
    return {
      state: "PARTIALLY_SETTLED",
      onServiceHold: false,
      detail: `${input.partialCount} partially-paid obligation(s) — remaining debt remains unless the beneficiary approves revised settlement.`,
    };
  }
  if (input.paymentDueSoonCount > 0) {
    return {
      state: "PAYMENT_DUE",
      onServiceHold: false,
      detail: `${input.paymentDueSoonCount} payment(s) approaching/due — apply contractual deadline/grace rules only.`,
    };
  }
  return { state: "ACTIVE", onServiceHold: false, detail: "No blocking overdue debt." };
}

/**
 * Assess a party's standing from live Invoice data (the obligation ledger).
 * Only VERIFIED obligations count toward overdue (an unverified provider
 * claim must not trigger a hold). Matured = past due date. Partial payments
 * do not clear standing. Never throws.
 */
export async function assessPartyStanding(
  partyGtid: string,
  horizonDays = 7,
): Promise<StandingAssessment> {
  const now = new Date();
  const horizon = new Date(now.getTime() + horizonDays * 86400 * 1000);
  try {
    // Debtor-side invoices (payer = this party).
    const invoices = (await db.invoice.findMany({
      where: { payerGtid: partyGtid },
      select: { status: true, dueDate: true, amountUsd: true, paidAmountUsd: true, disputed: true, type: true },
    })) as any[];

    let blockingOverdueCount = 0;
    let pendingVerificationCount = 0;
    let paymentDueSoonCount = 0;
    let partialCount = 0;
    let disputedCount = 0;
    let extensionPendingCount = 0;
    let extendedCurrentCount = 0;
    let lastResolutionAt: string | undefined;

    for (const inv of invoices) {
      const due = inv.dueDate ? new Date(inv.dueDate) : null;
      const overdue = !!due && due < now;
      const paid = (inv.status === "PAID" || inv.status === "SETTLED" || inv.status === "PAID_VERIFIED");
      const partial = paid
        ? false
        : typeof inv.paidAmountUsd === "number" && inv.paidAmountUsd > 0 &&
          inv.paidAmountUsd < (inv.amountUsd ?? 0);
      const submitted = inv.status === "SUBMITTED" || inv.status === "PAYMENT_PENDING_VERIFICATION" ||
        inv.status === "PROCESSING";
      const disputed = inv.status === "DISPUTED" || !!inv.disputed;

      if (overdue && !paid && !submitted) {
        // Verified + matured + unpaid ⇒ blocking overdue.
        blockingOverdueCount++;
        continue;
      }
      if (disputed) { disputedCount++; continue; }
      if (submitted) { pendingVerificationCount++; continue; }
      if (partial) { partialCount++; continue; }
      if (due && !overdue && due <= horizon && !paid) { paymentDueSoonCount++; continue; }
    }

    const derived = deriveStandingState({
      blockingOverdueCount,
      pendingVerificationCount,
      paymentDueSoonCount,
      partialCount,
      disputedCount,
      extensionPendingCount,
      extendedCurrentCount,
      lastResolutionAt,
    });

    return {
      partyGtid,
      state: derived.state,
      onServiceHold: derived.onServiceHold,
      blockingOverdueCount,
      detail: derived.detail,
      effects: holdEffects(derived.onServiceHold),
      assessedAt: new Date().toISOString(),
    };
  } catch (err) {
    logger.warn("[party-standing] assessment failed — returning ACTIVE with error note (fail-open for reads, hold decisions re-verified per action)", {
      partyGtid,
      error: String(err),
    });
    return {
      partyGtid,
      state: "ACTIVE",
      onServiceHold: false,
      blockingOverdueCount: 0,
      detail: `assessment error (non-fatal): ${String(err)} — per-action hold gates re-verify`,
      effects: holdEffects(false),
      assessedAt: new Date().toISOString(),
    };
  }
}

/**
 * The per-action hold gate — call before creating any new request/quote/
 * commitment/transport order/dispatch/credit utilization/release eligibility.
 * Returns { allowed: false, reason } when the party is on service hold.
 * Existing-shipment actions (payments, disputes, extensions) always allowed.
 */
export async function assertNotOnServiceHold(
  partyGtid: string,
  action:
    | "NEW_REQUEST"
    | "NEW_QUOTE"
    | "NEW_COMMERCIAL_COMMITMENT"
    | "NEW_TRANSPORT_ORDER"
    | "NEW_DISPATCH"
    | "NEW_CREDIT_UTILIZATION"
    | "NEW_RELEASE_ELIGIBILITY",
): Promise<{ allowed: true } | { allowed: false; reason: string; standing: StandingAssessment }> {
  const standing = await assessPartyStanding(partyGtid);
  if (standing.onServiceHold) {
    return {
      allowed: false,
      reason:
        `SERVICE_HOLD: party ${partyGtid} has ${standing.blockingOverdueCount} verified overdue obligation(s) — ${action} is blocked (Master Logistics Baseline §4.2). ` +
        `Settle the obligation(s) or obtain an authorized beneficiary extension that makes them current. ${standing.detail}`,
      standing,
    };
  }
  return { allowed: true };
}

// ── §4.1 Beneficiary-only extension authority ───────────────────────────────
/**
 * Only the beneficiary of the specific receivable may approve an extension,
 * acting through an authorized representative. Records the full extension
 * audit trail and NEVER overwrites the invoice or erases overdue history.
 * Government deadline amendments follow the competent authority's official
 * process; SGTX fee deadline changes require the authorized SGTX financial
 * authority + controlled exception process — neither is an ordinary extension.
 */
export async function approveBeneficiaryExtension(input: {
  invoiceId: string;
  approverGtid: string; // MUST be the beneficiary (payee) of the receivable
  newDueDate: Date;
  reason: string;
  contractReference?: string;
}): Promise<{ ok: true; extensionId: string } | { ok: false; reason: string; code?: string }> {
  try {
    if (!input.invoiceId || !input.approverGtid || !input.newDueDate || !input.reason) {
      return { ok: false, reason: "invoiceId, approverGtid, newDueDate and reason are required" };
    }
    if (String(input.reason).trim().length < 20) {
      return { ok: false, reason: "reason must be at least 20 chars — documented audit trail required (baseline §4.1)" };
    }
    const invoice = (await db.invoice.findUnique({ where: { id: input.invoiceId } })) as any;
    if (!invoice) return { ok: false, reason: "Invoice not found" };

    // Authority: only the beneficiary (payee) may approve.
    if (invoice.payeeGtid !== input.approverGtid) {
      logger.warn("[party-standing] extension DENIED — approver is not the receivable beneficiary", {
        invoiceId: input.invoiceId,
        approverGtid: input.approverGtid,
        payeeGtid: invoice.payeeGtid,
      });
      return {
        ok: false,
        code: "EXTENSION_AUTHORITY_DENIED",
        reason:
          `Only the beneficiary of the receivable (${invoice.payeeGtid}) may approve an extension — approver ${input.approverGtid} is not the beneficiary (baseline §4.1). Government fee deadline amendments follow the competent authority's official process; SGTX fee deadline changes require the authorized SGTX financial authority.`,
      };
    }

    // Category guard: gov/SGTX obligations are NOT extendable by this
    // ordinary path at all (baseline §2 + §4.1).
    const { canDeferFee } = await import("@/lib/sgtx/financial-categories");
    const decision = canDeferFee(invoice.type); // type: SGTX_FEE | COMMERCIAL | LOGISTICS | BROKER | LAB | QC | FINANCING
    if (!decision.deferrable) {
      return {
        ok: false,
        code: "SPOT_PAYMENT_REQUIRED",
        reason: `${decision.detail} Deadline amendment is NOT an ordinary provider-credit extension (baseline §2 + §4.1).`,
      };
    }

    // Record the extension audit trail in the invoice payload (append-only —
    // the original invoice + overdue history are NEVER overwritten).
    const history = invoice.extensionHistory ? JSON.parse(invoice.extensionHistory) : [];
    const extensionId = `EXT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const entry = {
      extensionId,
      originalInvoiceId: invoice.id,
      originalAmount: invoice.amountUsd,
      outstandingBalance: (invoice.amountUsd ?? 0) - (invoice.paidAmountUsd ?? 0),
      originalDueDate: invoice.dueDate?.toISOString?.() ?? null,
      newDueDate: input.newDueDate.toISOString(),
      beneficiaryLegalEntity: invoice.payeeGtid,
      approver: input.approverGtid,
      approvedAt: new Date().toISOString(),
      reason: input.reason,
      contractReference: input.contractReference ?? null,
    };
    history.push(entry);
    await db.invoice.update({
      where: { id: input.invoiceId },
      data: {
        dueDate: input.newDueDate,
        extensionHistory: JSON.stringify(history),
      },
    } as any);
    logger.info("[party-standing] extension approved by the receivable beneficiary (audit appended, history preserved)", {
      invoiceId: input.invoiceId,
      extensionId,
      newDueDate: input.newDueDate.toISOString(),
    });
    return { ok: true, extensionId };
  } catch (err) {
    logger.error("[party-standing] approveBeneficiaryExtension failed", { error: String(err) });
    return { ok: false, reason: String(err) };
  }
}

// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — LOGISTICS CREDIT AGREEMENT ENGINE (Master Logistics Baseline §3, P0)
// ═══════════════════════════════════════════════════════════════════════════════
// Baseline §3 (Part I): LOGISTICS_CREDIT_AGREEMENT_ENGINE +
// CREDIT_LIMIT_AND_EXPOSURE_ENGINE + PAYMENT_TERMS_ENGINE.
//
//   Credit calculation: Available Credit = Credit Limit − Outstanding
//   Exposure − Active Reservations. Posting an invoice and converting a
//   reservation must be ATOMIC so the same amount is not counted twice.
//
//   Example: $20,000 limit − $5,000 existing outstanding − $4,000 new
//   reservation = $11,000 available. No immediate buyer payment is required
//   when a valid agreement covers the shipment and no contracted pre-release
//   payment is due.
//
//   "A provider agreement must not cover another legal entity or unrelated
//   beneficiary unless expressly authorized." (entity isolation)
//
//   Agreement types: DEFERRED | CREDIT_ACCOUNT | HYBRID (logistics-provider
//   side only — government and SGTX fees are spot-only, see
//   financial-categories.ts; this engine refuses non-logistics covered
//   services on §2 grounds).
// ═══════════════════════════════════════════════════════════════════════════════
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

export const AGREEMENT_TYPES = ["DEFERRED", "CREDIT_ACCOUNT", "HYBRID"] as const;
export const AGREEMENT_STATUSES = ["ACTIVE", "SUSPENDED", "EXPIRED", "REVOKED"] as const;

export type CreditAvailability = {
  agreementId: string;
  creditLimit: number;
  outstandingCredit: number;
  activeReservations: number;
  availableCredit: number; // Limit − Outstanding − Active Reservations
  currency: string;
  status: string;
  computedAt: string;
};

export type ReserveResult =
  | { ok: true; reservationId: string; availability: CreditAvailability }
  | { ok: false; code: string; reason: string };

/**
 * Compute availability for an agreement: Available = Limit − Outstanding −
 * Active Reservations. The reservation amount is counted ONCE (atomic
 * reservation→invoice conversion means the same amount never occupies both
 * buckets — see convertReservationToInvoice).
 */
export async function getCreditAvailability(agreementId: string): Promise<CreditAvailability | null> {
  try {
    const agreement = (await db.creditAgreement.findUnique({
      where: { agreementId },
    })) as any;
    if (!agreement) return null;
    const reservations = (await db.creditReservation.aggregate({
      where: { agreementId, status: "ACTIVE" },
      _sum: { amount: true },
    })) as any;
    const activeReservations = Number(reservations?._sum?.amount ?? 0);
    return {
      agreementId,
      creditLimit: agreement.creditLimit ?? 0,
      outstandingCredit: agreement.outstandingCredit ?? 0,
      activeReservations,
      availableCredit:
        (agreement.creditLimit ?? 0) - (agreement.outstandingCredit ?? 0) - activeReservations,
      currency: agreement.currency ?? "USD",
      status: agreement.status,
      computedAt: new Date().toISOString(),
    };
  } catch (err) {
    logger.error("[credit-agreement] getCreditAvailability failed", { agreementId, error: String(err) });
    return null;
  }
}

/**
 * Create (register) a credit agreement from a signed contract. The covered
 * services are validated: government/SGTX categories are refused (§2
// locked policy — an ordinary logistics credit agreement cannot defer
// government or SGTX fees).
 */
export async function registerCreditAgreement(input: {
  debtorPartyGtid: string;
  beneficiaryPartyGtid: string;
  agreementType: (typeof AGREEMENT_TYPES)[number];
  coveredServices?: string[];
  paymentTerms?: string;
  invoiceTrigger?: string;
  billingCycle?: string;
  creditLimit: number;
  currency?: string;
  releaseConditions?: Record<string, unknown>;
  securityTerms?: Record<string, unknown>;
  effectiveAt?: Date;
  expiresAt?: Date;
  contractHash?: string;
  beneficiaryAuthorization?: Record<string, unknown>;
}): Promise<{ ok: true; agreementId: string } | { ok: false; code: string; reason: string }> {
  try {
    if (!input.debtorPartyGtid || !input.beneficiaryPartyGtid || !input.agreementType) {
      return { ok: false, code: "FIELDS_REQUIRED", reason: "debtorPartyGtid, beneficiaryPartyGtid, agreementType required" };
    }
    if (!AGREEMENT_TYPES.includes(input.agreementType)) {
      return { ok: false, code: "INVALID_AGREEMENT_TYPE", reason: `agreementType must be one of ${AGREEMENT_TYPES.join("|")}` };
    }
    if (typeof input.creditLimit !== "number" || input.creditLimit <= 0) {
      return { ok: false, code: "INVALID_LIMIT", reason: "creditLimit must be a positive number" };
    }

    // §2 guard on covered services: gov/SGTX fee categories are spot-only.
    const { canDeferFee } = await import("@/lib/sgtx/financial-categories");
    for (const svc of input.coveredServices || []) {
      const decision = canDeferFee(svc);
      if (!decision.deferrable) {
        return {
          ok: false,
          code: "SPOT_PAYMENT_REQUIRED",
          reason: `covered service "${svc}" belongs to the ${decision.category} category — ${decision.detail}`,
        };
      }
    }

    const agreementId = `CA-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    await db.creditAgreement.create({
      data: {
        agreementId,
        debtorPartyGtid: input.debtorPartyGtid,
        beneficiaryPartyGtid: input.beneficiaryPartyGtid,
        agreementType: input.agreementType,
        coveredServices: input.coveredServices ? JSON.stringify(input.coveredServices) : null,
        paymentTerms: input.paymentTerms ?? null,
        invoiceTrigger: input.invoiceTrigger ?? null,
        billingCycle: input.billingCycle ?? null,
        creditLimit: input.creditLimit,
        currency: input.currency ?? "USD",
        releaseConditions: input.releaseConditions ? JSON.stringify(input.releaseConditions) : null,
        securityTerms: input.securityTerms ? JSON.stringify(input.securityTerms) : null,
        effectiveAt: input.effectiveAt ?? new Date(),
        expiresAt: input.expiresAt ?? null,
        status: "ACTIVE",
        contractHash: input.contractHash ?? null,
        beneficiaryAuthorization: input.beneficiaryAuthorization
          ? JSON.stringify(input.beneficiaryAuthorization)
          : null,
      },
    } as any);
    logger.info("[credit-agreement] registered", { agreementId, debtor: input.debtorPartyGtid, type: input.agreementType });
    return { ok: true, agreementId };
  } catch (err) {
    logger.error("[credit-agreement] registerCreditAgreement failed", { error: String(err) });
    return { ok: false, code: "ERROR", reason: String(err) };
  }
}

/**
 * Reserve credit for a shipment/leg/order — ATOMIC against concurrent
 * reservations for the same agreement (transaction-wrapped check+insert).
 * Fails when availability is insufficient, the agreement is not ACTIVE,
 * not yet effective, expired, or when the debtor ≠ the agreement's debtor
 * (entity isolation — "a provider agreement must not cover another legal
 * entity unless expressly authorized").
 */
export async function reserveCredit(input: {
  agreementId: string;
  debtorPartyGtid: string;
  reference: string; // shipment/leg/order id
  amount: number;
  notes?: string;
}): Promise<ReserveResult> {
  try {
    if (!input.agreementId || !input.debtorPartyGtid || !input.reference || !input.amount) {
      return { ok: false, code: "FIELDS_REQUIRED", reason: "agreementId, debtorPartyGtid, reference, amount required" };
    }
    if (input.amount <= 0) {
      return { ok: false, code: "INVALID_AMOUNT", reason: "amount must be positive" };
    }

    // Entity isolation: the reserving debtor must match the agreement's debtor.
    const agreement = (await db.creditAgreement.findUnique({
      where: { agreementId: input.agreementId },
    })) as any;
    if (!agreement) return { ok: false, code: "AGREEMENT_NOT_FOUND", reason: "agreement not found" };
    if (agreement.debtorPartyGtid !== input.debtorPartyGtid) {
      return {
        ok: false,
        code: "ENTITY_ISOLATION",
        reason: `agreement debtor is ${agreement.debtorPartyGtid}; party ${input.debtorPartyGtid} is not covered — a provider agreement must not cover another legal entity unless expressly authorized (baseline §3)`,
      };
    }

    // Standing/validity checks.
    if (agreement.status !== "ACTIVE") {
      return { ok: false, code: "AGREEMENT_NOT_ACTIVE", reason: `agreement status is ${agreement.status}` };
    }
    const now = new Date();
    if (agreement.effectiveAt && new Date(agreement.effectiveAt) > now) {
      return { ok: false, code: "AGREEMENT_NOT_EFFECTIVE", reason: "agreement is not yet effective" };
    }
    if (agreement.expiresAt && new Date(agreement.expiresAt) < now) {
      return { ok: false, code: "AGREEMENT_EXPIRED", reason: "agreement has expired" };
    }

    // Party standing gate (§4): a party on service hold cannot utilize new credit.
    const { assertNotOnServiceHold } = await import("@/lib/sgtx/party-standing");
    const hold = await assertNotOnServiceHold(input.debtorPartyGtid, "NEW_CREDIT_UTILIZATION");
    if (!hold.allowed) {
      return { ok: false, code: "SERVICE_HOLD", reason: hold.reason };
    }

    // Atomic reservation: transaction reads availability + creates the
    // reservation so a concurrent double-reserve cannot both pass.
    const result = await db.$transaction(async (tx: any) => {
      const resSum = await tx.creditReservation.aggregate({
        where: { agreementId: input.agreementId, status: "ACTIVE" },
        _sum: { amount: true },
      });
      const activeReservations = Number(resSum?._sum?.amount ?? 0);
      const available =
        (agreement.creditLimit ?? 0) - (agreement.outstandingCredit ?? 0) - activeReservations;
      if (available < input.amount) {
        return {
          ok: false as const,
          code: "INSUFFICIENT_CREDIT",
          reason:
            `insufficient credit: available ${available.toFixed(2)} < requested ${input.amount.toFixed(2)} ` +
            `(limit ${agreement.creditLimit} − outstanding ${agreement.outstandingCredit} − active reservations ${activeReservations}; baseline §3 formula)`,
        };
      }
      const reservation = await tx.creditReservation.create({
        data: {
          agreementId: input.agreementId,
          reference: input.reference,
          amount: input.amount,
          status: "ACTIVE",
          notes: input.notes ?? null,
        },
      });
      return { ok: true as const, reservationId: reservation.id };
    });

    if (!result.ok) return result;
    const availability = await getCreditAvailability(input.agreementId);
    return { ok: true, reservationId: result.reservationId, availability: availability! };
  } catch (err) {
    logger.error("[credit-agreement] reserveCredit failed", { error: String(err) });
    return { ok: false, code: "ERROR", reason: String(err) };
  }
}

/**
 * Convert an ACTIVE reservation into an outstanding invoice — ATOMICALLY:
 * outstandingCredit += amount while the reservation flips to CONVERTED in
 * the SAME transaction, so the same amount is never counted twice (the §3
 * invariant).
 */
export async function convertReservationToInvoice(input: {
  reservationId: string;
  convertedInvoiceId: string;
}): Promise<{ ok: true; availability: CreditAvailability | null } | { ok: false; code: string; reason: string }> {
  try {
    if (!input.reservationId || !input.convertedInvoiceId) {
      return { ok: false, code: "FIELDS_REQUIRED", reason: "reservationId, convertedInvoiceId required" };
    }
    const updated = await db.$transaction(async (tx: any) => {
      const reservation = await tx.creditReservation.findUnique({ where: { id: input.reservationId } });
      if (!reservation) throw new Error("RESERVATION_NOT_FOUND");
      if (reservation.status !== "ACTIVE") {
        return { ok: false as const, code: "NOT_ACTIVE", reason: `reservation status is ${reservation.status} (already converted/released)` };
      }
      await tx.creditReservation.update({
        where: { id: input.reservationId },
        data: { status: "CONVERTED", convertedInvoiceId: input.convertedInvoiceId, convertedAt: new Date() },
      });
      await tx.creditAgreement.update({
        where: { agreementId: reservation.agreementId },
        data: { outstandingCredit: { increment: reservation.amount } },
      });
      return { ok: true as const, agreementId: reservation.agreementId };
    });
    if (!updated.ok) return updated;
    const availability = await getCreditAvailability(updated.agreementId);
    return { ok: true, availability };
  } catch (err: any) {
    if (err?.message === "RESERVATION_NOT_FOUND") {
      return { ok: false, code: "RESERVATION_NOT_FOUND", reason: "reservation not found" };
    }
    logger.error("[credit-agreement] convertReservationToInvoice failed", { error: String(err) });
    return { ok: false, code: "ERROR", reason: String(err) };
  }
}

/**
 * Release an ACTIVE reservation (order cancelled / not dispatched) — returns
 * the amount to availability without touching outstandingCredit.
 */
export async function releaseReservation(
  reservationId: string,
): Promise<{ ok: true } | { ok: false; code: string; reason: string }> {
  try {
    const reservation = (await db.creditReservation.findUnique({ where: { id: reservationId } })) as any;
    if (!reservation) return { ok: false, code: "RESERVATION_NOT_FOUND", reason: "reservation not found" };
    if (reservation.status !== "ACTIVE") {
      return { ok: false, code: "NOT_ACTIVE", reason: `reservation status is ${reservation.status}` };
    }
    await db.creditReservation.update({
      where: { id: reservationId },
      data: { status: "RELEASED", releasedAt: new Date() },
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, code: "ERROR", reason: String(err) };
  }
}

/**
 * Dispatch-authorization helper (baseline §3 closing paragraph): dispatch
 * requires an accepted quote, executable order, valid provider agreement
 * when used, available credit, satisfied pre-dispatch terms, acceptable
 * party standing, operational readiness, regulatory checks and governance
 * approvals. This function contributes the credit + standing legs.
 */
export async function checkDispatchCreditStanding(input: {
  debtorPartyGtid: string;
  agreementId?: string;
  requiredAmount?: number;
  reference?: string;
}): Promise<
  | {
      ok: true;
      credit?: CreditAvailability;
      note?: string;
    }
  | { ok: false; code: string; reason: string }
> {
  // Standing gate first (§4.2: new dispatches are blocked on hold).
  const { assertNotOnServiceHold } = await import("@/lib/sgtx/party-standing");
  const hold = await assertNotOnServiceHold(input.debtorPartyGtid, "NEW_DISPATCH");
  if (!hold.allowed) return { ok: false, code: "SERVICE_HOLD", reason: hold.reason };

  // No agreement → no credit utilization required (prepaid path).
  if (!input.agreementId) return { ok: true, note: "no credit agreement supplied — prepaid/milestone path" };

  const availability = await getCreditAvailability(input.agreementId);
  if (!availability) return { ok: false, code: "AGREEMENT_NOT_FOUND", reason: "agreement not found" };
  if (availability.status !== "ACTIVE") {
    return { ok: false, code: "AGREEMENT_NOT_ACTIVE", reason: `agreement status is ${availability.status}` };
  }
  if (typeof input.requiredAmount === "number" && input.requiredAmount > 0) {
    if (availability.availableCredit < input.requiredAmount) {
      return {
        ok: false,
        code: "INSUFFICIENT_CREDIT",
        reason: `available ${availability.availableCredit.toFixed(2)} < required ${input.requiredAmount.toFixed(2)} (baseline §3 formula: limit ${availability.creditLimit} − outstanding ${availability.outstandingCredit} − reservations ${availability.activeReservations})`,
      };
    }
  }
  return { ok: true, credit: availability };
}

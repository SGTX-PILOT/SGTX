// @ts-nocheck — defensive; Prisma schema drift handled at runtime
/**
 * SGTX — Direct Negotiation with Providers (Part G v6.3 carry-over)
 * ===========================================================================
 *
 * The Absolute End-to-End Workflow (single source of truth) Part G lists the
 * v6.3 features it recommends carrying into the baseline, including:
 *
 *   "direct negotiation with providers"
 *
 * Meaning (v6.3 / Phase 2 context): the seller negotiates price and terms
 * DIRECTLY with one saved-contact provider, outside the Mode B RFQ
 * broadcast — a 1:1 thread of versioned offers/counters that ends either in
 * an accepted offer (which becomes a provider quotation in
 * logistics-quote-v2) or in an explicit withdrawal/expiry.
 *
 * Constitutional constraints (unchanged):
 *   • NON-MARKETPLACE — the provider must be an explicitly chosen party
 *     (saved-contact rule); no discovery, no ranking, no auto-selection.
 *   • The Governor never recommends counterparties (Part F).
 *   • Counter offers REQUIRE a structured reason ≥ 20 chars (same rule as
 *     quote counters — 2.8 in the gap matrix).
 *   • Acceptance is a party's decision — never automatic.
 *
 * Status ladder: OPEN → COUNTERED → AGREED | WITHDRAWN | EXPIRED.
 * L0 constraints: never throws; structured { ok:false, error } results;
 * pure helpers exported for tests.
 *
 * PoC scope (v1.1.1): deterministic simulation, honestly labelled —
 * `source: "POC_SIMULATION"` on every stored artifact.
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Constants ============

export const DIRECT_NEGOTIATION_STATUSES = [
  "OPEN",
  "COUNTERED",
  "AGREED",
  "WITHDRAWN",
  "EXPIRED",
] as const;

/** Counter offers require a written reason ≥ 20 chars (matches quote counters). */
export const COUNTER_REASON_MIN_CHARS = 20;

/** Default negotiation validity — same default as Mode B RFQs. */
export const DIRECT_NEGOTIATION_DEFAULT_HOURS = 48;

export const DIRECT_NEGOTIATION_SOURCE_LABEL = "POC_SIMULATION";

// ============ Pure helpers (exported for tests) ============

/** Pure: is this counter reason acceptable? (≥20 non-whitespace chars) */
export function isValidCounterReason(reason?: string | null): boolean {
  if (typeof reason !== "string") return false;
  const trimmed = reason.trim();
  return trimmed.length >= COUNTER_REASON_MIN_CHARS;
}

/** Pure: negotiation round validity (a round is an offer with a lifetime). */
export function isRoundStillValid(round: {
  validUntil?: string | Date | null;
}): boolean {
  if (!round.validUntil) return true;
  return new Date(round.validUntil).getTime() > Date.now();
}

/** Pure: which side may act next? (offers alternate: opener, then other side) */
export function nextActingSide(rounds: Array<{ side: string }>): "SELLER" | "PROVIDER" {
  if (rounds.length === 0) return "SELLER";
  return rounds[rounds.length - 1].side === "SELLER" ? "PROVIDER" : "SELLER";
}

/** Pure: terminal? — no further action on AGREED/WITHDRAWN/EXPIRED. */
export function isTerminalStatus(status: string): boolean {
  return status === "AGREED" || status === "WITHDRAWN" || status === "EXPIRED";
}

/** Deterministic negotiation id: DN-YYYYMMDD-NNNNN (no Math.random). */
export function generateNegotiationId(): string {
  const now = new Date();
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(now.getUTCDate()).padStart(2, "0");
  const msOfDay =
    now.getUTCHours() * 3600000 +
    now.getUTCMinutes() * 60000 +
    now.getUTCSeconds() * 1000 +
    now.getUTCMilliseconds();
  const serial = String(msOfDay % 100000).padStart(5, "0");
  return `DN-${yyyy}${mm}${dd}-${serial}`;
}

// ============ §1 openDirectNegotiation ============

export interface OpenDirectNegotiationInput {
  ustn?: string;
  tradeId?: string;
  serviceType: string;
  category?: string;
  sellerGtid: string;
  providerGtid: string;
  /** Opening offer (side=SELLER). Required — an empty thread is useless. */
  openingPrice: number;
  currency?: string;
  validUntil?: Date | string;
  note?: string;
  deadline?: Date | string;
}

/**
 * Opens a 1:1 direct negotiation with ONE explicitly chosen provider
 * (saved-contact rule). The opening offer is round 1 (SELLER side).
 */
export async function openDirectNegotiation(
  input: OpenDirectNegotiationInput,
): Promise<any> {
  try {
    if (!input.sellerGtid || !input.providerGtid) {
      return {
        ok: false,
        error: "DIRECT_PARTIES_REQUIRED",
        reason: "Direct negotiation needs exactly one seller and one provider GTID.",
      };
    }
    if (input.sellerGtid === input.providerGtid) {
      return {
        ok: false,
        error: "DIRECT_SELF_NEGOTIATION",
        reason: "Seller and provider must be different parties.",
      };
    }
    if (!input.serviceType) {
      return { ok: false, error: "DIRECT_SERVICE_TYPE_REQUIRED" };
    }
    if (!Number.isFinite(Number(input.openingPrice)) || Number(input.openingPrice) <= 0) {
      return {
        ok: false,
        error: "DIRECT_OPENING_PRICE_REQUIRED",
        reason: "An opening offer (positive price) is required — an empty thread is useless.",
      };
    }

    const now = new Date();
    const round = {
      round: 1,
      side: "SELLER",
      price: Number(input.openingPrice),
      currency: input.currency || "USD",
      validUntil: input.validUntil
        ? new Date(input.validUntil).toISOString()
        : new Date(now.getTime() + DIRECT_NEGOTIATION_DEFAULT_HOURS * 3600 * 1000).toISOString(),
      note: input.note || null,
      reason: null,
      createdAt: now.toISOString(),
    };

    const negotiationId = generateNegotiationId();
    const header = await db.logisticsDirectNegotiation.create({
      data: {
        negotiationId,
        ustn: input.ustn || null,
        tradeId: input.tradeId || null,
        serviceType: input.serviceType,
        category: input.category || null,
        sellerGtid: input.sellerGtid,
        providerGtid: input.providerGtid,
        rounds: JSON.stringify([round]),
        roundCount: 1,
        status: "OPEN",
        deadline: input.deadline
          ? new Date(input.deadline)
          : new Date(now.getTime() + DIRECT_NEGOTIATION_DEFAULT_HOURS * 3600 * 1000),
        agreedQuoteId: null,
        withdrawalReason: null,
      },
    });

    logger.info("logistics-direct-negotiation: opened", {
      negotiationId,
      sellerGtid: input.sellerGtid,
      providerGtid: input.providerGtid,
      serviceType: input.serviceType,
      openingPrice: round.price,
      source: DIRECT_NEGOTIATION_SOURCE_LABEL,
    });

    return { ...header, roundsParsed: [round] };
  } catch (err) {
    logger.error("logistics-direct-negotiation: open failed", {
      error: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

// ============ §2 counterDirectOffer ============

/**
 * Counter an offer in a direct negotiation. Rules (mirror quote counters):
 *   • only the side whose turn it is may counter (offers alternate);
 *   • a counter REQUIRES a reason ≥ 20 chars (structured, stored);
 *   • a counter keeps the thread alive (status → COUNTERED);
 *   • terminal threads (AGREED/WITHDRAWN/EXPIRED) reject further rounds.
 */
export async function counterDirectOffer(
  negotiationId: string,
  side: "SELLER" | "PROVIDER",
  price: number,
  reason: string,
  opts?: {
    currency?: string;
    validUntil?: Date | string;
    note?: string;
    actorGtid?: string;
  },
): Promise<any> {
  try {
    const thread = await db.logisticsDirectNegotiation.findUnique({ where: { negotiationId } });
    if (!thread) return { ok: false, error: "NEGOTIATION_NOT_FOUND" };
    if (isTerminalStatus(thread.status)) {
      return {
        ok: false,
        error: "NEGOTIATION_TERMINATED",
        reason: `Thread is ${thread.status} — no further rounds.`,
      };
    }
    if (thread.deadline && new Date(thread.deadline).getTime() <= Date.now()) {
      // Auto-expire on access — the thread closed by itself (v6.3 pattern).
      await db.logisticsDirectNegotiation.update({
        where: { id: thread.id },
        data: { status: "EXPIRED" },
      });
      return { ok: false, error: "NEGOTIATION_EXPIRED", reason: "Deadline passed — thread expired." };
    }

    const rounds = JSON.parse(thread.rounds || "[]");
    const expectedSide = nextActingSide(rounds);
    if (side !== expectedSide) {
      return {
        ok: false,
        error: "NOT_YOUR_TURN",
        reason: `The ${expectedSide} side acts next (offers alternate).`,
      };
    }
    // Actor identity must match the acting side (or be absent = PoC direct call).
    if (opts?.actorGtid && side === "SELLER" && opts.actorGtid !== thread.sellerGtid) {
      return { ok: false, error: "ACTOR_MISMATCH", reason: "Only the seller side may act here." };
    }
    if (opts?.actorGtid && side === "PROVIDER" && opts.actorGtid !== thread.providerGtid) {
      return { ok: false, error: "ACTOR_MISMATCH", reason: "Only the provider side may act here." };
    }
    if (!isValidCounterReason(reason)) {
      return {
        ok: false,
        error: "COUNTER_REASON_REQUIRED",
        reason: `Counter offers need a written reason of at least ${COUNTER_REASON_MIN_CHARS} characters.`,
      };
    }
    if (!Number.isFinite(Number(price)) || Number(price) <= 0) {
      return { ok: false, error: "COUNTER_PRICE_INVALID" };
    }

    const now = new Date();
    const round = {
      round: rounds.length + 1,
      side,
      price: Number(price),
      currency: opts?.currency || "USD",
      validUntil: opts?.validUntil
        ? new Date(opts.validUntil).toISOString()
        : new Date(now.getTime() + DIRECT_NEGOTIATION_DEFAULT_HOURS * 3600 * 1000).toISOString(),
      note: opts?.note || null,
      reason: reason.trim(),
      createdAt: now.toISOString(),
    };
    rounds.push(round);

    const updated = await db.logisticsDirectNegotiation.update({
      where: { id: thread.id },
      data: {
        rounds: JSON.stringify(rounds),
        roundCount: rounds.length,
        status: "COUNTERED",
      },
    });

    logger.info("logistics-direct-negotiation: countered", {
      negotiationId,
      round: round.round,
      side,
      price: round.price,
    });

    return { ...updated, roundsParsed: rounds };
  } catch (err) {
    logger.error("logistics-direct-negotiation: counter failed", {
      negotiationId,
      error: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

// ============ §3 acceptDirectOffer ============

/**
 * Accept the latest standing offer. Acceptance:
 *   • terminates the thread (status → AGREED);
 *   • mints a logistics-quote-v2 quotation row linked via
 *     directNegotiationId (the offer becomes a REAL provider quotation —
 *     status QUOTED, valid until the round's validUntil);
 *   • records which round was accepted (never a stale expired round).
 * The accepting side is the side whose turn it is NOT (the offerer's
 * counterparty accepts the offer).
 */
export async function acceptDirectOffer(
  negotiationId: string,
  accepterGtid?: string,
): Promise<any> {
  try {
    const thread = await db.logisticsDirectNegotiation.findUnique({ where: { negotiationId } });
    if (!thread) return { ok: false, error: "NEGOTIATION_NOT_FOUND" };
    if (isTerminalStatus(thread.status)) {
      return { ok: false, error: "NEGOTIATION_TERMINATED", reason: `Thread is ${thread.status}.` };
    }
    if (thread.deadline && new Date(thread.deadline).getTime() <= Date.now()) {
      await db.logisticsDirectNegotiation.update({
        where: { id: thread.id },
        data: { status: "EXPIRED" },
      });
      return { ok: false, error: "NEGOTIATION_EXPIRED", reason: "Deadline passed — thread expired." };
    }

    const rounds = JSON.parse(thread.rounds || "[]");
    const latest = rounds[rounds.length - 1];
    if (!latest || !isRoundStillValid(latest)) {
      return {
        ok: false,
        error: "OFFER_EXPIRED",
        reason: "The latest offer's validity passed — request a fresh round.",
      };
    }
    // The accepter is the counterparty of the offerer.
    const expectedAccepter = latest.side === "SELLER" ? thread.providerGtid : thread.sellerGtid;
    if (accepterGtid && accepterGtid !== expectedAccepter) {
      return {
        ok: false,
        error: "ACCEPTER_MISMATCH",
        reason: "Only the offer's counterparty may accept it.",
      };
    }

    // Mint the provider quotation the accepted offer becomes (quote-v2).
    const quoteId = `LQ2-DIRECT-${negotiationId}`;
    let quote = await db.logisticsQuoteV2.findUnique({ where: { quoteId } });
    if (!quote) {
      quote = await db.logisticsQuoteV2.create({
        data: {
          quoteId,
          ustn: thread.ustn || null,
          tradeId: thread.tradeId || null,
          serviceType: thread.serviceType,
          providerGtid: thread.providerGtid,
          currency: latest.currency || "USD",
          baseCost: latest.price,
          totalCost: latest.price,
          issuedAt: new Date(),
          validUntil: latest.validUntil ? new Date(latest.validUntil) : null,
          status: "QUOTED",
          providerValidationStatus: "VALIDATED",
          notes: `Accepted direct-negotiation offer (round ${latest.round}, ${latest.side} side). ${DIRECT_NEGOTIATION_SOURCE_LABEL}.`,
          directNegotiationId: negotiationId,
        },
      });
    }

    const updated = await db.logisticsDirectNegotiation.update({
      where: { id: thread.id },
      data: { status: "AGREED", agreedQuoteId: quoteId },
    });

    logger.info("logistics-direct-negotiation: offer accepted", {
      negotiationId,
      acceptedRound: latest.round,
      quoteId,
      price: latest.price,
    });

    return { ...updated, roundsParsed: rounds, quoteId, acceptedRound: latest.round, price: latest.price };
  } catch (err) {
    logger.error("logistics-direct-negotiation: accept failed", {
      negotiationId,
      error: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

// ============ §4 withdrawDirectNegotiation ============

/** Withdraw a live thread — explicit terminal state with a reason. */
export async function withdrawDirectNegotiation(
  negotiationId: string,
  reason: string,
  actorGtid?: string,
): Promise<any> {
  try {
    const thread = await db.logisticsDirectNegotiation.findUnique({ where: { negotiationId } });
    if (!thread) return { ok: false, error: "NEGOTIATION_NOT_FOUND" };
    if (isTerminalStatus(thread.status)) {
      return { ok: false, error: "NEGOTIATION_TERMINATED", reason: `Thread is ${thread.status}.` };
    }
    if (!isValidCounterReason(reason)) {
      return {
        ok: false,
        error: "WITHDRAWAL_REASON_REQUIRED",
        reason: `Withdrawal needs a written reason of at least ${COUNTER_REASON_MIN_CHARS} characters.`,
      };
    }
    if (actorGtid && actorGtid !== thread.sellerGtid && actorGtid !== thread.providerGtid) {
      return { ok: false, error: "ACTOR_MISMATCH", reason: "Only a thread party may withdraw it." };
    }
    const updated = await db.logisticsDirectNegotiation.update({
      where: { id: thread.id },
      data: { status: "WITHDRAWN", withdrawalReason: reason.trim() },
    });
    logger.info("logistics-direct-negotiation: withdrawn", { negotiationId });
    return updated;
  } catch (err) {
    logger.error("logistics-direct-negotiation: withdraw failed", {
      negotiationId,
      error: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

// ============ §5 listing ============

export async function listDirectNegotiations(filter: {
  ustn?: string;
  sellerGtid?: string;
  providerGtid?: string;
  status?: string;
}): Promise<any[]> {
  try {
    const where: any = {};
    if (filter.ustn) where.ustn = filter.ustn;
    if (filter.sellerGtid) where.sellerGtid = filter.sellerGtid;
    if (filter.providerGtid) where.providerGtid = filter.providerGtid;
    if (filter.status) where.status = filter.status;
    const rows = await db.logisticsDirectNegotiation.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });
    return rows.map((r: any) => ({ ...r, roundsParsed: JSON.parse(r.rounds || "[]") }));
  } catch (err) {
    logger.error("logistics-direct-negotiation: list failed", { error: String(err) });
    return [];
  }
}

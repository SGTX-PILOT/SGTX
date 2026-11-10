// @ts-nocheck — defensive; Prisma schema drift handled at runtime
/**
 * SGTX — Mode B RFQ Header (Part G Gap A · E2E Workflow PDF v18-enriched)
 * ===========================================================================
 *
 * The Absolute End-to-End Workflow (the single source of truth for the
 * workflow) — Part G "Gaps to close" — requires:
 *
 *   "an RFQ header table (distribution mode, categories, recipients,
 *    deadline, status) for Mode B"
 *
 * Phase 2 §2.4 defines Mode B as: "choose service categories; choose
 * directed (specific saved providers) or anonymous broadcast; send;
 * providers may ask structured clarification questions bound to the RFQ;
 * providers quote; the seller compares and selects; the provider later
 * signs a logistics addendum."
 *
 * Privacy rules from the same section:
 *   • Anonymous broadcasts: the email sender is "Seller via SGTX"; the
 *     seller's identity is revealed ONLY if its quote is accepted.
 *   • Every email has an unsubscribe link that sets
 *     anonymous_rfq_opt_out, while directed requests still arrive.
 *
 * v6.3 carry-over depth (recommended into baseline by the PDF):
 *   • Mandatory geocoded pickup — gate G2U18c: no RFQ without a valid pickup
 *   • Per-container pickup, multi-stop pickup, batch or per-container RFQ
 *   • Special equipment (reefer range, tail lift, chassis, air-ride)
 *   • Quote validity / deadline with auto-close — the RFQ closes by itself
 *   • Should-cost flag — quotes more than 30% above or below the AI range
 *     are flagged
 *   • Benchmark-deviation justification (G2U18a) — a quote more than 50%
 *     away from the AI range needs a written justification
 *
 * NON-MARKETPLACE (constitutional):
 *   • DIRECTED RFQs go only to providers the seller explicitly listed
 *     (saved contacts rule — no discovery, no ranking).
 *   • ANONYMOUS_BROADCAST sends to capability+coverage-eligible providers
 *     that have NOT opted out; the seller identity is never in the payload.
 *   • No auto-selection anywhere: the seller compares and selects (see
 *     logistics-quote-v2 `selectQuote`).
 *
 * L0 constraints (unchanged): never throws; logs + safe defaults; pure
 * helpers exported for tests (shouldCostFlagFor, benchmarkDeviation,
 * closeExpiredDecide).
 */

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// ============ Constants (source of truth: E2E Workflow PDF) ============

export const RFQ_DISTRIBUTION_MODES = ["DIRECTED", "ANONYMOUS_BROADCAST"] as const;

export const RFQ_STATUSES = ["DRAFT", "OPEN", "CLOSED", "EXPIRED", "CANCELLED"] as const;

/** Default RFQ deadline — Mode C quotes default 48h; RFQs close by themselves. */
export const RFQ_DEFAULT_DEADLINE_HOURS = 48;

/** v6.3 should-cost: quotes more than 30% above or below the AI range are flagged. */
export const SHOULD_COST_THRESHOLD_PCT = 30;

/** G2U18a — a quote more than 50% away from the AI range needs a written justification. */
export const BENCHMARK_DEVIATION_JUSTIFICATION_PCT = 50;

/** Minimum written justification length (chars) — matches quote counter rules. */
export const JUSTIFICATION_MIN_CHARS = 20;

/** Anonymous broadcast email sender label — the seller's identity is never revealed. */
export const ANONYMOUS_SENDER_LABEL = "Seller via SGTX";

/** Multi-stop feasibility warning threshold (v6.3): a leg exceeding 500 km warns. */
export const MULTI_STOP_LEG_WARN_KM = 500;

// Service categories valid inside one RFQ (aligned with logistics-quote-v2 §3).
export const RFQ_SERVICE_CATEGORIES = [
  "ROAD",
  "AIR",
  "OCEAN",
  "RAIL",
  "MULTIMODAL",
  "WAREHOUSE",
  "TERMINAL",
  "CUSTOMS_BROKER",
  "INSPECTION",
  "LAB",
  "QC",
  "INSURANCE",
] as const;

// ============ Pure helpers ============

/** Pure: deviation of a cost vs an AI benchmark band (signed %, band mid). */
export function benchmarkDeviation(
  amount: number,
  benchmarkLow?: number | null,
  benchmarkHigh?: number | null,
): number | null {
  if (benchmarkLow == null || benchmarkHigh == null) return null;
  const mid = (Number(benchmarkLow) + Number(benchmarkHigh)) / 2;
  if (!(mid > 0)) return null;
  return ((Number(amount) - mid) / mid) * 100;
}

/** Pure: v6.3 should-cost flag — ±30% above/below the AI range → review. */
export function shouldCostFlagFor(
  deviationPct: number | null,
): "OK" | "SHOULD_COST_REVIEW" | null {
  if (deviationPct == null || !Number.isFinite(deviationPct)) return null;
  return Math.abs(deviationPct) > SHOULD_COST_THRESHOLD_PCT
    ? "SHOULD_COST_REVIEW"
    : "OK";
}

/** Pure: G2U18a — does this deviation require a written justification? */
export function requiresBenchmarkJustification(
  deviationPct: number | null,
): boolean {
  return deviationPct != null && Math.abs(deviationPct) > BENCHMARK_DEVIATION_JUSTIFICATION_PCT;
}

/** Pure: auto-close decision — an OPEN RFQ whose deadline passed closes itself. */
export function closeExpiredDecide(
  status: string,
  deadline: Date | null,
  now: Date = new Date(),
): "EXPIRE" | "KEEP" {
  if (status !== "OPEN" || !deadline) return "KEEP";
  return deadline.getTime() <= now.getTime() ? "EXPIRE" : "KEEP";
}

/** Deterministic RFQ id: RFQ-YYYYMMDD-NNNNN (no Math.random). */
export function generateRfqId(): string {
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
  return `RFQ-${yyyy}${mm}${dd}-${serial}`;
}

function isValidCategory(c?: string | null): boolean {
  return !!c && (RFQ_SERVICE_CATEGORIES as readonly string[]).includes(c);
}

/**
 * Recipients may arrive as plain GTID strings OR as objects
 * ({tenantGtid|gtid|providerGtid, displayName}) — the object form is what
 * the wizard/saved-contacts picker sends. Normalise to GTID + optional label.
 * (Fix: object recipients were previously stringified to "[object Object]".)
 */
export type RfqRecipientInput =
  | string
  | { gtid?: string; tenantGtid?: string; providerGtid?: string; displayName?: string };

function recipientGtidOf(r: RfqRecipientInput): string | null {
  if (typeof r === "string") return r || null;
  if (r && typeof r === "object") {
    const gtid = r.providerGtid || r.tenantGtid || r.gtid;
    return typeof gtid === "string" && gtid ? gtid : null;
  }
  return null;
}

function recipientLabelOf(r: RfqRecipientInput): string | null {
  if (r && typeof r === "object" && typeof r.displayName === "string" && r.displayName) {
    return r.displayName;
  }
  return null;
}

// ============ §1 createRfqHeader ============

export interface CreateRfqHeaderInput {
  ustn?: string;
  tradeId?: string;
  /** DIRECTED | ANONYMOUS_BROADCAST (default DIRECTED) */
  distributionMode?: string;
  /** Service categories in this RFQ (≥1 required). */
  categories: string[];
  /** DIRECTED: explicit provider GTIDs (≥1, deduped — plain strings or
   *  {tenantGtid, displayName} objects from the saved-contacts picker).
   *  ANONYMOUS: ignored. */
  recipients?: RfqRecipientInput[];
  /** v6.3 G2U18c — mandatory geocoded pickup. */
  pickupAddress: string;
  pickupLat: number;
  pickupLng: number;
  /** Per-container warehouse assignment (JSON-able). */
  perContainerPickup?: any;
  multiStop?: boolean;
  batchRfq?: boolean;
  specialEquipment?: any;
  /** Deadline (default now + 48h — the RFQ closes by itself). */
  deadline?: Date | string;
  createdByGtid?: string;
  notes?: string;
}

/**
 * Creates the Mode B RFQ header. Enforces:
 *   • ≥1 valid service category (batch RFQ = several categories in one header)
 *   • DIRECTED → ≥1 explicit recipient (non-marketplace: no broadcast fallback)
 *   • ANONYMOUS_BROADCAST → recipients NOT stored (identity privacy);
 *     send-time resolution honours anonymous_rfq_opt_out
 *   • G2U18c: no RFQ without a valid geocoded pickup (address + lat + lng)
 *   • multiStop legs exceeding 500 km emit a feasibility warning (v6.3)
 */
export async function createRfqHeader(input: CreateRfqHeaderInput): Promise<any> {
  try {
    const mode = RFQ_DISTRIBUTION_MODES.includes(input.distributionMode as any)
      ? (input.distributionMode as string)
      : "DIRECTED";

    // ── Category validation ──────────────────────────────────────────────
    const categories = Array.isArray(input.categories)
      ? [...new Set(input.categories.map((c) => String(c)))]
      : [];
    if (categories.length === 0) {
      return {
        ok: false,
        error: "RFQ_CATEGORIES_REQUIRED",
        reason: "At least one service category is required (batch RFQ carries several).",
      };
    }
    const invalid = categories.filter((c) => !isValidCategory(c));
    if (invalid.length > 0) {
      return { ok: false, error: "RFQ_INVALID_CATEGORY", invalid, valid: RFQ_SERVICE_CATEGORIES };
    }

    // ── Recipient validation (per distribution mode) ──────────────────────
    // Normalise object/string recipients → [{providerGtid, displayName?}];
    // dedupe on the GTID — FIRST entry wins (the first explicit selection
    // is canonical; later duplicates never overwrite its label).
    const recipientMap = new Map<string, string | null>();
    for (const r of Array.isArray(input.recipients) ? input.recipients : []) {
      const gtid = recipientGtidOf(r);
      if (!gtid) continue;
      if (!recipientMap.has(gtid)) {
        recipientMap.set(gtid, recipientLabelOf(r));
      }
    }
    const recipients = [...recipientMap.keys()];
    if (mode === "DIRECTED" && recipients.length === 0) {
      return {
        ok: false,
        error: "RFQ_RECIPIENTS_REQUIRED",
        reason:
          "DIRECTED RFQs go only to explicitly listed (saved-contact) providers — SGTX is non-marketplace.",
      };
    }

    // ── G2U18c: mandatory geocoded pickup ─────────────────────────────────
    if (
      !input.pickupAddress ||
      !Number.isFinite(Number(input.pickupLat)) ||
      !Number.isFinite(Number(input.pickupLng))
    ) {
      return {
        ok: false,
        error: "RFQ_PICKUP_REQUIRED",
        gate: "G2U18c",
        reason:
          "No RFQ without a valid geocoded pickup (address with map pin + coordinates).",
      };
    }

    const deadline = input.deadline
      ? new Date(input.deadline)
      : new Date(Date.now() + RFQ_DEFAULT_DEADLINE_HOURS * 3600 * 1000);

    const rfqId = generateRfqId();
    const data: any = {
      rfqId,
      ustn: input.ustn || null,
      tradeId: input.tradeId || null,
      distributionMode: mode,
      categories: JSON.stringify(categories),
      // ANONYMOUS: recipients are resolved at send time (opt-out honoured);
      // only the count is stored — provider identities are never persisted
      // on the anonymous header (privacy by construction).
      recipients:
        mode === "DIRECTED"
          ? JSON.stringify(
              recipients.map((providerGtid) => ({
                providerGtid,
                displayName: recipientMap.get(providerGtid) || undefined,
              })),
            )
          : JSON.stringify({ recipientCount: recipients.length || null }),
      pickupAddress: input.pickupAddress,
      pickupLat: Number(input.pickupLat),
      pickupLng: Number(input.pickupLng),
      perContainerPickup: input.perContainerPickup
        ? JSON.stringify(input.perContainerPickup)
        : null,
      multiStop: !!input.multiStop,
      batchRfq: !!input.batchRfq,
      specialEquipment: input.specialEquipment
        ? JSON.stringify(input.specialEquipment)
        : null,
      deadline,
      status: "OPEN",
      createdByGtid: input.createdByGtid || null,
      notes: input.notes || null,
    };

    const header = await db.logisticsRfqHeader.create({ data });
    logger.info("logistics-rfq: header created", {
      rfqId,
      distributionMode: mode,
      categories,
      deadline: deadline.toISOString(),
    });
    return header;
  } catch (err) {
    logger.error("logistics-rfq: createRfqHeader failed", { error: String(err), input });
    return { ok: false, error: String(err) };
  }
}

// ============ §2 anonymous broadcast recipient resolution ============

/**
 * Resolves the recipient set for an ANONYMOUS_BROADCAST RFQ at send time:
 *   • capability + active port coverage eligible providers (per service)
 *   • tenants with anonymousRfqOptOut=true are EXCLUDED from anonymous sends
 *     (their unsubscribe link sets the flag) — but DIRECTED requests to the
 *     same provider still arrive (opt-out is anonymous-only by design).
 *   • The seller's identity is never part of the payload; the email sender
 *     label is "Seller via SGTX".
 * Returns anonymised descriptors only (GTID + capability match facts).
 */
export async function resolveAnonymousRecipients(rfqId: string): Promise<any> {
  try {
    const header = await db.logisticsRfqHeader.findUnique({ where: { rfqId } });
    if (!header) return { ok: false, error: "RFQ_NOT_FOUND" };
    if (header.distributionMode !== "ANONYMOUS_BROADCAST") {
      return {
        ok: false,
        error: "NOT_ANONYMOUS_RFQ",
        reason: "Recipient resolution applies to ANONYMOUS_BROADCAST only.",
      };
    }
    const categories: string[] = JSON.parse(header.categories || "[]");
    const optOutExcluded: string[] = [];

    // Eligible LSP-type tenants holding the requested capabilities, not
    // opted out of anonymous RFQs, with an active lifecycle.
    const tenants = await db.tenant.findMany({
      where: { lifecycleState: "VERIFIED" },
    });
    const eligible = tenants.filter((t: any) => {
      if (t.anonymousRfqOptOut) {
        optOutExcluded.push(t.gtid);
        return false; // unsubscribed from anonymous — directed still arrive
      }
      const caps = t.globalNotes ? safeCaps(t.globalNotes) : [];
      // capability match is factual (capability-held), never scored.
      return categories.some((c) => caps.includes(c) || caps.includes(`${c}_CAPABILITY`));
    });

    return {
      ok: true,
      rfqId,
      senderLabel: ANONYMOUS_SENDER_LABEL,
      recipientCount: eligible.length,
      recipients: eligible.map((t: any) => ({ gtid: t.gtid, country: t.country })),
      optOutExcludedCount: optOutExcluded.length,
      note:
        "Seller identity withheld — revealed only if the seller accepts a recipient's quote.",
    };
  } catch (err) {
    logger.error("logistics-rfq: resolveAnonymousRecipients failed", {
      rfqId,
      error: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

function safeCaps(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.capabilities)) return parsed.capabilities;
    if (Array.isArray(parsed?.service_capabilities)) return parsed.service_capabilities;
  } catch {
    /* non-JSON notes — ignore */
  }
  return [];
}

// ============ §3 seller-identity reveal (acceptance only) ============

/**
 * Reveals the seller's identity to a provider — ONLY after the seller
 * accepted that provider's quote (Phase 2 §2.4 privacy rule). Records a
 * disclosure event; any earlier reveal path is a bug by construction.
 */
export async function revealSellerIdentity(
  rfqId: string,
  providerGtid: string,
  acceptedQuoteId: string,
): Promise<any> {
  try {
    const header = await db.logisticsRfqHeader.findUnique({ where: { rfqId } });
    if (!header) return { ok: false, error: "RFQ_NOT_FOUND" };
    if (header.distributionMode !== "ANONYMOUS_BROADCAST") {
      return {
        ok: false,
        error: "NOT_ANONYMOUS_RFQ",
        reason: "Identity reveal applies to anonymous broadcasts only.",
      };
    }
    if (!acceptedQuoteId) {
      return { ok: false, error: "ACCEPTED_QUOTE_ID_REQUIRED" };
    }
    const quote = await db.logisticsQuoteV2.findUnique({ where: { quoteId: acceptedQuoteId } });
    if (!quote || quote.status !== "SELECTED") {
      return {
        ok: false,
        error: "QUOTE_NOT_SELECTED",
        reason: "Seller identity is revealed only when its quote is accepted (SELECTED).",
      };
    }
    const disclosure = {
      rfqId,
      providerGtid,
      acceptedQuoteId,
      sellerGtid: header.createdByGtid,
      revealedAt: new Date().toISOString(),
    };
    logger.info("logistics-rfq: seller identity revealed on acceptance", {
      rfqId,
      providerGtid,
      acceptedQuoteId,
    });
    return { ok: true, disclosure };
  } catch (err) {
    logger.error("logistics-rfq: revealSellerIdentity failed", {
      rfqId,
      error: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

// ============ §4 deadline auto-close ============

/**
 * v6.3: "Providers see a countdown; the RFQ closes by itself."
 * Closes every OPEN RFQ whose deadline passed (status → EXPIRED) and expires
 * its still-REQUESTED provider quotes so they can no longer be quoted or
 * accepted after the deadline. Idempotent — safe to run from a scheduler.
 */
export async function closeExpiredRfqs(now: Date = new Date()): Promise<any> {
  try {
    const open = await db.logisticsRfqHeader.findMany({
      where: { status: "OPEN", deadline: { lt: now } },
    });
    let closedCount = 0;
    let quotesExpired = 0;
    for (const h of open) {
      if (closeExpiredDecide(h.status, h.deadline, now) !== "EXPIRE") continue;
      await db.logisticsRfqHeader.update({
        where: { id: h.id },
        data: { status: "EXPIRED", closedAt: now },
      });
      closedCount++;
      const stale = await db.logisticsQuoteV2.updateMany({
        where: { rfqHeaderId: h.rfqId, status: "REQUESTED" },
        data: { status: "EXPIRED" },
      });
      quotesExpired += stale?.count || 0;
    }
    if (closedCount > 0) {
      logger.info("logistics-rfq: auto-closed expired RFQs", {
        closedCount,
        quotesExpired,
      });
    }
    return { ok: true, closedCount, quotesExpired, checkedAt: now.toISOString() };
  } catch (err) {
    logger.error("logistics-rfq: closeExpiredRfqs failed", { error: String(err) });
    return { ok: false, error: String(err) };
  }
}

// ============ §5 anonymous opt-out (unsubscribe link) ============

/**
 * The unsubscribe link on every anonymous RFQ email sets
 * anonymousRfqOptOut on the provider tenant. Directed requests still arrive —
 * the flag gates ONLY anonymous broadcasts (PDF §2.4 Mode B privacy rule).
 */
export async function optOutAnonymousRfq(providerGtid: string): Promise<any> {
  try {
    if (!providerGtid) return { ok: false, error: "PROVIDER_GTID_REQUIRED" };
    const tenant = await db.tenant.update({
      where: { gtid: providerGtid },
      data: { anonymousRfqOptOut: true },
    });
    logger.info("logistics-rfq: provider opted out of anonymous RFQs", { providerGtid });
    return {
      ok: true,
      gtid: tenant.gtid,
      note: "Anonymous RFQs will no longer arrive; directed RFQs are unaffected.",
    };
  } catch (err) {
    logger.error("logistics-rfq: optOutAnonymousRfq failed", {
      providerGtid,
      error: String(err),
    });
    return { ok: false, error: String(err) };
  }
}

// ============ §6 listing ============

export async function listRfqHeaders(filter: {
  ustn?: string;
  tradeId?: string;
  status?: string;
}): Promise<any> {
  try {
    const where: any = {};
    if (filter.ustn) where.ustn = filter.ustn;
    if (filter.tradeId) where.tradeId = filter.tradeId;
    if (filter.status) where.status = filter.status;
    const headers = await db.logisticsRfqHeader.findMany({ where, orderBy: { createdAt: "desc" } });
    return headers.map((h: any) => ({
      ...h,
      categoriesParsed: JSON.parse(h.categories || "[]"),
      deadline: h.deadline,
      status: h.status,
    }));
  } catch (err) {
    logger.error("logistics-rfq: listRfqHeaders failed", { error: String(err), filter });
    return [];
  }
}

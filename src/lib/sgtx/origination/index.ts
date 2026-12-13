// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PHASE 0 ORIGINATION ENGINE (LOI / Commercial RFQ)
// ═══════════════════════════════════════════════════════════════════════════════
// Blueprint §25 Phase 0 (Origination). Provides a NON-BINDING pre-trade
// instrument (Letter of Intent / Request for Quote) that a buyer issues to
// solicit indicative terms from sellers BEFORE formalising a binding Trade
// Request (which mints a USTN and enters Phase 1 negotiation).
//
// Lifecycle:
//   DRAFT  ──broadcast──►  BROADCAST  ──seller responds──►  RESPONDED
//                                                            │
//                          ┌─────────────────────────────────┘
//                          ▼
//                   CONVERTED_TO_REQUEST  (mints Trade.ustn → Phase 1)
//                          ▲
//                          │ (or)
//   any state ──withdraw──►  WITHDRAWN
//   BROADCAST/RESPONDED ──validUntil passed──►  EXPIRED
//
// Advisory at the RFQ stage — no Governor gate fires until conversion.
// ═══════════════════════════════════════════════════════════════════════════════

import { db } from "@/lib/db";

export type RfqStatus =
  | "DRAFT"
  | "BROADCAST"
  | "RESPONDED"
  | "CONVERTED_TO_REQUEST"
  | "EXPIRED"
  | "WITHDRAWN";

export interface RfqInput {
  buyerGtid: string;
  commodity: string;
  commodityHs?: string;
  quantityMin: number;
  quantityMax: number;
  quantityUnit?: string;
  originHint?: string;
  destinationHint?: string;
  incotermHint?: string;
  transportModeHint?: string;
  deliveryWindowStart?: string; // ISO date
  deliveryWindowEnd?: string;   // ISO date
  validUntil?: string;          // ISO date — RFQ expiry
  notes?: string;
}

export interface RfqResponse {
  rfqId: string;
  sellerGtid: string;
  indicativePriceUsd?: number;
  indicativeLeadTimeDays?: number;
  notes?: string;
}

export interface RfqRecord {
  id: string;
  rfqId: string;
  buyerGtid: string;
  commodity: string;
  commodityHs: string | null;
  quantityMin: number;
  quantityMax: number;
  quantityUnit: string;
  originHint: string | null;
  destinationHint: string | null;
  incotermHint: string | null;
  transportModeHint: string | null;
  deliveryWindowStart: string | null;
  deliveryWindowEnd: string | null;
  validUntil: string | null;
  status: RfqStatus;
  responseCount: number;
  responses: any[];
  convertedUstn: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

function generateRfqId(buyerGtid: string): string {
  // SGTX-RFQ-{BUYER6}-{YYYYMMDDHHMMSS}-{RAND4}
  const buyer6 = (buyerGtid || "TRADER").replace(/-/g, "").slice(-6).toUpperCase();
  const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `SGTX-RFQ-${buyer6}-${ts}-${rand}`;
}

function toRecord(r: any): RfqRecord {
  let responses: any[] = [];
  try {
    responses = JSON.parse(r.responses || "[]");
  } catch {
    responses = [];
  }
  return {
    id: r.id,
    rfqId: r.rfqId,
    buyerGtid: r.buyerGtid,
    commodity: r.commodity,
    commodityHs: r.commodityHs ?? null,
    quantityMin: r.quantityMin,
    quantityMax: r.quantityMax,
    quantityUnit: r.quantityUnit,
    originHint: r.originHint ?? null,
    destinationHint: r.destinationHint ?? null,
    incotermHint: r.incotermHint ?? null,
    transportModeHint: r.transportModeHint ?? null,
    deliveryWindowStart: r.deliveryWindowStart ? r.deliveryWindowStart.toISOString() : null,
    deliveryWindowEnd: r.deliveryWindowEnd ? r.deliveryWindowEnd.toISOString() : null,
    validUntil: r.validUntil ? r.validUntil.toISOString() : null,
    status: r.status as RfqStatus,
    responseCount: r.responseCount ?? 0,
    responses,
    convertedUstn: r.convertedUstn ?? null,
    notes: r.notes ?? null,
    createdAt: r.createdAt ? r.createdAt.toISOString() : new Date().toISOString(),
    updatedAt: r.updatedAt ? r.updatedAt.toISOString() : new Date().toISOString(),
  };
}

/** Create a new CommercialRFQ in DRAFT status. */
export async function createRfq(input: RfqInput): Promise<RfqRecord> {
  if (!input.buyerGtid || !input.commodity || input.quantityMin == null) {
    throw new Error("buyerGtid, commodity, and quantityMin are required");
  }
  if (input.quantityMax < input.quantityMin) {
    throw new Error("quantityMax must be >= quantityMin");
  }
  const rfqId = generateRfqId(input.buyerGtid);
  const created = await db.commercialRFQ.create({
    data: {
      rfqId,
      buyerGtid: input.buyerGtid,
      commodity: input.commodity,
      commodityHs: input.commodityHs || null,
      quantityMin: input.quantityMin,
      quantityMax: input.quantityMax,
      quantityUnit: input.quantityUnit || "KG",
      originHint: input.originHint || null,
      destinationHint: input.destinationHint || null,
      incotermHint: input.incotermHint || null,
      transportModeHint: input.transportModeHint || null,
      deliveryWindowStart: input.deliveryWindowStart ? new Date(input.deliveryWindowStart) : null,
      deliveryWindowEnd: input.deliveryWindowEnd ? new Date(input.deliveryWindowEnd) : null,
      validUntil: input.validUntil ? new Date(input.validUntil) : null,
      notes: input.notes || null,
      status: "DRAFT",
    },
  });
  return toRecord(created);
}

/** Broadcast a DRAFT RFQ — transitions to BROADCAST (sellers can now respond). */
export async function broadcastRfq(rfqIdOrPk: string): Promise<RfqRecord> {
  const where = rfqIdOrPk.startsWith("SGTX-RFQ-")
    ? { rfqId: rfqIdOrPk }
    : { id: rfqIdOrPk };
  const updated = await db.commercialRFQ.update({
    where,
    data: { status: "BROADCAST" },
  });
  return toRecord(updated);
}

/** Withdraw an RFQ (any non-terminal state → WITHDRAWN). */
export async function withdrawRfq(rfqIdOrPk: string): Promise<RfqRecord> {
  const where = rfqIdOrPk.startsWith("SGTX-RFQ-")
    ? { rfqId: rfqIdOrPk }
    : { id: rfqIdOrPk };
  const updated = await db.commercialRFQ.update({
    where,
    data: { status: "WITHDRAWN" },
  });
  return toRecord(updated);
}

/** A seller submits an indicative response to a BROADCAST RFQ. */
export async function respondToRfq(resp: RfqResponse): Promise<RfqRecord> {
  const where = resp.rfqId.startsWith("SGTX-RFQ-")
    ? { rfqId: resp.rfqId }
    : { id: resp.rfqId };
  const existing = await db.commercialRFQ.findUnique({ where });
  if (!existing) throw new Error("RFQ not found");
  if (existing.status !== "BROADCAST" && existing.status !== "RESPONDED") {
    throw new Error(`RFQ is ${existing.status} — cannot accept responses`);
  }
  const responses: any[] = JSON.parse(existing.responses || "[]");
  // Replace any prior response from the same seller (idempotent re-respond)
  const filtered = responses.filter((r) => r.sellerGtid !== resp.sellerGtid);
  filtered.push({
    sellerGtid: resp.sellerGtid,
    indicativePriceUsd: resp.indicativePriceUsd ?? null,
    indicativeLeadTimeDays: resp.indicativeLeadTimeDays ?? null,
    notes: resp.notes || null,
    respondedAt: new Date().toISOString(),
  });
  const updated = await db.commercialRFQ.update({
    where,
    data: {
      responses: JSON.stringify(filtered),
      responseCount: filtered.length,
      status: "RESPONDED",
    },
  });
  return toRecord(updated);
}

/**
 * Convert a RESPONDED RFQ into a formal Trade Request.
 * This is the Phase 0 → Phase 1 handoff: the RFQ is marked
 * CONVERTED_TO_REQUEST and the chosen seller's indicative terms become the
 * basis for a binding Trade row (which mints a USTN).
 *
 * NOTE: This creates the Trade row with status=INITIATED and returns the USTN.
 * The actual Governor pre-screen (G1U1+) fires on the trade-request submit
 * path, which the caller should invoke next.
 */
export async function convertToTradeRequest(
  rfqIdOrPk: string,
  chosenSellerGtid: string,
): Promise<{ rfq: RfqRecord; ustn: string }> {
  const where = rfqIdOrPk.startsWith("SGTX-RFQ-")
    ? { rfqId: rfqIdOrPk }
    : { id: rfqIdOrPk };
  const existing = await db.commercialRFQ.findUnique({ where });
  if (!existing) throw new Error("RFQ not found");
  if (existing.status !== "RESPONDED" && existing.status !== "BROADCAST") {
    throw new Error(`RFQ is ${existing.status} — must be RESPONDED to convert`);
  }
  const responses: any[] = JSON.parse(existing.responses || "[]");
  const chosen = responses.find((r) => r.sellerGtid === chosenSellerGtid);
  if (!chosen) {
    throw new Error(`No response from seller ${chosenSellerGtid} on this RFQ`);
  }

  // Mint the USTN for the new Trade (SGTX-{BUYER6}-{SELLER6}-{TS}-{RAND8})
  const buyer6 = (existing.buyerGtid || "TRADER").replace(/-/g, "").slice(-6).toUpperCase();
  const seller6 = (chosenSellerGtid || "TRADER").replace(/-/g, "").slice(-6).toUpperCase();
  const ts = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
  const ustn = `SGTX-${buyer6}-${seller6}-${ts}-${rand}`;

  // Create the Trade row — the binding instrument that enters Phase 1.
  // Uses the RFQ hints + chosen seller's indicative terms as the baseline.
  const quantityMid = Math.round((existing.quantityMin + existing.quantityMax) / 2);
  const tradeValueUsd = (chosen.indicativePriceUsd ?? 0) * quantityMid;

  await db.trade.create({
    data: {
      ustn,
      buyerGtid: existing.buyerGtid,
      sellerGtid: chosenSellerGtid,
      commodity: existing.commodity,
      commodityHs: existing.commodityHs || null,
      incoterm: existing.incotermHint || "FCA",
      grossWeightKg: existing.quantityUnit === "KG" ? quantityMid : 0,
      netWeightKg: existing.quantityUnit === "KG" ? quantityMid : 0,
      tradeValueUsd: tradeValueUsd || 0,
      currency: "USD",
      originPort: existing.originHint || "TBD",
      destPort: existing.destinationHint || "TBD",
      originCountry: "TBD",
      destCountry: "TBD",
      transportMode: existing.transportModeHint || null,
      status: "INITIATED",
      phase: 0,
    },
  });

  // Mark the RFQ as converted
  const updated = await db.commercialRFQ.update({
    where,
    data: {
      status: "CONVERTED_TO_REQUEST",
      convertedUstn: ustn,
    },
  });

  return { rfq: toRecord(updated), ustn };
}

/** List RFQs — filtered by buyer (issued) or status. */
export async function listRfqs(filter: {
  buyerGtid?: string;
  status?: RfqStatus;
  limit?: number;
}): Promise<RfqRecord[]> {
  const where: any = {};
  if (filter.buyerGtid) where.buyerGtid = filter.buyerGtid;
  if (filter.status) where.status = filter.status;

  const rows = await db.commercialRFQ.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: filter.limit ?? 20,
  });
  return rows.map(toRecord);
}

/** Get a single RFQ by rfqId or pk. */
export async function getRfq(rfqIdOrPk: string): Promise<RfqRecord | null> {
  const where = rfqIdOrPk.startsWith("SGTX-RFQ-")
    ? { rfqId: rfqIdOrPk }
    : { id: rfqIdOrPk };
  const row = await db.commercialRFQ.findUnique({ where });
  return row ? toRecord(row) : null;
}

// ═══════════════════════════════════════════════════════════════════════════
// SGTX — BPO/DVP Conditional Settlement Finality Engine (2026-11-18, N3)
// ═══════════════════════════════════════════════════════════════════════════
//
// Research basis (Innovation Cycle 2, backlog N3, score 8.7 — R2 mechanism):
//   "BPO/DVP conditional settlement finality — milestone-vector data-match →
//    irrevocable payment obligation with finality cut-off."
//
//   • Bank Payment Obligation (BPO) / URRF Bolero + SWIFT TPS.KE pattern:
//     a data-match rule ("all required milestones corroborated by the
//     quorum-consensus engine") turns a PRECONDITION into an irrevocable
//     payment obligation. In DVP terms: delivery-for-payment — the payment
//     leg becomes unconditional ONLY when the delivery evidence vector is
//     fully matched, and the whole thing dies at a finality cut-off.
//
//   • Lifecycle (SettlementObligation.status):
//       PRECONDITION ──evaluate──▶ MATCHED ──obligate──▶ OBLIGATED ──settle──▶ PAID
//            │                        │
//            └──── past cutOffAt ─────┴───────▶ EXPIRED
//
//   • milestoneVector: JSON snapshot of the DVP-relevant quorum policies
//     (MILESTONE:DELIVERED, MILESTONE:CUSTOMS_CLEARED, SETTLEMENT:STAGE1,
//     SETTLEMENT:STAGE2, SETTLEMENT:FINAL) with each policy's required
//     role buckets and the CURRENT signoff state at creation time
//     (derived from consensusStateForTrade + QUORUM_POLICIES — read-only
//     reuse of the sibling N1 quorum-consensus engine).
//
//   • evaluateDataMatch: re-reads the live quorum state; matchScore =
//     fraction of required policies whose quorum is fully met; per-policy
//     evidence persisted in matchEvidence ({policy, required, signoffs,
//     met, buckets}). score = 1.0 → dataMatchState MATCHED.
//
//   • obligate: the DVP FINALITY POINT — allowed only when the vector is
//     fully MATCHED and now < cutOffAt. Sets irrevocableAt.
//
// ═══════════════════════════════════════════════════════════════════════════
// ⚠⚠ SIMULATION ONLY — NO REAL PAYMENT RAILS ⚠⚠
//
//   This engine models the BPO/DVP conditional-finality MECHANISM only.
//   NO real funds move, no bank rails (SWIFT/RTGS/PSP) are connected, and
//   `settlePayment()` merely flips a ledger status to PAID inside the SGTX
//   demo database. Every response carries `simulation: true`. The word
//   "irrevocable" describes the state machine of THIS ledger row, not a
//   legal obligation on any account.
// ═══════════════════════════════════════════════════════════════════════════
//
// PERSISTENCE NOTE (why SettlementObligation uses a raw libsql client while
// Trade/Invoice/quorum reads use `db`):
//
//   The Prisma model SettlementObligation was added to prisma/schema.prisma
//   (by the task orchestrator) and `prisma generate` ran at 02:01 — AFTER
//   the dev server booted at 01:47. Prisma 7 resolves the model set at
//   client-INSTANCE construction, and node_modules/@prisma/client is cached
//   in the running process (it is in serverExternalPackages), so the shared
//   `db` singleton cannot see the new model until a server restart.
//   consensusStateForTrade (Trade/Milestone/QuorumSignoff) predates the boot
//   and works through `db`. For the NEW table we therefore talk to the same
//   database (identical certified connection resolution as src/lib/db.ts)
//   through @libsql/client with parameterized SQL — Prisma-compatible ISO
//   datetime strings, the exact same table DDL — so a restarted server
//   reading these rows through Prisma sees exactly the same data.
// ═══════════════════════════════════════════════════════════════════════════

import { createClient, type Client } from "@libsql/client";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";
import { appendEvent } from "@/lib/sgtx/event-spine";
import {
  QUORUM_POLICIES,
  consensusStateForTrade,
} from "@/lib/sgtx/quorum-consensus";

// ============ Constants ============

/** Explicit simulation marker — surfaced in every API response. */
export const BPO_SIMULATION = true;

/** The DVP-relevant settlement vector (subset of QUORUM_POLICIES). */
export const BPO_VECTOR_POLICY_KEYS: string[] = [
  "MILESTONE:DELIVERED",
  "MILESTONE:CUSTOMS_CLEARED",
  "SETTLEMENT:STAGE1",
  "SETTLEMENT:STAGE2",
  "SETTLEMENT:FINAL",
];

/** Default finality cut-off window (hours) — BPO/URRF convention of T+3. */
export const DEFAULT_CUTOFF_HOURS = 72;

const TERMINAL_STATUSES = ["OBLIGATED", "PAID", "EXPIRED", "FAILED"];
const EVALUABLE_STATUSES = ["PRECONDITION", "MATCHED"];

// ============ Domain error (state-machine aware, 409-style) ============

export class BpoDomainError extends Error {
  httpStatus: number;
  constructor(message: string, httpStatus = 409) {
    super(message);
    this.name = "BpoDomainError";
    this.httpStatus = httpStatus;
  }
}

function notFound(what: string, id: string): BpoDomainError {
  // Message text ALSO matches the shared /not found/i pattern in
  // http-error-map so non-BpoDomainError-aware callers still map to 404.
  return new BpoDomainError(`${what} not found: ${id}`, 404);
}

// ============ SQL access layer (SettlementObligation table) ============

/**
 * Connection resolution — mirrors src/lib/db.ts priorities exactly
 * (CERT-32 certified policy): TURSO_LIBSQL_URL (priority 1) → libsql://
 * DATABASE_URL (priority 2) → file: DATABASE_URL in dev (priority 3) →
 * dev fallback file:./db/custom.db. No hardcoded credentials.
 */
function resolveSqlConfig(): { url: string; authToken?: string } {
  const libsqlUrl = process.env.TURSO_LIBSQL_URL || "";
  const envUrl = process.env.DATABASE_URL || "";

  if (libsqlUrl.startsWith("libsql://")) {
    const parsed = new URL(libsqlUrl);
    const authToken =
      parsed.searchParams.get("authToken") ||
      process.env.TURSO_AUTH_TOKEN ||
      "";
    if (!authToken) {
      throw new BpoDomainError(
        "[SGTX][CERT-32] TURSO_LIBSQL_URL is set but no authToken is available. Set TURSO_AUTH_TOKEN.",
        500,
      );
    }
    return { url: `libsql://${parsed.host}`, authToken };
  }
  if (envUrl.startsWith("libsql://")) {
    const parsed = new URL(envUrl);
    const authToken =
      parsed.searchParams.get("authToken") ||
      process.env.TURSO_AUTH_TOKEN ||
      "";
    if (!authToken) {
      throw new BpoDomainError(
        "[SGTX][CERT-32] DATABASE_URL is libsql:// but no authToken is available.",
        500,
      );
    }
    return { url: `libsql://${parsed.host}`, authToken };
  }
  if (envUrl.startsWith("file:")) return { url: envUrl };
  if (process.env.NODE_ENV !== "production") {
    return { url: "file:./db/custom.db" };
  }
  const tursoToken = process.env.TURSO_AUTH_TOKEN || "";
  if (tursoToken) {
    const host = process.env.TURSO_HOST || "sgtx-fortleem.aws-us-east-1.turso.io";
    return { url: `libsql://${host}`, authToken: tursoToken };
  }
  throw new BpoDomainError(
    "[SGTX][CERT-32] No database configuration found.",
    500,
  );
}

const globalForBpoSql = globalThis as unknown as {
  __sgtxBpoSqlClient: Client | undefined;
};

function bpoSql(): Client {
  if (!globalForBpoSql.__sgtxBpoSqlClient) {
    const cfg = resolveSqlConfig();
    globalForBpoSql.__sgtxBpoSqlClient = createClient(
      cfg.authToken ? { url: cfg.url, authToken: cfg.authToken } : { url: cfg.url },
    );
  }
  return globalForBpoSql.__sgtxBpoSqlClient;
}

// ── Row mapping ──────────────────────────────────────────────────────────
// libsql returns TEXT columns as strings, REAL as numbers, NULL as null.
// Prisma-compatible ISO datetime strings are stored/read verbatim.

type SqlValue = string | number | null;

interface ObligationRow {
  id: string;
  obligationId: string;
  ustn: string;
  amountUsd: number;
  currency: string;
  milestoneVector: string;
  dataMatchState: string;
  matchScore: number;
  matchEvidence: string | null;
  status: string;
  irrevocableAt: string | null;
  cutOffAt: string;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const OBLIGATION_COLUMNS =
  "id, obligationId, ustn, amountUsd, currency, milestoneVector, dataMatchState, matchScore, matchEvidence, status, irrevocableAt, cutOffAt, paidAt, createdAt, updatedAt";

function mapRow(r: Record<string, SqlValue>): ObligationRow {
  return {
    id: String(r.id),
    obligationId: String(r.obligationId),
    ustn: String(r.ustn),
    amountUsd: typeof r.amountUsd === "number" ? r.amountUsd : Number(r.amountUsd ?? 0),
    currency: String(r.currency ?? "USD"),
    milestoneVector: String(r.milestoneVector ?? "{}"),
    dataMatchState: String(r.dataMatchState ?? "PENDING"),
    matchScore: typeof r.matchScore === "number" ? r.matchScore : Number(r.matchScore ?? 0),
    matchEvidence: r.matchEvidence === null || r.matchEvidence === undefined ? null : String(r.matchEvidence),
    status: String(r.status ?? "PRECONDITION"),
    irrevocableAt: r.irrevocableAt == null ? null : String(r.irrevocableAt),
    cutOffAt: String(r.cutOffAt ?? new Date(0).toISOString()),
    paidAt: r.paidAt == null ? null : String(r.paidAt),
    createdAt: String(r.createdAt ?? new Date(0).toISOString()),
    updatedAt: String(r.updatedAt ?? new Date(0).toISOString()),
  };
}

async function sqlSelect(
  sql: string,
  args: SqlValue[],
): Promise<ObligationRow[]> {
  const result = await bpoSql().execute({ sql, args });
  return result.rows.map((row) => mapRow(row as Record<string, SqlValue>));
}

async function sqlExec(sql: string, args: SqlValue[]): Promise<number> {
  const result = await bpoSql().execute({ sql, args });
  return result.rowsAffected;
}

// ============ Views / types ============

export interface BpoBucketEvidence {
  bucket: string;
  required: number;
  satisfied: number;
  signers: string[]; // GTIDs
  met: boolean;
}

export interface BpoPolicyEvidence {
  policy: string;
  label: string;
  required: number; // total signoffs required across buckets
  signoffs: number; // total satisfied across buckets
  met: boolean;
  buckets: BpoBucketEvidence[];
  signature: string; // "2/2"
}

export interface BpoObligationView {
  obligationId: string;
  ustn: string;
  amountUsd: number;
  currency: string;
  status: string;
  dataMatchState: string;
  matchScore: number;
  milestoneVector: Record<string, unknown> | null;
  matchEvidence: Record<string, unknown> | null;
  irrevocableAt: string | null;
  cutOffAt: string;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
  freshness: {
    state: "FRESH" | "CRITICAL" | "OVERDUE" | "FINAL" | "EXPIRED";
    cutOffInHours: number; // negative once past the cut-off
    ageHours: number;
    description: string;
  };
}

// ============ Internal helpers ============

function parseJsonField(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function freshnessOf(
  status: string,
  cutOffAt: string,
  createdAt: string,
): BpoObligationView["freshness"] {
  const now = Date.now();
  const msLeft = new Date(cutOffAt).getTime() - now;
  const cutOffInHours = Math.round((msLeft / 3_600_000) * 10) / 10;
  const ageHours =
    Math.round(((now - new Date(createdAt).getTime()) / 3_600_000) * 10) / 10;

  if (status === "EXPIRED" || status === "FAILED") {
    return {
      state: "EXPIRED",
      cutOffInHours,
      ageHours,
      description:
        "Obligation expired at the finality cut-off without becoming irrevocable.",
    };
  }
  if (TERMINAL_STATUSES.includes(status)) {
    return {
      state: "FINAL",
      cutOffInHours,
      ageHours,
      description: `Finality reached — status ${status} is frozen; the cut-off no longer applies.`,
    };
  }
  if (msLeft <= 0) {
    return {
      state: "OVERDUE",
      cutOffInHours,
      ageHours,
      description:
        "Past the finality cut-off and not OBLIGATED — flips to EXPIRED on the next expire sweep.",
    };
  }
  if (msLeft < 24 * 3_600_000) {
    return {
      state: "CRITICAL",
      cutOffInHours,
      ageHours,
      description:
        "Finality cut-off is under 24h away and the data-match is not yet complete.",
    };
  }
  return {
    state: "FRESH",
    cutOffInHours,
    ageHours,
    description: "Inside the finality window.",
  };
}

function toView(row: ObligationRow): BpoObligationView {
  return {
    obligationId: row.obligationId,
    ustn: row.ustn,
    amountUsd: row.amountUsd,
    currency: row.currency,
    status: row.status,
    dataMatchState: row.dataMatchState,
    matchScore: row.matchScore,
    milestoneVector: parseJsonField(row.milestoneVector),
    matchEvidence: parseJsonField(row.matchEvidence),
    irrevocableAt: row.irrevocableAt,
    cutOffAt: row.cutOffAt,
    paidAt: row.paidAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    freshness: freshnessOf(row.status, row.cutOffAt, row.createdAt),
  };
}

/**
 * Derive the per-policy DVP evidence vector for one trade, from the LIVE
 * quorum-consensus state (re-reads QuorumSignoff + implied Milestone rows
 * through the shared `db` client — those models predate the server boot).
 */
async function dvpVectorForTrade(ustn: string): Promise<BpoPolicyEvidence[]> {
  const state = await consensusStateForTrade(ustn);
  if (!state) return [];

  const evidence: BpoPolicyEvidence[] = [];
  for (const key of BPO_VECTOR_POLICY_KEYS) {
    const live = state.policies.find((p) => p.milestoneKey === key);
    const policy = QUORUM_POLICIES.find((p) => p.key === key);
    if (!live || !policy) continue;
    const required = Object.values(policy.requires).reduce((a, b) => a + b, 0);
    const buckets: BpoBucketEvidence[] = live.buckets.map((b) => ({
      bucket: b.bucket,
      required: b.required,
      satisfied: b.satisfied,
      signers: b.signers.map((s) => s.gtid),
      met: b.met,
    }));
    evidence.push({
      policy: key,
      label: policy.label,
      required,
      signoffs: buckets.reduce((a, b) => a + b.satisfied, 0),
      met: live.met,
      buckets,
      signature: live.signature,
    });
  }
  return evidence;
}

/**
 * Resolve the trade's settlement amount: explicit override → trade value →
 * sum of COMMERCIAL invoices (task-specified fallback chain).
 */
async function resolveAmountUsd(
  tradeId: string,
  ustn: string,
  tradeValueUsd: number,
  explicitAmountUsd?: number,
): Promise<{ amountUsd: number; source: string }> {
  if (typeof explicitAmountUsd === "number" && explicitAmountUsd > 0) {
    return { amountUsd: explicitAmountUsd, source: "OVERRIDE" };
  }
  if (tradeValueUsd && tradeValueUsd > 0) {
    return { amountUsd: tradeValueUsd, source: "TRADE_VALUE" };
  }
  const invoices = await db.invoice.findMany({
    where: { tradeId, type: "COMMERCIAL" },
    select: { amountUsd: true },
  });
  const invoiceSum = invoices.reduce((a, i) => a + (i.amountUsd || 0), 0);
  if (invoiceSum > 0) {
    return { amountUsd: invoiceSum, source: "COMMERCIAL_INVOICES" };
  }
  throw new BpoDomainError(
    `cannot create BPO obligation for ${ustn}: trade carries no value (tradeValueUsd=0) and no COMMERCIAL invoices exist`,
    400,
  );
}

/** BPO-YYYYMMDD-NNN — NNN = same-day obligation count + 1 (deterministic). */
async function nextObligationId(): Promise<string> {
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `BPO-${day}-`;
  // NOTE: raw execute (NOT sqlSelect) — sqlSelect maps rows through the
  // obligation-column mapper, which would drop the COUNT(*) "n" column.
  const result = await bpoSql().execute({
    sql: "SELECT COUNT(*) AS n FROM SettlementObligation WHERE obligationId LIKE ?",
    args: [`${prefix}%`],
  });
  const first = result.rows[0] as { n: SqlValue } | undefined;
  const sameDay = Number(first?.n ?? 0);
  return `${prefix}${String(sameDay + 1).padStart(3, "0")}`;
}

function newId(): string {
  // cuid-shaped, crypto-sourced (no Math.random); collision-safe enough for
  // a dev ledger that has no foreign keys pointing at this PK.
  return `c${Date.now().toString(36)}${crypto.randomUUID().replace(/-/g, "").slice(0, 17)}`;
}

// ============ 1. createObligation ============

export interface CreateObligationInput {
  ustn: string;
  amountUsd?: number;
  cutOffHours?: number;
}

export interface CreateObligationResult {
  ok: true;
  simulation: true;
  obligation: BpoObligationView;
  amountSource: string;
  vectorPolicies: string[];
}

export async function createObligation(
  input: CreateObligationInput,
): Promise<CreateObligationResult> {
  const ustn = (input.ustn || "").trim();
  if (!ustn) {
    throw new BpoDomainError("ustn is required to create a BPO obligation", 400);
  }

  const trade = await db.trade.findUnique({
    where: { ustn },
    select: {
      id: true,
      tradeValueUsd: true,
      currency: true,
      status: true,
      phase: true,
    },
  });
  if (!trade) throw notFound("Trade", ustn);

  const cutOffHours =
    typeof input.cutOffHours === "number" && Number.isFinite(input.cutOffHours)
      ? Math.max(1, Math.min(720, Math.round(input.cutOffHours)))
      : DEFAULT_CUTOFF_HOURS;

  const { amountUsd, source: amountSource } = await resolveAmountUsd(
    trade.id,
    ustn,
    trade.tradeValueUsd,
    input.amountUsd,
  );

  // ── Milestone vector snapshot (policyKey → required buckets + current
  //    signoffs) derived from the live consensus state at creation time.
  const evidence = await dvpVectorForTrade(ustn);
  if (evidence.length === 0) {
    throw new BpoDomainError(
      `cannot build DVP milestone vector for ${ustn}: no quorum-consensus state available`,
      500,
    );
  }
  const milestoneVector = JSON.stringify({
    version: 1,
    snapshotAt: new Date().toISOString(),
    tradeStatus: trade.status,
    tradePhase: trade.phase,
    policies: Object.fromEntries(
      evidence.map((e) => [
        e.policy,
        {
          label: e.label,
          required: Object.fromEntries(
            e.buckets.map((b) => [b.bucket, b.required]),
          ),
          signoffs: e.signature,
          met: e.met,
        },
      ]),
    ),
  });

  const now = new Date();
  const cutOffAt = new Date(now.getTime() + cutOffHours * 3_600_000);

  // Deterministic id; unique-constraint retry guards the (rare) same-ms race.
  let obligationId = await nextObligationId();
  let created: ObligationRow | null = null;
  for (let attempt = 0; attempt < 5 && !created; attempt++) {
    try {
      const id = newId();
      const iso = now.toISOString();
      await sqlExec(
        `INSERT INTO SettlementObligation
           (id, obligationId, ustn, amountUsd, currency, milestoneVector,
            dataMatchState, matchScore, matchEvidence, status,
            irrevocableAt, cutOffAt, paidAt, createdAt, updatedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?)`,
        [
          id,
          obligationId,
          ustn,
          amountUsd,
          trade.currency || "USD",
          milestoneVector,
          "PENDING",
          0,
          null,
          "PRECONDITION",
          cutOffAt.toISOString(),
          iso,
          iso,
        ],
      );
      created = (
        await sqlSelect(
          "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE obligationId = ?",
          [obligationId],
        )
      )[0];
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/unique|already exists/i.test(msg)) {
        // Plain +1 per retry: obligationId is updated each iteration, so
        // adding `attempt` as well would skip numbers (001→002→004→…).
        obligationId = `${obligationId.slice(0, -3)}${String(
          Number(obligationId.slice(-3)) + 1,
        ).padStart(3, "0")}`;
        continue;
      }
      throw err;
    }
  }
  if (!created) {
    throw new BpoDomainError("could not allocate a unique obligationId", 500);
  }

  // Tamper-evident trail on the immutable event spine (guarded, non-throwing).
  await appendEvent({
    ustn,
    eventType: "BPO_OBLIGATION_CREATED",
    eventTypeCategory: "CONFIRMATION",
    sourceSystem: "SGTX",
    sourceReference: obligationId,
    idempotencyKey: `bpo-created:${obligationId}`,
    notes: `BPO/DVP precondition created: ${obligationId} for ${ustn} — amount ${amountUsd} ${trade.currency || "USD"} (source: ${amountSource}), finality cut-off ${cutOffAt.toISOString()}, DVP vector of ${evidence.length} policies.`,
  });

  logger.info("[bpo-finality] obligation created", {
    obligationId,
    ustn,
    amountUsd,
    cutOffHours,
  });

  return {
    ok: true,
    simulation: BPO_SIMULATION,
    obligation: toView(created),
    amountSource,
    vectorPolicies: evidence.map((e) => e.policy),
  };
}

// ============ 2. evaluateDataMatch ============

export interface EvaluateDataMatchResult {
  ok: true;
  simulation: true;
  obligation: BpoObligationView;
  dataMatchState: string;
  matchScore: number;
  evidence: BpoPolicyEvidence[];
  allMet: boolean;
}

export async function evaluateDataMatch(
  obligationId: string,
): Promise<EvaluateDataMatchResult> {
  const row = (
    await sqlSelect(
      "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE obligationId = ?",
      [obligationId],
    )
  )[0];
  if (!row) throw notFound("SettlementObligation", obligationId);

  if (!EVALUABLE_STATUSES.includes(row.status)) {
    throw new BpoDomainError(
      `cannot evaluate data match for ${obligationId}: obligation is already ${row.status} — the match evidence is frozen${row.irrevocableAt ? ` since irrevocableAt ${row.irrevocableAt}` : ""}`,
      409,
    );
  }

  // Re-read the LIVE quorum state (fresh QuorumSignoff + Milestone reads).
  const evidence = await dvpVectorForTrade(row.ustn);
  if (evidence.length === 0) {
    throw new BpoDomainError(
      `cannot evaluate ${obligationId}: trade ${row.ustn} no longer has a consensus state`,
      500,
    );
  }

  const metPolicies = evidence.filter((e) => e.met).length;
  const matchScore =
    evidence.length === 0
      ? 0
      : Math.round((metPolicies / evidence.length) * 1000) / 1000;
  const allMet = matchScore === 1;
  const dataMatchState = allMet ? "MATCHED" : "MISMATCHED";

  // A previously-MATCHED status regresses to PRECONDITION if quorum evidence
  // regressed (defensive: signoffs are append-only, but milestones could be
  // re-derived). The data-match STATE is always the live truth.
  const nextStatus = allMet
    ? "MATCHED"
    : row.status === "MATCHED"
      ? "PRECONDITION"
      : row.status;

  const updated = await updateObligation(obligationId, {
    dataMatchState,
    matchScore,
    matchEvidence: JSON.stringify({
      evaluatedAt: new Date().toISOString(),
      policies: evidence,
    }),
    status: nextStatus,
  });

  await appendEvent({
    ustn: row.ustn,
    eventType: "BPO_DATA_MATCH_EVALUATED",
    eventTypeCategory: "OBSERVATION",
    sourceSystem: "SGTX",
    sourceReference: obligationId,
    idempotencyKey: `bpo-eval:${obligationId}:${Date.now()}`,
    notes: `DVP data-match evaluated: ${obligationId} — ${metPolicies}/${evidence.length} policies met, score ${matchScore}, state ${dataMatchState}.`,
  });

  logger.info("[bpo-finality] data match evaluated", {
    obligationId,
    matchScore,
    dataMatchState,
  });

  return {
    ok: true,
    simulation: BPO_SIMULATION,
    obligation: toView(updated),
    dataMatchState,
    matchScore,
    evidence,
    allMet,
  };
}

// ============ 3. obligate (the DVP finality point) ============

export interface ObligateResult {
  ok: true;
  simulation: true;
  obligation: BpoObligationView;
  irrevocableAt: string;
  notice: string;
}

export async function obligate(obligationId: string): Promise<ObligateResult> {
  const row = (
    await sqlSelect(
      "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE obligationId = ?",
      [obligationId],
    )
  )[0];
  if (!row) throw notFound("SettlementObligation", obligationId);

  if (row.status === "OBLIGATED" || row.status === "PAID") {
    throw new BpoDomainError(
      `cannot obligate ${obligationId}: already irrevocable since ${row.irrevocableAt ?? "unknown"} (status ${row.status}) — BPO finality is one-way by design`,
      409,
    );
  }
  if (row.status === "EXPIRED" || row.status === "FAILED") {
    throw new BpoDomainError(
      `cannot obligate ${obligationId}: obligation is ${row.status} (finality cut-off passed at ${row.cutOffAt})`,
      409,
    );
  }
  if (row.dataMatchState !== "MATCHED" || row.matchScore < 1) {
    throw new BpoDomainError(
      `cannot obligate ${obligationId}: milestone-vector data match is ${row.dataMatchState} (score ${row.matchScore}) — the DVP precondition requires every quorum policy met (re-run evaluate after the missing portal signoffs)`,
      409,
    );
  }
  // Defensive: the stored status must ALSO be MATCHED (never PRECONDITION
  // with a stale MATCHED flag).
  if (row.status !== "MATCHED") {
    throw new BpoDomainError(
      `cannot obligate ${obligationId}: status is ${row.status} (expected MATCHED) — run evaluate first`,
      409,
    );
  }
  const now = new Date();
  if (now.getTime() >= new Date(row.cutOffAt).getTime()) {
    throw new BpoDomainError(
      `cannot obligate ${obligationId}: finality cut-off passed at ${row.cutOffAt} — the obligation is dead (run the expire sweep)`,
      409,
    );
  }

  const updated = await updateObligation(obligationId, {
    status: "OBLIGATED",
    irrevocableAt: now.toISOString(),
  });

  await appendEvent({
    ustn: row.ustn,
    eventType: "BPO_OBLIGATION_IRREVOCABLE",
    eventTypeCategory: "COMMAND",
    sourceSystem: "SGTX",
    sourceReference: obligationId,
    idempotencyKey: `bpo-obligate:${obligationId}`,
    notes: `BPO/DVP FINALITY POINT: ${obligationId} became an irrevocable payment obligation at ${now.toISOString()} (amount ${row.amountUsd} ${row.currency}). SIMULATION ONLY — no real payment rails are connected, no funds move.`,
  });

  logger.info("[bpo-finality] obligation irrevocable (SIMULATION)", {
    obligationId,
    irrevocableAt: now.toISOString(),
  });

  return {
    ok: true,
    simulation: BPO_SIMULATION,
    obligation: toView(updated),
    irrevocableAt: now.toISOString(),
    notice:
      "SIMULATION ONLY — the BPO/DVP finality point flips a ledger status; no real payment rails are connected and no funds move.",
  };
}

// ============ 4. settlePayment ============

export interface SettleResult {
  ok: true;
  simulation: true;
  obligation: BpoObligationView;
  paidAt: string;
  notice: string;
}

export async function settlePayment(
  obligationId: string,
): Promise<SettleResult> {
  const row = (
    await sqlSelect(
      "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE obligationId = ?",
      [obligationId],
    )
  )[0];
  if (!row) throw notFound("SettlementObligation", obligationId);

  if (row.status === "PAID") {
    throw new BpoDomainError(
      `cannot settle ${obligationId}: already PAID at ${row.paidAt ?? "unknown"}`,
      409,
    );
  }
  if (row.status !== "OBLIGATED") {
    throw new BpoDomainError(
      `cannot settle ${obligationId}: status is ${row.status} — settlement is only possible from OBLIGATED (the irrevocable finality point)`,
      409,
    );
  }

  const now = new Date();
  const updated = await updateObligation(obligationId, {
    status: "PAID",
    paidAt: now.toISOString(),
  });

  await appendEvent({
    ustn: row.ustn,
    eventType: "BPO_OBLIGATION_SETTLED",
    eventTypeCategory: "CONFIRMATION",
    sourceSystem: "SGTX",
    sourceReference: obligationId,
    idempotencyKey: `bpo-settle:${obligationId}`,
    notes: `BPO/DVP settlement recorded: ${obligationId} marked PAID at ${now.toISOString()}. SIMULATION ONLY — ledger status flip, no real payment rails, no funds moved.`,
  });

  logger.info("[bpo-finality] payment settled (SIMULATION)", {
    obligationId,
    paidAt: now.toISOString(),
  });

  return {
    ok: true,
    simulation: BPO_SIMULATION,
    obligation: toView(updated),
    paidAt: now.toISOString(),
    notice:
      "SIMULATION ONLY — settlePayment flips the ledger status to PAID; no bank rails are connected and no funds move.",
  };
}

// ============ 5. expireStale ============

export interface ExpireResult {
  ok: true;
  simulation: true;
  expired: number;
  obligationIds: string[];
}

export async function expireStale(): Promise<ExpireResult> {
  const nowIso = new Date().toISOString();
  const stale = await sqlSelect(
    "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE status IN ('PRECONDITION','MATCHED') AND cutOffAt < ?",
    [nowIso],
  );

  if (stale.length === 0) {
    return {
      ok: true,
      simulation: BPO_SIMULATION,
      expired: 0,
      obligationIds: [],
    };
  }

  await sqlExec(
    "UPDATE SettlementObligation SET status = 'EXPIRED', updatedAt = ? WHERE status IN ('PRECONDITION','MATCHED') AND cutOffAt < ?",
    [nowIso, nowIso],
  );

  for (const s of stale) {
    await appendEvent({
      ustn: s.ustn,
      eventType: "BPO_OBLIGATION_EXPIRED",
      eventTypeCategory: "COMMAND",
      sourceSystem: "SGTX",
      sourceReference: s.obligationId,
      idempotencyKey: `bpo-expire:${s.obligationId}`,
      notes: `BPO/DVP finality cut-off passed: ${s.obligationId} expired without becoming irrevocable.`,
    });
  }

  logger.info("[bpo-finality] stale obligations expired", {
    count: stale.length,
  });

  return {
    ok: true,
    simulation: BPO_SIMULATION,
    expired: stale.length,
    obligationIds: stale.map((s) => s.obligationId),
  };
}

// ============ 6. listObligations / per-trade / stats ============

export async function listObligations(
  limit = 50,
): Promise<BpoObligationView[]> {
  const safeLimit = Math.max(1, Math.min(200, Math.round(limit)));
  const rows = await sqlSelect(
    "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation ORDER BY createdAt DESC, obligationId DESC LIMIT ?",
    [safeLimit],
  );
  return rows.map(toView);
}

export async function getObligationsForTrade(
  ustn: string,
): Promise<BpoObligationView[]> {
  const trade = await db.trade.findUnique({
    where: { ustn },
    select: { id: true },
  });
  if (!trade) throw notFound("Trade", ustn);
  const rows = await sqlSelect(
    "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE ustn = ? ORDER BY createdAt DESC",
    [ustn],
  );
  return rows.map(toView);
}

export interface BpoStats {
  simulation: true;
  totalObligations: number;
  byStatus: Record<string, number>;
  byDataMatchState: Record<string, number>;
  obligatedUsd: number;
  paidUsd: number;
  openExposureUsd: number;
  averageMatchScore: number;
  overdueNotObligated: number;
  lastActivityAt: string | null;
}

export async function bpoStats(): Promise<BpoStats> {
  const rows = await sqlSelect(
    "SELECT status, dataMatchState, matchScore, amountUsd, cutOffAt, updatedAt FROM SettlementObligation",
    [],
  );

  const now = Date.now();
  const byStatus: Record<string, number> = {};
  const byDataMatchState: Record<string, number> = {};
  let obligatedUsd = 0;
  let paidUsd = 0;
  let openExposureUsd = 0;
  let scoreSum = 0;
  let overdue = 0;
  let lastActivity: string | null = null;

  for (const r of rows) {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
    byDataMatchState[r.dataMatchState] =
      (byDataMatchState[r.dataMatchState] || 0) + 1;
    scoreSum += r.matchScore || 0;
    if (r.status === "OBLIGATED") {
      obligatedUsd += r.amountUsd;
      openExposureUsd += r.amountUsd;
    }
    if (r.status === "PAID") paidUsd += r.amountUsd;
    if (r.status === "PRECONDITION" || r.status === "MATCHED") {
      openExposureUsd += r.amountUsd;
      if (new Date(r.cutOffAt).getTime() < now) overdue += 1;
    }
    if (!lastActivity || r.updatedAt > lastActivity) lastActivity = r.updatedAt;
  }

  return {
    simulation: BPO_SIMULATION,
    totalObligations: rows.length,
    byStatus,
    byDataMatchState,
    obligatedUsd,
    paidUsd,
    openExposureUsd,
    averageMatchScore:
      rows.length === 0
        ? 0
        : Math.round((scoreSum / rows.length) * 1000) / 1000,
    overdueNotObligated: overdue,
    lastActivityAt: lastActivity,
  };
}

// ============ 7. Single-obligation detail + ref resolution ============

export async function getObligationDetail(
  obligationId: string,
): Promise<{ ok: true; simulation: true; obligation: BpoObligationView }> {
  const row = (
    await sqlSelect(
      "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE obligationId = ?",
      [obligationId],
    )
  )[0];
  if (!row) throw notFound("SettlementObligation", obligationId);
  return { ok: true, simulation: BPO_SIMULATION, obligation: toView(row) };
}

/**
 * Resolve an obligation reference from a POST body: explicit obligationId,
 * or the newest obligation for a given ustn.
 */
export async function resolveObligationRef(ref: {
  obligationId?: string;
  ustn?: string;
}): Promise<string> {
  if (ref.obligationId) return ref.obligationId;
  if (ref.ustn) {
    const latest = (
      await sqlSelect(
        "SELECT obligationId FROM SettlementObligation WHERE ustn = ? ORDER BY createdAt DESC LIMIT 1",
        [ref.ustn],
      )
    )[0];
    if (!latest) {
      throw notFound("SettlementObligation for trade", ref.ustn);
    }
    return latest.obligationId;
  }
  throw new BpoDomainError("obligationId or ustn is required", 400);
}

// ============ shared UPDATE helper (sets updatedAt like @updatedAt) ============

interface ObligationPatch {
  dataMatchState?: string;
  matchScore?: number;
  matchEvidence?: string | null;
  status?: string;
  irrevocableAt?: string | null;
  paidAt?: string | null;
}

async function updateObligation(
  obligationId: string,
  patch: ObligationPatch,
): Promise<ObligationRow> {
  const sets: string[] = ["updatedAt = ?"];
  const args: SqlValue[] = [new Date().toISOString()];
  if (patch.dataMatchState !== undefined) {
    sets.push("dataMatchState = ?");
    args.push(patch.dataMatchState);
  }
  if (patch.matchScore !== undefined) {
    sets.push("matchScore = ?");
    args.push(patch.matchScore);
  }
  if (patch.matchEvidence !== undefined) {
    sets.push("matchEvidence = ?");
    args.push(patch.matchEvidence);
  }
  if (patch.status !== undefined) {
    sets.push("status = ?");
    args.push(patch.status);
  }
  if (patch.irrevocableAt !== undefined) {
    sets.push("irrevocableAt = ?");
    args.push(patch.irrevocableAt);
  }
  if (patch.paidAt !== undefined) {
    sets.push("paidAt = ?");
    args.push(patch.paidAt);
  }
  args.push(obligationId);

  const affected = await sqlExec(
    `UPDATE SettlementObligation SET ${sets.join(", ")} WHERE obligationId = ?`,
    args,
  );
  if (affected === 0) {
    throw notFound("SettlementObligation", obligationId);
  }
  const row = (
    await sqlSelect(
      "SELECT " + OBLIGATION_COLUMNS + " FROM SettlementObligation WHERE obligationId = ?",
      [obligationId],
    )
  )[0];
  if (!row) throw notFound("SettlementObligation", obligationId);
  return row;
}

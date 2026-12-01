// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Loom Atomic Append Primitive (L-4 remediation, audit 2026-12-01)
// ═══════════════════════════════════════════════════════════════════════════════
// FINDING L-4 (elevated to P1): the previous append path performed a
// non-atomic read-tip (SELECT latest loomHash) followed by a separate INSERT.
// Two concurrent appends could both read the same tip and both commit rows
// claiming the SAME predecessor — a chain fork with competing successor
// links. Ten separate call sites each implemented their own variant of this
// pattern (some with unstable bare-`createdAt` ordering, some with no chain
// linkage at all), multiplying the race surface.
//
// REMEDIATION — single canonical primitive with database-enforced conflict
// control (optimistic concurrency via unique constraints):
//
//   • `seq Int @unique`          — chain sequence number; total order is the
//     seq order, immune to same-millisecond insert ambiguity.
//   • `previousHash` UNIQUE      — a chain (not a tree) permits each hash to
//     be the predecessor of EXACTLY ONE decision. A duplicate-predecessor
//     INSERT is rejected by the database itself.
//
// APPEND PROTOCOL (per attempt):
//   1. Read the current chain tip (highest seq, its loomHash).
//   2. Compute seq = tip.seq + 1, previousHash = tip.loomHash.
//   3. Sign + hash the canonical decision JSON.
//   4. INSERT. If a concurrent writer committed first, the INSERT violates
//      the unique index on `seq` or `previousHash` and is REJECTED by the
//      database → retry with a fresh tip read (jittered backoff, max 8
//      attempts). The loser's link is never accepted; every accepted
//      decision has exactly one valid predecessor.
//
// SQLite NULL semantics: unique indexes treat NULLs as distinct, so legacy
// chains (previousHash NULL) and the not-yet-backfilled seq remain valid
// until `scripts/audit/loom-seq-backfill.ts` migrates them.
//
// TEST HOOK: SGTX_LOOM_TEST_APPEND_DELAY_MS (non-production only) injects a
// delay between the tip read and the INSERT so stress tests can
// deterministically force the conflict window. It is inert in production.
// ═══════════════════════════════════════════════════════════════════════════════
import { db } from "@/lib/db";
import { createHash } from "crypto";
import { signWithPlatformKeySync } from "@/lib/sgtx/crypto/platform-key";
import { logger } from "@/lib/sgtx/logger";

export const MAX_LOOM_APPEND_ATTEMPTS = 8;

/** Insert acked but not durably present on read-back (local-file adapter race). */
export class PhantomCommitError extends Error {
  public readonly decisionId: string;
  constructor(decisionId: string) {
    super(`Loom append phantom commit: INSERT for ${decisionId} resolved but the row is not present on read-back — treating as transient and retrying.`);
    this.name = "PhantomCommitError";
    this.decisionId = decisionId;
  }
}

export class LoomAppendConflictError extends Error {
  public readonly attempts: number;
  public readonly decisionId: string;
  constructor(decisionId: string, attempts: number, detail: string) {
    super(
      `Loom append conflict: could not commit decision ${decisionId} after ${attempts} attempts ` +
        `(chain tip kept moving: ${detail}). The decision was NOT appended — no partial state exists.`
    );
    this.name = "LoomAppendConflictError";
    this.attempts = attempts;
    this.decisionId = decisionId;
  }
}

function sha256(data: string): string {
  return "sha256:" + createHash("sha256").update(data).digest("hex");
}

export interface LoomAppendInput {
  decisionId: string;
  action: string;
  actorGtid?: string | null;
  actorEmployeeId?: string | null;
  traderMode?: string | null;
  resourceUstn?: string | null;
  payload?: unknown;
  /** Verdict label (canonical: ALLOW | DENY | CONDITIONAL; FEE_LOCK historically uses APPROVED). */
  verdict: string;
  /** Conditions array — stored as JSON; must serialise identically at audit time. */
  conditions: unknown[];
  tenantMessage?: unknown;
  moduleVersions?: Record<string, string>;
  aiConfidence?: number | null;
}

export interface LoomAppendResult {
  decisionId: string;
  loomHash: string;
  previousHash: string | null;
  signature: string;
  seq: number;
  attempts: number;
  retried: boolean;
}

/** The current chain tip: highest `seq` row (falls back to (createdAt,id) for legacy rows). */
export async function getChainTip(): Promise<{ seq: number | null; loomHash: string; decisionId: string } | null> {
  const tip = await db.governorDecision.findFirst({
    orderBy: [{ seq: "desc" }, { createdAt: "desc" }, { id: "desc" }],
    select: { seq: true, loomHash: true, decisionId: true },
  });
  if (!tip) return null;
  return { seq: tip.seq ?? null, loomHash: tip.loomHash, decisionId: tip.decisionId };
}

/** Canonical decision serialisation — MUST stay byte-identical to auditFullLoomChain()'s recompute. */
export function buildDecisionJson(input: {
  decisionId: string;
  action: string;
  actorGtid: string | null;
  verdict: string;
  conditions: unknown[];
  previousHash: string | null;
}): string {
  return JSON.stringify({
    decisionId: input.decisionId,
    action: input.action,
    actorGtid: input.actorGtid ?? null,
    verdict: input.verdict,
    conditions: input.conditions,
    previousHash: input.previousHash,
  });
}

function isUniqueViolation(e: unknown): boolean {
  const err = e as { code?: string; message?: string };
  if (err?.code === "P2002") return true; // Prisma unique-constraint violation
  const msg = String(err?.message || "");
  return (
    msg.includes("UNIQUE constraint failed") &&
    (msg.includes("GovernorDecision.seq") || msg.includes("GovernorDecision.previousHash") || msg.includes("GovernorDecision.decisionId"))
  );
}

function isBusyOrLocked(e: unknown): boolean {
  const err = e as { code?: string; message?: string };
  if (err?.code === "P1001" || err?.code === "P1002" || err?.code === "P2034") return true;
  const msg = String(err?.message || "");
  return (
    msg.includes("database is locked") ||
    msg.includes("SQLITE_BUSY") ||
    msg.includes("SQLITE_LOCKED") ||
    msg.includes("write conflict") ||
    // Transient contention under concurrent writers: libsql operations can
    // time out waiting for the SQLite write lock — safe to retry with backoff.
    msg.includes("Operation has timed out") ||
    msg.includes("timed out")
  );
}

function jitteredBackoffMs(attempt: number): number {
  // 50..800ms exponential base + up to 120ms jitter — the jitter decorrelates
  // competing writers so retries stagger instead of re-synchronising.
  const base = Math.min(50 * Math.pow(2, attempt - 1), 800); // 50,100,200,400,800,800,800
  return base + Math.floor(Math.random() * 120);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Atomically append one decision to the Loom hash chain.
 * Conflict-controlled: competing concurrent appends are serialised by the
 * unique constraints on (seq, previousHash); the loser retries against the
 * new tip. Throws LoomAppendConflictError only after MAX_LOOM_APPEND_ATTEMPTS
 * consecutive conflicts — in which case NOTHING was appended.
 */
export async function appendGovernorDecision(input: LoomAppendInput): Promise<LoomAppendResult> {
  const testDelayMs =
    process.env.NODE_ENV === "production" ? 0 : Math.max(0, Number(process.env.SGTX_LOOM_TEST_APPEND_DELAY_MS || 0));

  let attempts = 0;
  let lastConflict = "";
  while (true) {
    attempts++;
    // The ENTIRE attempt (tip read + hash + insert) is inside the retry scope:
    // under heavy write contention even the tip read can hit a transient
    // SQLITE_BUSY / operation timeout — retrying the whole read-compute-insert
    // cycle is always safe (nothing is committed until the INSERT succeeds).
    try {
    // ── 1. Read the current tip (fresh every attempt) ─────────────────────────
    const tip = await getChainTip();
    const seq = (tip?.seq ?? 0) + 1;
    const previousHash = tip?.loomHash ?? null;

    // TEST HOOK — deterministically widen the conflict window (non-production).
    if (testDelayMs > 0) await sleep(testDelayMs);

    // ── 2. Canonical serialisation + signature + chain hash ──────────────────
    const decisionJson = buildDecisionJson({
      decisionId: input.decisionId,
      action: input.action,
      actorGtid: input.actorGtid || null,
      verdict: input.verdict,
      conditions: input.conditions,
      previousHash,
    });
    const signature = signWithPlatformKeySync(decisionJson);
    const loomHash = sha256((previousHash || "genesis") + decisionJson + signature);

    // ── 3. Insert — database enforces seq + previousHash uniqueness ──────────
    {
      await db.governorDecision.create({
        data: {
          decisionId: input.decisionId,
          action: input.action,
          actorGtid: input.actorGtid || null,
          actorEmployeeId: input.actorEmployeeId || null,
          traderMode: input.traderMode || null,
          resourceUstn: input.resourceUstn || null,
          payload: input.payload === undefined || input.payload === null ? null : JSON.stringify(input.payload),
          verdict: input.verdict,
          conditions: JSON.stringify(input.conditions ?? []),
          tenantMessage:
            input.tenantMessage === undefined || input.tenantMessage === null
              ? null
              : typeof input.tenantMessage === "string"
                ? input.tenantMessage
                : JSON.stringify(input.tenantMessage),
          loomHash,
          previousHash,
          signature,
          moduleVersions: JSON.stringify(input.moduleVersions ?? {}),
          aiConfidence: input.aiConfidence ?? null,
          seq,
        },
      });
      // ── 4. DURABILITY READ-BACK (phantom-commit guard) ─────────────────────
      // Under heavy multi-process contention on a LOCAL file database, the
      // libsql adapter can resolve the INSERT before the commit is durable —
      // an abrupt process end then drops the row although create() resolved
      // (empirically observed in the L-4 stress suite: ~5/80 acked inserts
      // vanished). Verify the row is actually present before reporting
      // success; a phantom ack is treated as a transient failure and retried.
      // (Remote Turso acks only after server-side durability, so this guard
      // is defence-in-depth there.)
      const persisted = await db.governorDecision.findFirst({
        where: { decisionId: input.decisionId },
        select: { seq: true },
      });
      if (persisted) {
        // DURABILITY ESCALATION (local file databases only): a committed WAL
        // frame can still be lost to a WAL-recreation race when many processes
        // exit concurrently (observed in the L-4 stress suite). A FULL
        // checkpoint merges committed frames into the main DB file, making the
        // append durable against later WAL sidecar races. No-op/ignored for
        // remote Turso (server-side durability already guaranteed).
        if (process.env.DATABASE_URL?.startsWith("file:")) {
          try {
            await db.$executeRawUnsafe("PRAGMA wal_checkpoint(FULL)");
          } catch {
            /* checkpoint is best-effort durability escalation */
          }
        }
      } else {
        throw new PhantomCommitError(input.decisionId);
      }
      if (attempts > 1) {
        logger.info?.(`[loom] decision ${input.decisionId} appended on attempt ${attempts} (conflict-retried)`);
      }
      return { decisionId: input.decisionId, loomHash, previousHash, signature, seq: persisted.seq ?? seq, attempts, retried: attempts > 1 };
    }
    } catch (e) {
      const phantom = e instanceof PhantomCommitError || String((e as Error)?.message || "").includes("phantom commit");
      if (phantom || isUniqueViolation(e) || isBusyOrLocked(e)) {
        lastConflict = phantom ? "phantom-commit (insert acked, row absent on read-back)" : isUniqueViolation(e) ? "unique-constraint (seq/previousHash/decisionId)" : "db busy/locked/timeout";
        if (attempts >= MAX_LOOM_APPEND_ATTEMPTS) {
          throw new LoomAppendConflictError(input.decisionId, attempts, lastConflict);
        }
        await sleep(jitteredBackoffMs(attempts));
        continue; // retry the whole read-compute-insert cycle against the fresh tip
      }
      throw e;
    }
  }
}

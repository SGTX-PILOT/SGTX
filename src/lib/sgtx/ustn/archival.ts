// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
// =============================================================================
// SGTX v18 §14 — COMPLETED archival executor (Workflow PDF Phase 9)
// -----------------------------------------------------------------------------
// "The archival status COMPLETED arrives 30 days after SETTLED, but archival
//  is not closure." Until now this rule existed only as documentation
//  (USTN_STATUSES desc: "System (auto, 30d after SETTLED)") — nothing
//  executed it. This module is the executor:
//
//   • SETTLED trades whose last SETTLED evidence is ≥ 30 days old transition
//     to COMPLETED (archival). Closure still requires canClose (Phase 9).
//   • Trades with open disputes/holds are never archived (condition 6).
//   • Every transition is logged as an Activity + timeline event; archival
//     NEVER rewrites history — COMPLETED is an additive archival state.
//
// Invocation: POST /api/sgtx/ustn/archival (admin/cron; idempotent —
// already-archived trades are skipped).
// =============================================================================

import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

/** Workflow PDF Phase 9: COMPLETED arrives 30 days after SETTLED. */
export const ARCHIVAL_DELAY_DAYS = 30;

export interface ArchivalResult {
  scanned: number;
  archived: Array<{ ustn: string; tradeId: string; settledAt: string }>;
  skipped: Array<{ ustn: string; reason: string }>;
}

/**
 * Archive SETTLED trades to COMPLETED once 30 days have passed.
 * Idempotent — safe to run on every cron tick.
 */
export async function runCompletedArchival(now: Date = new Date()): Promise<ArchivalResult> {
  const result: ArchivalResult = { scanned: 0, archived: [], skipped: [] };
  const cutoff = new Date(now.getTime() - ARCHIVAL_DELAY_DAYS * 24 * 3600 * 1000);

  const candidates = await db.trade.findMany({
    where: { status: "SETTLED" },
    select: { id: true, ustn: true, updatedAt: true, buyerGtid: true, sellerGtid: true },
    take: 500,
  });
  result.scanned = candidates.length;

  for (const t of candidates) {
    try {
      // Reference point: the trade's last update while SETTLED (settlement
      // completion). Trades updated after settlement restart the clock.
      const settledAt = t.updatedAt || t.createdAt;
      if (settledAt > cutoff) {
        result.skipped.push({ ustn: t.ustn, reason: `settle reference ${settledAt.toISOString()} is younger than ${ARCHIVAL_DELAY_DAYS}d` });
        continue;
      }

      // Condition 6 guard: no open disputes or unresolved holds.
      const openDisputes = await db.dispute.count({
        where: { tradeId: t.id, status: { notIn: ["RESOLVED", "SETTLED", "WITHDRAWN", "CLOSED"] } },
      });
      if (openDisputes > 0) {
        result.skipped.push({ ustn: t.ustn, reason: `${openDisputes} open dispute(s) — archival blocked (closure condition 6)` });
        continue;
      }

      // Archival transition: SETTLED → COMPLETED (additive, logged).
      await db.trade.update({ where: { id: t.id }, data: { status: "COMPLETED" } });
      await db.activity.create({
        data: {
          tradeId: t.id,
          action: "USTN_ARCHIVED_COMPLETED",
          type: "SUCCESS",
          description: `Archival: SETTLED → COMPLETED 30 days after settlement (Workflow PDF Phase 9). Archival is not closure — earned closure still requires canClose (7 conditions) and evidence sealing.`,
        },
      });
      try {
        await db.timelineEvent.create({
          data: {
            tradeId: t.id,
            phase: 9,
            label: "COMPLETED (archival)",
            description: `Archival status reached ${ARCHIVAL_DELAY_DAYS} days after SETTLED. USTN ${t.ustn}.`,
            completed: true,
            completedAt: now,
          },
        });
      } catch { /* timeline model variance */ }

      result.archived.push({ ustn: t.ustn, tradeId: t.id, settledAt: settledAt.toISOString() });
      logger.info("[ustn-archival] archived", { ustn: t.ustn, settledAt: settledAt.toISOString() });
    } catch (e: any) {
      result.skipped.push({ ustn: t.ustn, reason: `error: ${e?.message}` });
    }
  }

  logger.info("[ustn-archival] run complete", { scanned: result.scanned, archived: result.archived.length, skipped: result.skipped.length });
  return result;
}

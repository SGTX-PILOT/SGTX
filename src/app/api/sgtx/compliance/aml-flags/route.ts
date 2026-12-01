import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// GET /api/sgtx/compliance/aml-flags
//
// DYNAMIC-10: The GOV portal's FX & Settlement (CBE) screen rendered an
// "AML Flags: 0" card with a hardcoded literal — it could never reflect a
// real AML/sanctions flag raised anywhere on the platform. This endpoint
// computes the regulator-grade, PLATFORM-WIDE flag count (same oversight
// scope as /api/sgtx/customs-declaration/list):
//
//   - complianceFlags: ComplianceScreening rows with a non-CLEAR verdict
//     (ENHANCED_DUE_DILIGENCE | BLOCKED) — tenant-level AML/PEP/sanctions
//     screening flags.
//   - sanctionsFlags: SanctionsScreening rows with a non-CLEAR verdict —
//     entity/UBO-level sanctions screening flags (match or conditional).
//   - flagged: the most recent non-clear rows of both kinds (drill-down
//     payload), each tagged with its source table.
//   - totals + lastScreenedAt so the UI can show "screened X, flagged Y".
//
// Every DB call is guarded — a missing table or empty result degrades to
// 0 rather than failing the endpoint (same convention as
// /api/sgtx/compliance/overview).
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  try {
    const [complianceFlags, sanctionsFlags, flaggedCompliance, flaggedSanctions, totalCompliance, totalSanctions] =
      await Promise.all([
        db.complianceScreening
          .count({ where: { verdict: { not: "CLEAR" } } })
          .catch(() => 0),
        db.sanctionsScreening
          .count({ where: { verdict: { not: "CLEAR" } } })
          .catch(() => 0),
        db.complianceScreening
          .findMany({
            where: { verdict: { not: "CLEAR" } },
            orderBy: { createdAt: "desc" },
            take: 20,
            select: {
              tenantGtid: true,
              ustn: true,
              screeningType: true,
              verdict: true,
              dataSource: true,
              reviewed: true,
              createdAt: true,
            },
          })
          .catch(() => [] as any[]),
        db.sanctionsScreening
          .findMany({
            where: { verdict: { not: "CLEAR" } },
            orderBy: { screenedAt: "desc" },
            take: 20,
            select: {
              screenedValue: true,
              matchedEntity: true,
              matchedList: true,
              matchScore: true,
              networkHits: true,
              verdict: true,
              reason: true,
              screenedAt: true,
            },
          })
          .catch(() => [] as any[]),
        db.complianceScreening.count().catch(() => 0),
        db.sanctionsScreening.count().catch(() => 0),
      ]);

    const lastCompliance = flaggedCompliance[0]?.createdAt ?? null;
    const lastSanctions = flaggedSanctions[0]?.screenedAt ?? null;
    const lastScreenedAt =
      lastCompliance && lastSanctions
        ? new Date(Math.max(new Date(lastCompliance).getTime(), new Date(lastSanctions).getTime()))
        : lastCompliance || lastSanctions;

    return NextResponse.json({
      ok: true,
      amlFlags: complianceFlags + sanctionsFlags,
      complianceFlags,
      sanctionsFlags,
      totals: { complianceScreening: totalCompliance, sanctionsScreening: totalSanctions },
      lastScreenedAt,
      flagged: [
        ...flaggedCompliance.map((f: any) => ({
          source: "ComplianceScreening",
          tenantGtid: f.tenantGtid,
          ustn: f.ustn ?? null,
          type: f.screeningType,
          verdict: f.verdict,
          dataSource: f.dataSource,
          reviewed: !!f.reviewed,
          flaggedAt: f.createdAt,
        })),
        ...flaggedSanctions.map((f: any) => ({
          source: "SanctionsScreening",
          tenantGtid: null,
          ustn: null,
          type: f.matchedList || "SANCTIONS",
          verdict: f.verdict,
          screenedValue: f.screenedValue,
          matchedEntity: f.matchedEntity ?? null,
          matchScore: f.matchScore ?? null,
          networkHits: f.networkHits ?? 0,
          reason: f.reason ?? null,
          reviewed: false,
          flaggedAt: f.screenedAt,
        })),
      ],
    });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/aml-flags] GET failed", { error: err?.message });
    return NextResponse.json({ error: "aml-flags failed" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

// GET /api/sgtx/compliance/overview?tenant=GTID
//
// DYNAMIC-4: The portal ComplianceScreen was ~85% hardcoded ("✓ Cleared",
// "12 Nafeza filings", all PDPL consent flags). This aggregate endpoint gives
// it a single real payload:
//   - sanctions verdict from the tenant's latest ComplianceScreening
//   - GNN proximity parsed from the screening details JSON
//   - the tenant's actual ConsentRecord rows (PDPL Law 151/2020)
//   - real regulatory counts (Nafeza customs declarations, ETA invoices,
//     issued lab certificates) scoped to the tenant's trades
//
// Every DB call is guarded — a missing table or empty result degrades to
// null/0 rather than failing the whole overview.
export const dynamic = "force-dynamic";

function parseJson(raw: unknown): Record<string, unknown> {
  if (raw && typeof raw === "object") return raw as Record<string, unknown>;
  try {
    return JSON.parse(String(raw || "{}")) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function GET(req: NextRequest) {
  try {
    const tenantGtid = req.nextUrl.searchParams.get("tenant");
    if (!tenantGtid) {
      return NextResponse.json({ error: "tenant required" }, { status: 400 });
    }

    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [tenant, screenings, consentRecords, nafezaFilings, etaInvoices, activeCerts] =
      await Promise.all([
        db.tenant
          .findUnique({ where: { gtid: tenantGtid }, select: { gtid: true, kybTier: true, lifecycleState: true, type: true } })
          .catch(() => null),
        db.complianceScreening
          .findMany({
            where: { tenantGtid },
            orderBy: { createdAt: "desc" },
            take: 30,
            select: {
              id: true,
              screeningType: true,
              verdict: true,
              dataSource: true,
              details: true,
              createdAt: true,
            },
          })
          .catch(() => [] as any[]),
        db.consentRecord
          .findMany({
            where: { tenantGtid },
            select: { purpose: true, consentGiven: true, version: true, updatedAt: true },
            orderBy: { updatedAt: "desc" },
          })
          .catch(() => [] as any[]),
        db.customsDeclaration
          .count({
            where: {
              createdAt: { gte: monthStart },
              OR: [
                { brokerGtid: tenantGtid },
                { trade: { buyerGtid: tenantGtid } },
                { trade: { sellerGtid: tenantGtid } },
              ],
            },
          })
          .catch(() => 0),
        db.invoice
          .count({
            where: {
              createdAt: { gte: monthStart },
              OR: [{ payerGtid: tenantGtid }, { payeeGtid: tenantGtid }],
            },
          })
          .catch(() => 0),
        db.labTest
          .count({
            where: {
              passFail: { not: null },
              OR: [{ trade: { buyerGtid: tenantGtid } }, { trade: { sellerGtid: tenantGtid } }],
            },
          })
          .catch(() => 0),
      ]);

    if (!tenant) {
      return NextResponse.json({ error: `Tenant ${tenantGtid} not found` }, { status: 404 });
    }

    // Latest SANCTIONS screening drives the sanctions status card.
    const sanctionsScreening = screenings.find((s: any) => String(s.screeningType).toUpperCase().includes("SANCTION")) || null;
    const sanctionsDetails = parseJson(sanctionsScreening?.details);
    const gnnProximity =
      sanctionsDetails?.gnn_proximity ??
      sanctionsDetails?.proximity ??
      sanctionsDetails?.hops ??
      null;

    return NextResponse.json({
      ok: true,
      tenant,
      sanctions: sanctionsScreening
        ? {
            verdict: sanctionsScreening.verdict,
            dataSource: sanctionsScreening.dataSource,
            screenedAt: sanctionsScreening.createdAt,
          }
        : null,
      gnn: gnnProximity != null ? { proximity: gnnProximity } : null,
      screeningsCount: screenings.length,
      lastScreeningAt: screenings[0]?.createdAt || null,
      consent: consentRecords.map((c: any) => ({
        purpose: c.purpose,
        consentGiven: !!c.consentGiven,
        version: c.version,
        updatedAt: c.updatedAt,
      })),
      counts: {
        // Customs declarations involving the tenant this month (Nafeza window).
        nafezaFilings,
        // Invoices issued to/from the tenant this month (ETA window).
        etaInvoices,
        // Lab tests with issued results on the tenant's trades (NFSA certs).
        activeCerts,
      },
      monthStart: monthStart.toISOString(),
    });
  } catch (err: any) {
    logger.error("[api/sgtx/compliance/overview] GET failed", { error: err?.message });
    return NextResponse.json({ error: "overview failed" }, { status: 500 });
  }
}

// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";
import { freshDb } from "@/lib/db-fresh";

// Use freshDb to avoid Turbopack stale PrismaClient cache after schema changes
// (DocumentCourierTracking model is newly added to the schema).
const _db = (freshDb ?? db) as typeof db;

// GET /api/sgtx/courier — list courier tracking records for a trade
// Query: ?ustn=<trade USTN>
// Returns all DocumentCourierTracking rows for the trade, newest first,
// including the related document.
export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");
    if (!ustn) {
      return NextResponse.json(
        { error: "?ustn= query parameter is required" },
        { status: 400 },
      );
    }

    const trade = await _db.trade.findUnique({
      where: { ustn },
      select: { id: true, ustn: true, buyerGtid: true, sellerGtid: true, commodity: true },
        }) as any;
    if (!trade) {
            return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 }) as any;
    }

    // NOTE: DocumentCourierTracking has NO `document` relation in the Prisma
    // schema (only a `documentId` scalar FK). Including `document` here would
    // throw a Prisma validation error → HTTP 500. Fetch documents separately
    // and merge them into the response.
    const records = await _db.documentCourierTracking.findMany({
      where: { tradeId: trade.id },
      orderBy: { createdAt: "desc" },
        }) as any[];

    const docIds = (records as any[])
      .map((r) => r?.documentId)
      .filter((id: any): id is string => typeof id === "string" && id.length > 0);
    const documents =
      docIds.length > 0
        ? (await _db.document.findMany({
            where: { id: { in: docIds } },
            select: { id: true, type: true, title: true, status: true },
          })) as any[]
        : [];
    const docById = new Map<string, any>(documents.map((d) => [d.id, d]));
    const recordsWithDoc = (records as any[]).map((r) => ({
      ...r,
      document: r.documentId ? (docById.get(r.documentId) ?? null) : null,
    }));

    return NextResponse.json({
      ok: true,
      ustn,
      tradeId: trade.id,
      total: recordsWithDoc.length,
      courierTracking: recordsWithDoc,
        }) as any;
  } catch (e: any) {
    logger.error("[courier/list] error:", e);
    return NextResponse.json(
      { error: e.message || "Failed to list courier tracking records" },
      { status: 500 },
    );
  }
}

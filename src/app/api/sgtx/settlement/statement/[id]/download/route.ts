// 3B.7.6 — Statement Download (PDF/CSV/JSON)
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { generateStatementDownload } from "@/lib/sgtx/settlement";
import { getCaller } from "@/lib/sgtx/auth/caller";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  // P0 SECURITY FIX (Task 6-D): IDOR — previously the route fetched the
  // monthly statement by id alone, so an authenticated tenant could download
  // another tenant's settlement statement (CSV/PDF/JSON) by guessing the id.
  // Now scoped to the caller's tenantGtid via post-fetch ownership check.
  const caller = getCaller(req);
  if (!caller.isAuthenticated || !caller.tenantGtid) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }
  const { id } = await params;
  const format = req.nextUrl.searchParams.get("format") || "json";

  const statement = await db.monthlyStatement.findUnique({ where: { id } });
  if (!statement || statement.tenantGtid !== caller.tenantGtid) {
    return NextResponse.json({ error: "Statement not found" }, { status: 404 });
  }

  const content = generateStatementDownload(statement, format as "pdf" | "csv" | "json");

  if (format === "json") {
    return new NextResponse(content, { headers: { "Content-Type": "application/json", "Content-Disposition": `attachment; filename="${statement.statementId}.json"` } });
  }
  if (format === "csv") {
    return new NextResponse(content, { headers: { "Content-Type": "text/csv", "Content-Disposition": `attachment; filename="${statement.statementId}.csv"` } });
  }
  // PDF (text placeholder for now)
  return new NextResponse(content, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${statement.statementId}.pdf"` } });
}

// @ts-nocheck
// SGTX Phase 4 §4 — Government Submissions API
//   GET /api/sgtx/government/submissions — list connector-submission log rows
//   Query: ?ustn=&apiName=&status=
//   NOTE: The schema has no dedicated GovernmentSubmission table; the
//   authoritative submission audit log is IntegrationConnectorLog (every
//   cargox/nafeza/eta/gateway call writes a row via logConnectorCall()).
//   This endpoint exposes that log under the "submissions" surface with
//   field aliases for backwards compatibility with the §4 spec wording.
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { logger } from "@/lib/sgtx/logger";

import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const ustn = url.searchParams.get("ustn") || undefined;
    const workflowStepId = url.searchParams.get("workflowStepId") || undefined;
    const connectorId = url.searchParams.get("connectorId") || undefined;
    const status = url.searchParams.get("status") || undefined;
    const submissionType = url.searchParams.get("submissionType") || undefined;

    // Remap §4 spec fields → IntegrationConnectorLog columns.
    // workflowStepId / submissionType have no direct column on this table;
    // connectorId maps semantically to apiName (CARGOX / NAFEZA / ETA / …).
    const where: Record<string, unknown> = {};
    if (ustn) where.ustn = ustn;
    if (connectorId) where.apiName = connectorId.toUpperCase();
    if (status) where.status = status;
    // workflowStepId / submissionType: ignored (no schema column). A future
    // migration may add a JSON metadata column to filter on these.

    const submissions = await db.integrationConnectorLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    // Alias columns to the §4 spec surface so the API contract is stable.
    const mapped = submissions.map((s: any) => ({
      id: s.id,
      submissionId: s.logId,
      connectorId: s.apiName,
      ustn: s.ustn,
      submissionType: s.apiName, // alias: CARGOX/NAFEZA/ETA
      workflowStepId: null, // not persisted on this table
      status: s.status,
      endpoint: s.endpoint,
      statusCode: s.statusCode,
      attemptCount: s.attemptCount,
      errorMessage: s.errorMessage,
      requestBody: s.requestBody,
      responseBody: s.responseBody,
      createdAt: s.createdAt,
      updatedAt: s.updatedAt,
    }));
    void workflowStepId;
    void submissionType;
    return NextResponse.json({
      submissions: mapped,
      count: mapped.length,
    });
  } catch (err: any) {
    logger.error("[api/sgtx/government/submissions] GET failed", {
      error: err?.message,
    });
    const __mapped = mapDomainError(err);
    return NextResponse.json(
      { error: __mapped.message },
      { status: __mapped.status },
    );
  }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { PrismaClient } from "@prisma/client";

export const dynamic = "force-dynamic";

export async function GET() {
  const anyDb = db as unknown as Record<string, unknown>;
  return NextResponse.json({
    hasModel: typeof anyDb.tenantWebhookRegistration,
    ctorName: PrismaClient?.name,
    ctorId: String(PrismaClient).slice(0, 80),
    isInstance: db instanceof PrismaClient,
    sampleModels: {
      tenant: typeof anyDb.tenant,
      trade: typeof anyDb.trade,
      worldwideRoutesSyncLog: typeof anyDb.worldwideRoutesSyncLog,
    },
  });
}

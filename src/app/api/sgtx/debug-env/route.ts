import { NextResponse } from "next/server";
import { getCaller, requireAdmin } from "@/lib/sgtx/auth/caller";

// P0 SECURITY FIX (CERT-36): This endpoint was previously public (whitelisted
// in middleware PUBLIC_ROUTES). It disclosed which integrations are configured
// (info disclosure — tells an attacker which services are/aren't set up).
//
// It is now:
//   1. Removed from PUBLIC_ROUTES (middleware auth-gates it)
//   2. Requires an admin role (OWNER or ADMIN) checked via the JWT-derived
//      identity headers injected by middleware
//
// It still returns only "configured"/"missing" status — never raw secrets.
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // Admin-only: require an authenticated admin session
  const caller = getCaller(req as any);
  const adminCheck = requireAdmin(caller);
  if (!adminCheck.authorized) {
    return NextResponse.json(
      { error: "Admin access required", code: "ADMIN_ONLY" },
      { status: 403 },
    );
  }

  const isProduction = process.env.NODE_ENV === "production";

  if (isProduction) {
    return NextResponse.json({
      environment: "production",
      database: process.env.DATABASE_URL ? "configured" : "missing",
      turso: process.env.TURSO_AUTH_TOKEN ? "configured" : "missing",
      aisStream: process.env.AIS_STREAM_API_KEY ? "configured" : "missing",
      fred: process.env.FRED_API_KEY ? "configured" : "missing",
      huggingface: process.env.HUGGINGFACE_API_KEY ? "configured" : "missing",
      gemini: process.env.GEMINI_API_KEY ? "configured" : "missing",
      groq: process.env.GROQ_API_KEY ? "configured" : "missing",
      sentry: process.env.SENTRY_DSN ? "configured" : "not-configured",
      requestedBy: caller.tenantGtid,
      note: "Production mode — secrets are not exposed. Only configuration status is returned.",
    });
  }

  return NextResponse.json({
    environment: "development",
    database: process.env.DATABASE_URL ? "configured" : "missing",
    turso: process.env.TURSO_AUTH_TOKEN ? "configured" : "missing",
    aisStream: process.env.AIS_STREAM_API_KEY ? "configured" : "missing",
    fred: process.env.FRED_API_KEY ? "configured" : "missing",
    huggingface: process.env.HUGGINGFACE_API_KEY ? "configured" : "missing",
    gemini: process.env.GEMINI_API_KEY ? "configured" : "missing",
    groq: process.env.GROQ_API_KEY ? "configured" : "missing",
    sentry: process.env.SENTRY_DSN ? "configured" : "not-configured",
    requestedBy: caller.tenantGtid,
  });
}

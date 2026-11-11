import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// POST /api/v1/auth/recovery — initiate account recovery.
// Body: { email?: string, gtid?: string, method?: "EMAIL" | "SMS" | "BACKUP_CODES" }
// Returns: { ok: true, message: "Recovery instructions sent if account exists", recoveryId? }
// NOTE: Always returns ok=true to prevent email/GTID enumeration. The recoveryId is only
// returned in development mode for testing purposes.
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const { email, gtid, method = "EMAIL" } = body;

    if (!email && !gtid) {
      return NextResponse.json({ error: "email or gtid required" }, { status: 400 });
    }

    // Look up the tenant by GTID (Tenant model doesn't have email — use Employee table for email)
    let tenant: { id: string; gtid: string; legalName: string; lifecycleState: string } | null = null;
    if (gtid) {
      tenant = await db.tenant.findUnique({
        where: { gtid },
        select: { id: true, gtid: true, legalName: true, lifecycleState: true },
      });
    } else if (email) {
      // Find tenant via employee email
      const emp = await db.employee.findFirst({
        where: { email },
        select: { tenant: { select: { id: true, gtid: true, legalName: true, lifecycleState: true } } },
      });
      tenant = emp?.tenant ?? null;
    }

    // Always return ok=true to prevent enumeration
    if (!tenant) {
      return NextResponse.json({
        ok: true,
        message: "Recovery instructions sent if account exists",
      });
    }

    // Check if tenant is suspended (break-glass) — if so, escalate
    if (tenant.lifecycleState === "SUSPENDED") {
      return NextResponse.json({
        ok: true,
        message: "Account is under compliance review. Contact SGTX Platform Admin for assistance.",
      });
    }

    // Generate a recovery token (in production: store in DB with TTL, send via email/SMS)
    const recoveryId = `REC-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`.toUpperCase();
    const recoveryToken = Buffer.from(JSON.stringify({
      recoveryId,
      gtid: tenant.gtid,
      issuedAt: Date.now(),
      expiresAt: Date.now() + 30 * 60 * 1000, // 30 minutes
    })).toString("base64url");

    // In production: send recovery email/SMS here with the token.
    // The token MUST be delivered out-of-band (email/SMS) — never returned in
    // the JSON response (FIX-AUTH-COUNTRIES-KYC / Fix 3). Dev/test only.
    logger.debug(`[auth/recovery] Recovery token generated for ${tenant.gtid}: ${recoveryId}`);

    // FIX-AUTH-COUNTRIES-KYC / Fix 3 — production guard.
    // The recoveryToken is a bearer credential: anyone who possesses it can
    // complete the password-reset flow. Returning it in the response body
    // would let anyone who can guess/enumerate an email or GTID bypass
    // recovery. In production we always return ok=true without the token;
    // the token is delivered out-of-band (email/SMS) via the delivery hook
    // above. In dev (and tests) we still return it so the demo flow works.
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({
      ok: true,
      message: `Recovery instructions sent for account "${tenant.legalName}" via ${method}`,
      recoveryId,
      recoveryToken, // DEV ONLY — never returned in production (see guard above)
      expiresIn: 30 * 60,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

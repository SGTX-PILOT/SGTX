// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "@/lib/v1/auth";
import { runReadOnlyVerification } from "@/lib/sgtx/tradetrust";

export const dynamic = "force-dynamic";

function extractSession(req: NextRequest): any {
  const authHeader = req.headers.get("authorization") || "";
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) { const p = verifyToken(token); if (p && p.type !== "refresh") return p; }
  }
  const tenantGtid = req.headers.get("x-tenant-gtid");
  if (tenantGtid) return { sub: tenantGtid, tenantGtid, role: "USER" };
  return null;
}

export async function POST(req: NextRequest) {
  const session = extractSession(req);
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const body = await req.json();
    const result = await runReadOnlyVerification(body, process.env as any, {});
    // Audit trail (read-only, no state mutation)
    try {
      const { db } = await import("@/lib/db");
      await db.activity.create({ data: {
        actorGtid: session.tenantGtid || session.sub,
        action: "TRADETRUST_VERIFY", type: "INFO",
        description: `TradeTrust verification for ${body?.ustn}: ${result.report.outcome}`,
        metadata: JSON.stringify({ ustn: body?.ustn, outcome: result.report.outcome, holder: "NOT_CHECKED", beneficiary: "NOT_CHECKED", reconciliation: "UNRESOLVED", releaseAuthorization: "NOT_GRANTED" }),
      }});
    } catch {}
    return NextResponse.json(result.report, { status: result.exitCode === 0 ? 200 : 422 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Verification error" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({
    endpoint: "POST /api/sgtx/tradetrust/verify",
    mode: "READ_ONLY_POC",
    scope: "Verification only — no minting, transfers, surrender, burning, or cargo release",
    body: { ustn: "string (SGTX format)", documentFormat: "W3C_VC", document: "W3C Verifiable Credential object" },
    output: { outcome: "VERIFIED | REJECTED | UNRESOLVED", ustnExists: "NOT_CHECKED", holder: "NOT_CHECKED", beneficiary: "NOT_CHECKED", reconciliation: "UNRESOLVED", releaseAuthorization: "NOT_GRANTED" },
    env_vars: ["SGTX_TRADETRUST_MODE=READ_ONLY_POC", "TRUSTVC_RPC_PROVIDER_URL", "TRUSTVC_EXPECTED_CHAIN_ID", "TRUSTVC_EXPECTED_TOKEN_REGISTRY", "TRUSTVC_TRUSTED_ISSUER_DIDS"],
  });
}

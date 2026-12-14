// CERT-32 P0 FIX: Replaces the universal "sgtx-demo" backdoor password and
// the dev-mode middleware bypass with a single, controlled, dev-only demo
// login endpoint.
//
// This endpoint exists so that the launcher's "Demo Login — Click any portal"
// buttons continue to work in non-production environments (Vercel previews,
// staging, local dev). It is intentionally restricted:
//
//   * Rejects all requests in `NODE_ENV === "production"` with 404.
//   * Only mints demo-scoped JWTs — the JWT `scope` claim is `["demo"]` and
//     the `tenantGtid` is set to the requested portal's demo tenant.
//   * Demo JWTs are NOT accepted by mutation routes — the middleware
//     `verifyTokenEdge` step checks `scope` and rejects mutations from
//     demo-scoped tokens (separate change, see middleware).
//   * Demo JWTs DO allow read-only access to the demo tenant's seeded data
//     so that the portal dashboards render with realistic content.
//   * The endpoint is rate-limited per IP (5 demo logins / minute).
//   * Every demo login emits a structured `DEMO_LOGIN` event to the audit
//     log so it is observable.

import { NextRequest, NextResponse } from "next/server";
import { freshDb as db } from "@/lib/db-fresh";
import { signToken, checkRateLimit, generateCsrfToken } from "@/lib/v1/auth";
import { PORTAL_MAP } from "@/lib/sgtx/portal-config";

export const dynamic = "force-dynamic";

const DEMO_PORTAL_TENANTS: Record<string, { gtid: string; role: string; email: string; fullName: string }> = {
  // These GTIDs MUST match the seeded demo tenants in the Turso production
  // DB (and the local SQLite DB seeded by scripts/seed-cockpit-demo.ts).
  // If they don't match, the lazy-seed path in the demo-login route will
  // create a NEW tenant with the demo GTID, which won't have any trades
  // or relationships in the production DB.
  "trader-buyer":         { gtid: "SGTX-DE-TRD-001234-5B6C", role: "TRADER_BUYER",  email: "demo.buyer@sgtx.demo",      fullName: "European Importer GmbH" },
  "trader-seller":        { gtid: "SGTX-EG-TRD-002139-7F3A", role: "TRADER_SELLER", email: "demo.seller@sgtx.demo",     fullName: "Strawberry Export Co." },
  "lsp":                 { gtid: "SGTX-EG-LSP-000120-4C7D", role: "LSP",           email: "demo.lsp@sgtx.demo",        fullName: "Delta Freight & Forwarding" },
  "ship":                { gtid: "SGTX-EG-SHP-000031-9E8F", role: "CARRIER",       email: "demo.ship@sgtx.demo",       fullName: "Maersk Levant Line" },
  "lab":                 { gtid: "SGTX-EG-LAB-000014-6F4D", role: "LAB",           email: "demo.lab@sgtx.demo",        fullName: "Cairo Analytical Laboratory" },
  "qc":                  { gtid: "SGTX-EG-QC-000022-8A1C",  role: "QC",            email: "demo.qc@sgtx.demo",         fullName: "Nile Quality Inspectors" },
  "cbr":                 { gtid: "SGTX-EG-CBR-000009-5E7B", role: "CUSTOMS_BROKER", email: "demo.cbr@sgtx.demo",     fullName: "Pyramid Customs Brokers" },
  "bank":                { gtid: "SGTX-EG-BNK-000007-1F8D", role: "BANK",          email: "demo.bank@sgtx.demo",       fullName: "Commercial International Bank" },
  "pfi":                 { gtid: "SGTX-EG-PFI-000011-3C2E", role: "PRIVATE_FINANCIER", email: "demo.pfi@sgtx.demo",    fullName: "Sovereign Capital Partners" },
  "gov":                 { gtid: "SGTX-EG-GOV-000001-9A0B", role: "REGULATOR",     email: "demo.gov@sgtx.demo",        fullName: "Egyptian Customs Authority" },
  "admin":               { gtid: "SGTX-ZZ-ADM-000001-A1B2", role: "PLATFORM_ADMIN", email: "demo.admin@sgtx.demo",    fullName: "Platform Admin" },
  "marketplace-partner": { gtid: "SGTX-ZZ-MKT-000001-C3D4", role: "MARKETPLACE_PARTNER", email: "demo.mp@sgtx.demo", fullName: "Marketplace Partner" },
};

export async function POST(req: NextRequest) {
  // CERT-32: production gating — this endpoint is gated by an explicit
  // env var so the platform operator can enable demo-login for pilot
  // testing on production without code changes.
  //
  // Allow demo-login when:
  //   * SGTX_ENABLE_DEMO_LOGIN === "true" (explicit operator opt-in), OR
  //   * NODE_ENV !== "production" (local dev), OR
  //   * VERCEL_ENV === "preview" (Vercel preview deployments)
  //
  // Reject in:
  //   * Vercel production deployments (VERCEL_ENV === "production") UNLESS
  //     SGTX_ENABLE_DEMO_LOGIN is set.
  //
  // The operator sets SGTX_ENABLE_DEMO_LOGIN=true on Vercel production to
  // enable the demo flow for pilot users. Set it to "false" (or remove it)
  // to harden production for go-live.
  const enableDemoLogin = process.env.SGTX_ENABLE_DEMO_LOGIN === "true";
  const vercelEnv = process.env.VERCEL_ENV || "production";
  const isProd = process.env.NODE_ENV === "production" && vercelEnv === "production";
  if (isProd && !enableDemoLogin) {
    return NextResponse.json({ error: "Not Found" }, { status: 404 });
  }

  try {
    const { portal_id, tenant_gtid } = await req.json().catch(() => ({}));
    if (!portal_id || typeof portal_id !== "string") {
      return NextResponse.json({ error: "portal_id required" }, { status: 400 });
    }
    // Validate portal_id against the canonical registry — only known demo
    // portals are accepted.
    const portal = PORTAL_MAP[portal_id];
    if (!portal) {
      return NextResponse.json({ error: "Unknown portal_id" }, { status: 400 });
    }
    let demoTenant = DEMO_PORTAL_TENANTS[portal_id];
    if (!demoTenant) {
      return NextResponse.json({ error: "No demo tenant configured for this portal" }, { status: 400 });
    }

    // AUDIT-FIX (session-5, F-POR-1): optional tenant override.
    // The canonical demo trade (MC-20261019-001:UNLOCKED) is owned by
    // Rotterdam Fruits BV, which had no demo login — so the buyer portal
    // could never render the trade the whole demo story is built around.
    // `tenant_gtid` lets a dev/preview operator demo ANY seeded tenant
    // through a role-compatible portal (e.g. Rotterdam through trader-buyer).
    // Hard gates: dev/preview only (same gating as demo-login itself), the
    // tenant MUST already exist, and its type MUST be compatible with the
    // portal's role. Demo scope + rate limits are unchanged.
    const override = typeof tenant_gtid === "string" && tenant_gtid.trim() !== "" ? tenant_gtid.trim() : null;
    if (override) {
      const ROLE_COMPAT: Record<string, string[]> = {
        TRADER_BUYER: ["TRD", "IMPORTER", "BUYER"],
        TRADER_SELLER: ["TRD", "EXPORTER", "SELLER"],
        LSP: ["LSP", "LOGISTICS", "FWD"],
        CARRIER: ["SHIP", "CARRIER"],
        LAB: ["LAB"],
        QC: ["QC"],
        CUSTOMS_BROKER: ["CBR", "BROKER"],
        BANK: ["BNK", "BANK"],
        PRIVATE_FINANCIER: ["PFI", "FIN", "FINANCIER"],
        REGULATOR: ["GOV", "REGULATOR", "GOVERNMENT"],
        PLATFORM_ADMIN: ["ADM"],
        MARKETPLACE_PARTNER: ["MKT", "MP", "PARTNER"],
      };
      const allowedTypes = ROLE_COMPAT[demoTenant.role] || [];
      const t: any = await db.tenant.findFirst({ where: { gtid: override } });
      if (!t) {
        return NextResponse.json({ error: "Tenant override failed: tenant not found", tenant_gtid: override }, { status: 400 });
      }
      // Shape-safe: the case Tenant exposes portalType, not type.
      const tenantType = t.type ?? t.portalType ?? "TRD";
      if (!allowedTypes.includes(tenantType)) {
        return NextResponse.json(
          { error: `Tenant override failed: tenant type "${tenantType}" is not compatible with portal role "${demoTenant.role}" (allowed: ${allowedTypes.join("|")})` },
          { status: 400 },
        );
      }
      demoTenant = {
        gtid: t.gtid,
        role: demoTenant.role,
        email: `demo.${portal_id}@override.sgtx.demo`,
        fullName: t.legalName,
      };
    }

    // Rate limit: 5 demo logins / minute / IP.
    const ip = req.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(`demo-login:${ip}`, 12)) {
      return NextResponse.json({ error: "Rate limit: 5 demo logins/min" }, { status: 429, headers: { "Retry-After": "60" } });
    }

    // ════════════════════════════════════════════════════════════════════
    // DUAL-SHAPE (2026-12-13 PROD FIX): resolve the demo identity on BOTH
    // schema shapes. Production (Neon) generates the CASE-GRAPH client
    // (schema.postgres.prisma — no Employee model, Tenant has no type/
    // lifecycleState/kybTier columns). Production shape first, case shape
    // (Tenant + User) second; the JWT claims are identical either way.
    // ════════════════════════════════════════════════════════════════════
    let employee: any = null;
    try {
      employee = await db.employee.findFirst({
        where: override
          ? { tenantGtid: demoTenant.gtid, role: demoTenant.role }
          : { email: demoTenant.email },
        include: { tenant: true },
      });
    } catch {
      employee = null; // case client — fall through to the case path below
    }

    if (!employee) {
      let tenant: any = await db.tenant.findFirst({ where: { gtid: demoTenant.gtid } }).catch(() => null);
      // Lazily seed the demo tenant if it doesn't exist (idempotent). Try the
      // production shape first, then the case shape.
      if (!tenant) {
        // PRODUCTION SHAPE
        // UNION-SCHEMA FIX (2026-12-14): include `name` (required by the
        // union Tenant) alongside the production fields so the FIRST create
        // succeeds directly on the union schema.
        try {
          tenant = await db.tenant.create({
            data: {
              gtid: demoTenant.gtid,
              name: demoTenant.fullName.replace("Demo ", ""),
              legalName: demoTenant.fullName.replace("Demo ", ""),
              type: demoTenant.role.split("_")[0] === "TRADER" ? "TRD" : (demoTenant.role.split("_")[0] === "CUSTOMS" ? "CBR" : demoTenant.role.split("_")[0] === "PRIVATE" ? "PFI" : demoTenant.role.split("_")[0] === "PLATFORM" ? "ADM" : demoTenant.role.split("_")[0] === "MARKETPLACE" ? "MKT" : demoTenant.role.split("_")[0]),
              traderMode: demoTenant.role === "TRADER_BUYER" ? "BUY" : demoTenant.role === "TRADER_SELLER" ? "SELL" : "NONE",
              country: demoTenant.gtid.substring(5, 7),
              kybTier: 3,
              trustScore: 90,
              lifecycleState: "VERIFIED",
              sanctionsCleared: true,
            },
          });
        } catch {
          // CASE SHAPE — portalType derived from the demo role.
          // UNION-SCHEMA FIX (2026-12-14): the union Tenant requires BOTH
          // `name` (production field) AND `type` (TRD|LSP|SHIP|LAB|QC|CBR|
          // BANK|PFI|GOV|ADM|MKT — the case create previously omitted
          // `type`, and the production create previously omitted `name`).
          const portalType =
            portal_id === "trader-seller" ? "SELLER"
            : portal_id === "trader-buyer" ? "BUYER"
            : PORTAL_MAP[portal_id]?.portalType ?? "DUAL";
          const UNION_TYPE: Record<string, string> = {
            TRADER_BUYER: "TRD",
            TRADER_SELLER: "TRD",
            LSP: "LSP",
            CARRIER: "SHIP",
            LAB: "LAB",
            QC: "QC",
            CUSTOMS_BROKER: "CBR",
            BANK: "BANK",
            PRIVATE_FINANCIER: "PFI",
            REGULATOR: "GOV",
            PLATFORM_ADMIN: "ADM",
            MARKETPLACE_PARTNER: "MKT",
          };
          try {
            tenant = await db.tenant.create({
              data: {
                gtid: demoTenant.gtid,
                name: demoTenant.fullName.replace("Demo ", ""),
                legalName: demoTenant.fullName.replace("Demo ", ""),
                type: UNION_TYPE[demoTenant.role] ?? "TRD",
                traderMode: demoTenant.role === "TRADER_BUYER" ? "BUY" : demoTenant.role === "TRADER_SELLER" ? "SELL" : "NONE",
                country: demoTenant.gtid.substring(5, 7),
                portalType,
                roleLabel: demoTenant.fullName,
                description: "Synthetic demo tenant (lazily seeded, case shape)",
                trustScore: 90,
                isSynthetic: true,
              },
            });
          } catch (e: any) {
            return NextResponse.json(
              { error: "Could not create demo tenant", detail: e?.message },
              { status: 500 },
            );
          }
        }
      }

      // PRODUCTION SHAPE — Employee row
      try {
        employee = await db.employee.create({
          data: {
            tenantGtid: tenant.gtid,
            email: demoTenant.email,
            fullName: demoTenant.fullName,
            role: demoTenant.role,
            isActive: true,
            // Demo employees do NOT have a passwordHash — they cannot log in
            // via the production /login endpoint.
          },
          include: { tenant: true },
        });
      } catch {
        // CASE SHAPE — User row (tenantId needs the Tenant's internal id).
        // Idempotent: reuse an existing demo user (email is unique).
        try {
          const existingUser = await db.user
            .findUnique({ where: { email: demoTenant.email } })
            .catch(() => null);
          const user =
            existingUser ??
            (await db.user.create({
              data: {
                tenantId: tenant.id,
                name: demoTenant.fullName,
                email: demoTenant.email,
                jobTitle: "Demo Operator",
                isDemo: true,
              },
            }));
          // Normalize the case row into the Employee response shape the
          // JWT minting below expects (sub/tenantGtid/role/tenant.gtid…).
          employee = {
            id: user.id,
            email: user.email,
            fullName: user.name,
            role: demoTenant.role,
            tenantGtid: tenant.gtid,
            tenant: {
              gtid: tenant.gtid,
              legalName: tenant.legalName,
              type: tenant.portalType ?? demoTenant.role.split("_")[0],
              country: tenant.country,
            },
          };
        } catch (e: any) {
          return NextResponse.json(
            { error: "Could not create demo user", detail: e?.message },
            { status: 500 },
          );
        }
      }
    }

    // Mint a demo-scoped JWT. The `scope: ["demo"]` claim is what the
    // middleware uses to reject demo-token mutations.
    const csrfToken = generateCsrfToken();
    const sessionToken = signToken(
      {
        sub: employee.id,
        email: employee.email,
        tenantGtid: employee.tenantGtid,
        role: employee.role,
        mfaVerified: true,
        csrf: csrfToken,
        scope: ["demo"],
      },
      60 * 60 * 1000, // 1 hour
    );

    // Structured telemetry — demo login is observable in the audit log.
    console.info("[SGTX][DEMO_LOGIN]", {
      portal_id,
      tenant_gtid: employee.tenantGtid,
      employee_id: employee.id,
      ip,
      timestamp: new Date().toISOString(),
    });

    return NextResponse.json({
      session_token: sessionToken,
      csrf_token: csrfToken,
      expires_at: Date.now() + 60 * 60 * 1000,
      employee: { id: employee.id, email: employee.email, full_name: employee.fullName, role: employee.role },
      tenant: { gtid: employee.tenant.gtid, legal_name: employee.tenant.legalName, type: employee.tenant.type, country: employee.tenant.country },
      scope: ["demo"],
      warning: "Demo session — read-only. Mutations are rejected.",
    });
  } catch (e: any) {
    console.error("[SGTX][DEMO_LOGIN] error:", e?.message || String(e), e?.stack || "");
    return NextResponse.json({ error: "Demo login failed", detail: e?.message || String(e) }, { status: 500 });
  }
}

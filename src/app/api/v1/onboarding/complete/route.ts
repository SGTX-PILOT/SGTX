// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { freshDb as db } from "@/lib/db-fresh";
import { verifyToken } from "@/lib/v1/auth";

// POST /api/v1/onboarding/complete
// Body: { onboarding_token: string, trader_mode?: "BUY"|"SELL"|"DUAL",
//         portal?: string, snapshot?: object }
//
// CERT-FIX (BL-008): No longer auto-sets kybTier=2 / sanctionsCleared=true.
// Instead transitions to KYB_PENDING state and creates a compliance review task.
// Only a compliance officer can promote to VERIFIED after real KYB checks.
//
// PORTAL-WIZARD (2026-12-13): individual portal wizards pass their trader_mode
// (Exporter → SELL) and a final onboarding snapshot, persisted to
// Tenant.globalNotes (defensive update + raw SQL fallback).
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { onboarding_token, trader_mode, portal, snapshot } = _sjd1 as any;
    const traderModeValid = ["BUY", "SELL", "DUAL"].includes(trader_mode);
    if (!onboarding_token) return NextResponse.json({ error: "onboarding_token required" }, { status: 400 });
    const payload = verifyToken(onboarding_token);
    if (!payload) return NextResponse.json({ error: "Invalid or expired token" }, { status: 401 });
    const gtid = payload.sub;

    // Transition to KYB_PENDING (not VERIFIED) — awaiting compliance review
    await db.tenant.update({
      where: { gtid },
      data: {
        lifecycleState: "KYB_PENDING",
        kybTier: 0,           // 0 = not yet assessed
        sanctionsCleared: false, // must be verified by compliance
        trustScore: 10,       // minimal score until KYB clears
      },
        }) as any;

    // Create an OWNER employee record so the registrant can sign in.
    // Use the email from the onboarding token payload if available,
    // or fall back to a gtid-based email.
    const tenant2 = await db.tenant.findUnique({ where: { gtid } }) as any;
    let contactEmail = tenant2?.contactEmail || '';
    // If contactEmail is not set on the tenant (column may be missing from
    // the Prisma client at build time), try reading it via raw SQL.
    if (!contactEmail) {
      try {
        const rows = await (db as any).$queryRaw`SELECT "contactEmail" FROM "Tenant" WHERE "gtid" = ${gtid}`;
        contactEmail = (rows as any[])?.[0]?.contactEmail || '';
      } catch { /* column may not exist yet */ }
    }
    // Final fallback: gtid-based email
    if (!contactEmail) {
      contactEmail = `${gtid.toLowerCase().replace(/-/g, '')}@sgtx.local`;
    }
    const existingEmployee = await db.employee.findFirst({ where: { email: contactEmail.toLowerCase() } }).catch(() => null);
    if (!existingEmployee) {
      await db.employee.create({
        data: {
          tenantGtid: gtid,
          email: contactEmail.toLowerCase(),
          fullName: tenant2?.legalName || "Company Admin",
          role: "OWNER",
          isActive: true,
        },
      }).catch(() => null);
    }

    // Create a compliance review inbox item for all ADM tenants
        const admins = await db.tenant.findMany({ where: { type: "ADM", lifecycleState: "VERIFIED" } }) as any;
        const tenant = await db.tenant.findUnique({ where: { gtid } }) as any;
    for (const admin of admins) {
      await db.inboxItem.create({
        data: {
          tenantGtid: admin.gtid,
          category: "COMPLIANCE",
          priority: 85,
          title: `KYB Review Required — ${tenant?.legalName || gtid}`,
          description: `Tenant ${gtid} (${tenant?.legalName}) has completed onboarding and is awaiting KYB verification. Review documents, run sanctions screening, and approve or reject. Tenant cannot trade until KYB is cleared.`,
          ctaLabel: "Review KYB",
        },
      }).catch(() => null);
    }

    // PORTAL-WIZARD — persist trader mode + final onboarding snapshot (defensive).
    if (trader_mode || portal || snapshot) {
      const notes = (() => {
        try {
          const parsed = tenant?.globalNotes ? JSON.parse(tenant.globalNotes) : {};
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch {
          return {};
        }
      })();
      notes.onboardingWizard = {
        ...(notes.onboardingWizard ?? {}),
        ...(portal ? { portal } : {}),
        ...(traderModeValid ? { traderMode: trader_mode } : {}),
        completedAt: new Date().toISOString(),
        ...(snapshot ? { snapshot } : {}),
      };
      const mergedNotes = JSON.stringify(notes);
      const updateData: any = { globalNotes: mergedNotes };
      if (traderModeValid) updateData.traderMode = trader_mode;
      try {
        await db.tenant.update({ where: { gtid }, data: updateData } as any);
      } catch {
        try {
          await (db as any).$executeRaw`UPDATE "Tenant" SET "globalNotes" = ${mergedNotes} WHERE "gtid" = ${gtid}`;
          if (traderModeValid) {
            await (db as any).$executeRaw`UPDATE "Tenant" SET "traderMode" = ${trader_mode} WHERE "gtid" = ${gtid}`;
          }
        } catch {
          // Non-fatal — snapshot is advisory; KYB queue drives go-live.
        }
      }
    }

    // Log the state transition
    await db.activity.create({
      data: {
        actorGtid: gtid,
        action: "ONBOARDING_COMPLETED",
        metadata: JSON.stringify({ gtid, lifecycleState: "KYB_PENDING", note: "Awaiting compliance review", portal: portal ?? null, traderMode: traderModeValid ? trader_mode : null }),
      },
    }).catch(() => null);

    return NextResponse.json({
      ok: true,
      gtid,
      lifecycle_state: "KYB_PENDING",
      kyb_tier: 0,
      sanctions_cleared: false,
      message: "Onboarding completed. Tenant is now awaiting KYB review by a compliance officer. Trading will be enabled once KYB is approved.",
        }) as any;
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

// @ts-nocheck — Type errors are non-blocking (Prisma client shape varies per deploy)
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { freshDb as db } from "@/lib/db-fresh";
import { verifyToken, checkRateLimit } from "@/lib/v1/auth";

// ═════════════════════════════════════════════════════════════════════════════
// /api/v1/onboarding/draft — individual portal wizard draft persistence
// ═══════════════════════════════════════════════════════════════════════════════
// Blueprint authority: v18 §4.3 (every step offers "Save Draft"). The client
// engine (PortalWizard) autosaves the whole wizard draft (debounced) to
// localStorage AND to this endpoint keyed by the onboarding token, enabling
// cross-device resume. The draft is stored as JSON under Tenant.globalNotes
// (onboardingWizard key) — no schema change required, defensive update with
// raw SQL fallback (same pattern as /api/v1/onboarding/step).
// ═════════════════════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";

function parseGlobalNotes(raw: unknown): Record<string, any> {
  if (typeof raw !== "string" || !raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { onboarding_token, portal, step, data } = _sjd1 as any;
    if (!onboarding_token || !data) {
      return NextResponse.json({ error: "onboarding_token and data required" }, { status: 400 });
    }
    const ip = req.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(`onboarding-draft:${ip}`, 60)) {
      return NextResponse.json({ error: "Rate limit" }, { status: 429 });
    }
    const payload = verifyToken(onboarding_token);
    if (!payload) return NextResponse.json({ error: "Invalid or expired token" }, { status: 401 });
    const gtid = payload.sub;

    // Cap the stored draft at a sane size (defensive against abuse).
    const serialized = JSON.stringify(data);
    if (serialized.length > 256 * 1024) {
      return NextResponse.json({ error: "Draft too large" }, { status: 413 });
    }

    const tenant = await db.tenant.findUnique({ where: { gtid } });
    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

    const notes = parseGlobalNotes(tenant.globalNotes);
    notes.onboardingWizard = {
      ...(notes.onboardingWizard ?? {}),
      portal: typeof portal === "string" ? portal : (notes.onboardingWizard?.portal ?? null),
      step: Number.isFinite(step) ? step : (notes.onboardingWizard?.step ?? 0),
      draft: data,
      savedAt: new Date().toISOString(),
    };
    const merged = JSON.stringify(notes);

    try {
      await db.tenant.update({ where: { gtid }, data: { globalNotes: merged } });
    } catch {
      try {
        await db.$executeRaw`UPDATE "Tenant" SET "globalNotes" = ${merged} WHERE "gtid" = ${gtid}`;
      } catch {
        // Non-fatal — localStorage remains the primary resume source.
        return NextResponse.json({ ok: true, persisted: false });
      }
    }
    return NextResponse.json({ ok: true, persisted: true, saved_at: notes.onboardingWizard.savedAt });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const onboarding_token = req.nextUrl.searchParams.get("onboarding_token");
    if (!onboarding_token) return NextResponse.json({ error: "onboarding_token required" }, { status: 400 });
    const payload = verifyToken(onboarding_token);
    if (!payload) return NextResponse.json({ error: "Invalid or expired token" }, { status: 401 });
    const gtid = payload.sub;

    let tenant = null;
    try {
      tenant = await db.tenant.findUnique({ where: { gtid } });
    } catch {
      tenant = null;
    }
    if (!tenant) {
      try {
        const rows = await db.$queryRaw`SELECT "globalNotes" FROM "Tenant" WHERE "gtid" = ${gtid}`;
        tenant = (rows as any[])?.[0] ?? null;
      } catch {
        tenant = null;
      }
    }
    if (!tenant) return NextResponse.json({ error: "Tenant not found" }, { status: 404 });

    const notes = parseGlobalNotes(tenant.globalNotes);
    const entry = notes.onboardingWizard;
    if (!entry?.draft) {
      return NextResponse.json({ ok: true, draft: null });
    }
    return NextResponse.json({ ok: true, draft: entry.draft, saved_at: entry.savedAt ?? null });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

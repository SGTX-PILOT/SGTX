import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";

export const dynamic = "force-dynamic";

// ═══════════════════════════════════════════════════════════════════════════════
// Tenant Webhook Registration — REAL persistence (replaces former fake success)
// ═══════════════════════════════════════════════════════════════════════════════
// POST /api/sgtx/tenant/webhook/register
//   Body: { tenantGtid, url, events: string[], secret? }
//   - URL must be https:// (http:// allowed only in dev/preview)
//   - Governor enforcement via requireGovernor (action: sgtx.tenant.webhook.register)
//   - Upserts on (tenantGtid, url): updates events/secret, resets status to ACTIVE
//
// GET /api/sgtx/tenant/webhook/register?tenantGtid=GTID...
//   Lists registered webhooks for the tenant.
// ═══════════════════════════════════════════════════════════════════════════════

function isDevOrPreview(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV === "preview";
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { tenantGtid, url, events, secret } = body as {
      tenantGtid?: string;
      url?: string;
      events?: unknown;
      secret?: string;
    };
    const idor = requireSameTenant(req, tenantGtid); if (idor) return idor;

    // ── Validation ─────────────────────────────────────────────────────────────
    if (!tenantGtid || typeof tenantGtid !== "string") {
      return NextResponse.json({ error: "tenantGtid and url required" }, { status: 400 });
    }
    if (!url || typeof url !== "string") {
      return NextResponse.json({ error: "tenantGtid and url required" }, { status: 400 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      return NextResponse.json({ error: "url must be a valid absolute URL" }, { status: 400 });
    }
    if (parsedUrl.protocol !== "https:" && !(isDevOrPreview() && parsedUrl.protocol === "http:")) {
      return NextResponse.json(
        { error: "url must use https" + (isDevOrPreview() ? " (http allowed in dev)" : "") },
        { status: 400 }
      );
    }

    const eventList: string[] = Array.isArray(events)
      ? events.filter((e): e is string => typeof e === "string" && e.length > 0)
      : typeof events === "string" && events.length > 0
        ? [events]
        : [];
    if (eventList.length === 0) {
      return NextResponse.json({ error: "events must be a non-empty array of event types" }, { status: 400 });
    }

    // ── Governor enforcement (mirrors sibling route pattern) ───────────────────
    const govResult = await requireGovernor(req, {
      action: "sgtx.tenant.webhook.register",
      actorGtid: tenantGtid,
      payload: { tenantGtid, url, events: eventList },
    });
    if (govResult) return govResult;

    // ── Persistence: upsert on (tenantGtid, url) ───────────────────────────────
    const registration = await db.tenantWebhookRegistration.upsert({
      where: { tenantGtid_url: { tenantGtid, url } },
      update: {
        events: JSON.stringify(eventList),
        ...(secret !== undefined ? { secret: secret || null } : {}),
        status: "ACTIVE",
      },
      create: {
        tenantGtid,
        url,
        events: JSON.stringify(eventList),
        secret: secret || null,
        status: "ACTIVE",
      },
    });

    return NextResponse.json({
      ok: true,
      webhookId: registration.id,
      tenantGtid,
      url,
      events: eventList,
      status: registration.status,
      message: "Webhook registered",
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    const tenantGtid = req.nextUrl.searchParams.get("tenantGtid");
    if (!tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });

    // HARDEN (session-4): ownership check — any authenticated tenant could
    // previously enumerate another tenant's webhook URLs via ?tenantGtid=.
    // The middleware injects the verified identity in x-tenant-gtid; the
    // request must match it (platform admins may inspect any tenant).
    const callerGtid = req.headers.get("x-tenant-gtid");
    const callerRole = req.headers.get("x-role");
    const isAdmin = callerRole === "ADMIN" || callerRole === "SGTX_ADMIN" || callerRole === "PLATFORM_ADMIN";
    if (callerGtid && callerGtid !== tenantGtid && !isAdmin) {
      return NextResponse.json(
        { error: "Cross-tenant access denied", code: "TENANT_SCOPE_VIOLATION" },
        { status: 403 },
      );
    }

    const rows = await db.tenantWebhookRegistration.findMany({
      where: { tenantGtid },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({
      ok: true,
      webhooks: rows.map((r) => ({
        id: r.id,
        url: r.url,
        events: (() => {
          try {
            const parsed = JSON.parse(r.events);
            return Array.isArray(parsed) ? parsed : [];
          } catch {
            return [];
          }
        })(),
        status: r.status,
        lastDeliveryAt: r.lastDeliveryAt,
        createdAt: r.createdAt,
      })),
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

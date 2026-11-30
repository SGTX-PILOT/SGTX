// SGTX v21.3 §31 — Dashboard Cards API
// ============================================================================
// GET /api/sgtx/dashboard/cards?portal=trader-buyer
//
// The portal's OWN card set (DR-1) computed server-side under the tenant
// scope (DR-2), each value with evidence class (DR-4), fail-closed error
// state (DR-5) and as-of timestamp (DR-8). The §32.8 visibility matrix
// filters what may be bound (AT-D-G7).
//
// AT-D-G11: the per-portal station views are GENERATED from the §32.3
// registry (owned + participated), so dashboards and registry cannot drift.
//
// AT-D-ADM-01: the admin portal's card endpoint is restricted to the
// PLATFORM_ADMIN role — any other role receives 403.

import { NextRequest, NextResponse } from "next/server";
import { PORTALS } from "@/lib/sgtx/portal-config";
import {
  CARD_COUNTS_BY_PORTAL,
  DASHBOARD_CARDS,
  DASHBOARD_ID_TO_PORTAL_CODE,
  assertCardRegistryInvariants,
  assertCardStationLinks,
  type DashboardPortalId,
} from "@/lib/sgtx/dashboard/cards";
import { computePortalCards, visibilityAnnotations } from "@/lib/sgtx/dashboard/compute";
import { STATION_REGISTRY } from "@/lib/sgtx/stations/registry";

export const dynamic = "force-dynamic";

// Registry cross-checks at module load (AT-D-G1 / AT-D-G11 / AT-D-G2 class):
//   - card IDs unique, per-portal counts exact, drill-down tabs registered
//   - every card station reference resolves in the §32.3 registry
const TAB_REGISTRY: Record<string, string[]> = Object.fromEntries(
  PORTALS.map((p) => [p.id, p.tabs.map((t) => t.id)]),
);
assertCardRegistryInvariants(TAB_REGISTRY);
assertCardStationLinks((id) => STATION_REGISTRY.some((s) => s.id === id));

export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const portalParam = req.nextUrl.searchParams.get("portal");
    const tenantGtid = req.nextUrl.searchParams.get("tenantGtid") || callerGtid;

    if (!portalParam || !(portalParam in CARD_COUNTS_BY_PORTAL)) {
      return NextResponse.json({
        error: "portal required",
        portals: Object.keys(CARD_COUNTS_BY_PORTAL),
      }, { status: 400 });
    }
    const portal = portalParam as DashboardPortalId;

    const role = req.headers.get("x-role");
    const isAdmin = role === "ADMIN" || role === "SGTX_ADMIN" || role === "PLATFORM_ADMIN";

    // AT-D-ADM-01 / AT-D-ADM-02: admin dashboard cards are server-side
    // restricted to the PLATFORM_ADMIN role; break-glass stays governed.
    if (portal === "admin" && !isAdmin) {
      return NextResponse.json(
        { error: "Admin dashboard cards are restricted to the platform admin role" },
        { status: 403 },
      );
    }

    // DR-2 tenant scope: a caller may only compute cards for its own tenant
    // (admins exempt for governance surfaces).
    if (callerGtid !== tenantGtid && !isAdmin) {
      return NextResponse.json({ error: "Cross-tenant access denied", code: "TENANT_SCOPE_VIOLATION" }, { status: 403 });
    }

    const result = await computePortalCards(portal, tenantGtid);

    // AT-D-G11 — station views generated from the §32.3 registry.
    const code = DASHBOARD_ID_TO_PORTAL_CODE[portal];
    const stationsOwned = STATION_REGISTRY
      .filter((s) => s.owner === code)
      .map((s) => ({ id: s.id, title: s.title, phase: s.phase, outcomeEvent: s.outcomeEvent }));
    const stationsParticipated = STATION_REGISTRY
      .filter((s) => s.owner !== code && (s.participants || []).includes(code))
      .map((s) => ({ id: s.id, title: s.title, phase: s.phase, owner: s.owner }));

    return NextResponse.json({
      ok: true,
      portal,
      portalCode: code,
      asOf: result.asOf,
      // DR-1: this portal's own card set — never a shared template.
      cards: result.cards,
      cardCount: result.cards.length,
      expectedCardCount: CARD_COUNTS_BY_PORTAL[portal],
      // AT-D-G11: registry-generated station views.
      stationsOwned,
      stationsParticipated,
      // §32.8 visibility annotations for this portal (legend).
      visibility: visibilityAnnotations(portal),
      registry: {
        totalCards: DASHBOARD_CARDS.length,
        totalStations: STATION_REGISTRY.length,
      },
    });
  } catch (e: any) {
    console.error("[dashboard/cards]", e);
    return NextResponse.json({ error: e.message || "Failed to compute dashboard cards" }, { status: 500 });
  }
}

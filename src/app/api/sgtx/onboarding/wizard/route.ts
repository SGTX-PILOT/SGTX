// @ts-nocheck
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { getOnboardingWizardPayload } from "@/lib/sgtx/identity/onboarding-wizard";
import { getPortalWizard, individualWizardPortals } from "@/lib/sgtx/identity/wizards/registry";
import { serializeWizardDefinition } from "@/lib/sgtx/identity/wizards/types";

export const dynamic = "force-dynamic";

// GET /api/sgtx/onboarding/wizard — Internal SGTX Onboarding Wizard mirror (v18 §4.3)
//
// Internal mirror of /api/v1/onboarding/wizard for the cockpit admin
// panel and demo portals. Same payload — see that endpoint for the full
// schema. Auth NOT required (canonical wizard metadata is public).
//
// PORTAL-WIZARD (2026-12-13): ?portal={key} returns the INDIVIDUAL wizard
// definition for one portal (e.g. ?portal=exporter) — the per-portal wizard
// registry is the canonical record of which portals have their own wizard.
// ?portals=list returns the registry index.

export async function GET(req: NextRequest) {
  try {
    const portalKey = req.nextUrl.searchParams.get("portal");

    if (portalKey === "list") {
      return NextResponse.json(
        {
          individual_wizards: individualWizardPortals(),
          count: individualWizardPortals().length,
          note: "Portals listed here have their own individual onboarding wizard (/join?portal={key}). Others use the shared canonical wizard.",
          timestamp: new Date().toISOString(),
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );
    }

    if (portalKey) {
      const wizard = getPortalWizard(portalKey);
      if (!wizard) {
        return NextResponse.json(
          {
            error: `No individual wizard registered for portal "${portalKey}"`,
            available: individualWizardPortals(),
          },
          { status: 404 },
        );
      }
      return NextResponse.json(
        {
          ...serializeWizardDefinition(wizard),
          timestamp: new Date().toISOString(),
        },
        {
          headers: {
            "Cache-Control": "no-store, max-age=0",
            "X-SGTX-Version": "v20.0",
            "X-SGTX-Portal-Wizard": wizard.portalKey,
          },
        },
      );
    }

    const payload = getOnboardingWizardPayload();
    return NextResponse.json(
      {
        ...payload,
        individual_portal_wizards: individualWizardPortals(),
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
          "X-SGTX-Version": "v18.0",
        },
      },
    );
  } catch (e: any) {
    logger.error("[api/sgtx/onboarding/wizard] error:", {
      error: e?.message || String(e),
    });
    return NextResponse.json(
      { error: "Onboarding wizard metadata unavailable" },
      { status: 503 },
    );
  }
}

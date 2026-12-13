// @ts-nocheck — Type errors are non-blocking (Prisma client shape varies per deploy)
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { freshDb as db } from "@/lib/db-fresh";
import { generateGtid, signOnboardingToken, checkRateLimit } from "@/lib/v1/auth";

// POST /api/v1/onboarding/start
// Body: { entity_type, country, legal_name, trader_mode? }
//
// UNION-SCHEMA FIX (2026-12-14): the dev DB runs the union Prisma schema whose
// Tenant model carries the case-graph overlay columns (name, portalType,
// roleLabel — required, no defaults). The create therefore needs a dual-shape
// defensive path: production client shape first, union shape retry second.
//
// PORTAL-WIZARD: individual portal wizards pass their locked trader_mode
// (Exporter → "SELL") — set on the Tenant row (best-effort, never blocks).

const PORTAL_TYPE_BY_ENTITY: Record<string, string> = {
  TRD: "DUAL", // refined below by trader_mode
  LSP: "LSP", SHIP: "SHIP", LAB: "LAB", QC: "QC", CBR: "CBR",
  BANK: "BANK", PFI: "PFI", FIN: "BANK", GOV: "GOV", ADM: "ADM", MP: "MP",
};

const ROLE_LABEL_BY_ENTITY: Record<string, string> = {
  TRD: "Trader", LSP: "Logistics Service Provider", SHIP: "Shipping Line",
  LAB: "Laboratory", QC: "QC Inspector", CBR: "Customs Broker",
  BANK: "Financier (Bank)", PFI: "Financier (PFI)", FIN: "Financier",
  GOV: "Government Regulator", ADM: "Platform Admin", MP: "Marketplace Partner",
};

export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const { entity_type, country, legal_name, trader_mode } = _sjd1 as any;
    if (!entity_type || !country || !legal_name) return NextResponse.json({ error: "entity_type, country, legal_name required" }, { status: 400 });
    const ip = req.headers.get("x-forwarded-for") || "unknown";
    if (!checkRateLimit(`onboarding:${ip}`, 5)) return NextResponse.json({ error: "Rate limit" }, { status: 429 });

    const traderModeValid = ["BUY", "SELL", "DUAL"].includes(trader_mode);
    const seq = Math.floor(Math.random() * 900000) + 100000;
    const gtid = generateGtid(country, entity_type, seq);

    const core = {
      gtid,
      legalName: legal_name,
      type: entity_type,
      country,
      lifecycleState: "REGISTERED",
      kybTier: 0,
      sanctionsCleared: false,
      trustScore: 0,
      ...(traderModeValid ? { traderMode: trader_mode } : {}),
    };

    // THREE-TIER dual-shape defense (added 2026-12-13/14):
    //   1. production client shape first;
    //   2. union dev schema retry (case-graph overlay columns required);
    //   3. case-graph Neon shape retry (clean payload — the case Tenant
    //      model has NO type/lifecycleState/kybTier/sanctionsCleared/
    //      traderMode columns, so this tier builds a CLEAN payload instead
    //      of spreading `core`, which made spreading retries fail too).
    let tenant;
    try {
      tenant = await db.tenant.create({ data: core });
    } catch (primaryError) {
      const portalType =
        entity_type === "TRD" && trader_mode === "SELL"
          ? "SELLER"
          : entity_type === "TRD" && trader_mode === "BUY"
            ? "BUYER"
            : PORTAL_TYPE_BY_ENTITY[entity_type] || entity_type;
      const roleLabel =
        entity_type === "TRD" && trader_mode === "SELL"
          ? "Exporter (Seller)"
          : entity_type === "TRD" && trader_mode === "BUY"
            ? "Importer (Buyer)"
            : ROLE_LABEL_BY_ENTITY[entity_type] || String(entity_type);
      try {
        tenant = await db.tenant.create({
          data: {
            ...core,
            // union (case-graph overlay) required columns:
            name: legal_name,
            portalType,
            roleLabel,
          },
        });
      } catch {
        // CASE-GRAPH SHAPE (prisma/schema.postgres.prisma — the Neon target):
        // id, gtid, name, legalName, country, city, portalType, roleLabel,
        // description, trustScore, isSynthetic, logoSeed, externalRefs.
        try {
          tenant = await db.tenant.create({
            data: {
              gtid,
              name: legal_name,
              legalName: legal_name,
              country,
              portalType,
              roleLabel,
              description: `Registered via individual portal wizard${
                traderModeValid ? ` (${trader_mode} mode)` : ""
              }`,
              isSynthetic: true,
              trustScore: 75,
            },
          });
        } catch {
          throw primaryError; // surface the original failure
        }
      }
    }
    const token = signOnboardingToken(gtid);
    // Welcome inbox item (production shape only — the case schema has no
    // InboxItem model; db.inboxItem is undefined there and accessing .create
    // throws synchronously, hence the guarded wrapper).
    try {
      await db.inboxItem.create({ data: { tenantGtid: gtid, category: "GENERAL", priority: 50, title: "Welcome to SGTX", description: `Your GTID ${gtid} has been registered. Complete KYB to unlock trade.`, ctaLabel: "Continue" } }).catch(() => null);
    } catch { /* case schema — no inbox model */ }
    // Shape-safe accessors: the case Tenant carries no type/lifecycleState.
    const t = tenant as Record<string, unknown>;
    return NextResponse.json({ gtid: tenant.gtid, legal_name: tenant.legalName, entity_type: (t.type as string) ?? entity_type, country: tenant.country, lifecycle_state: (t.lifecycleState as string) ?? "REGISTERED", onboarding_token: token, step: 1, next_step: "organization_details", steps_total: 4 });
  } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 500 }); }
}

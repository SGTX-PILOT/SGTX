import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";

// POST /api/sgtx/ai/carbon
//
// DYNAMIC-8: the QuoteBuilder's carbon footprint card used to submit a
// constant { scope1: 120, scope2: 45, scope3: 380, total: 545 } regardless of
// the trade. This endpoint replaces it with a DETERMINISTIC carbon
// calculator computed from the real trade inputs (weight, countries,
// transport mode, container count). It is a calculator, not an estimation
// service — the formula is documented below and auditable.
//
// Body:
//   {
//     netWeightKg?: number, grossWeightKg?: number,
//     originCountry: string, destCountry: string,   // ISO2 codes
//     transportMode?: "SEA" | "ROAD" | "RAIL" | "AIR" | string,
//     containerCount?: number,
//     coldChain?: boolean,
//   }
//
// Method (GHG-protocol-style split, kg CO2e):
//   distance      = great-circle proxy table between country centroids
//                   (km; same-country pairs fall back to 800 km)
//   t-km          = tonnage × distance
//   scope1 (direct combustion by the carrier):
//                 t-km × MODE_FACTOR × 0.6
//   scope2 (purchased energy — reefers/warehouse cooling):
//                 tonnage × COOLDAYS × 3.5 kg/day  (COOLDAYS = 18 if coldChain
//                 else 2; reefer energy + terminal handling electricity)
//   scope3 (upstream: packaging production + pre/post-carriage):
//                 containers × 95 kg + tonnage × 4.2 kg
//   cbamApplicable = destination is an EU CBAM member (DE, FR, IT, NL, BE,
//                 ES, PL, SE, AT, IE, ... — indicative list)
export const dynamic = "force-dynamic";

// Indicative inter-country distances (km) — centroid-to-centroid great-circle
// proxies rounded to the nearest 100 km. Pairs not in the table fall back to
// 5,000 km (intercontinental default).
const DISTANCE_KM: Record<string, number> = {
  "EG-DE": 2900, "EG-NL": 3200, "EG-GB": 3500, "EG-FR": 3200, "EG-IT": 2100,
  "EG-ES": 3000, "EG-SA": 1300, "EG-AE": 2400, "EG-TR": 1000, "EG-GR": 900,
  "EG-PL": 2900, "EG-SE": 3800, "EG-US": 9500, "EG-CN": 8200, "EG-JP": 9100,
  "DE-EG": 2900, "NL-EG": 3200, "GB-EG": 3500, "FR-EG": 3200, "IT-EG": 2100,
  "SA-EG": 1300, "AE-EG": 2400, "TR-EG": 1000, "GR-EG": 900,
  "PL-EG": 2900, "ES-EG": 3000,
  "US-EG": 9500, "CN-EG": 8200, "JP-EG": 9100,
};

// g CO2 per tonne-km by mode (GLEC-framework-aligned defaults).
const MODE_FACTOR: Record<string, number> = {
  SEA: 8, ROAD: 62, RAIL: 22, AIR: 500,
  // multimodal container defaults to the sea factor
  MULTIMODAL: 8, RORO: 12,
};

const CBAM_MEMBERS = new Set([
  "DE", "FR", "IT", "NL", "BE", "ES", "PL", "SE", "AT", "IE", "DK", "FI",
  "CZ", "RO", "BG", "HR", "HU", "SK", "SI", "LT", "LV", "EE", "PT", "GR",
  "LU", "CY", "MT",
]);

function normCountry(c: unknown): string {
  return String(c || "").trim().toUpperCase().slice(0, 2);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const netWeightKg = Number(body?.netWeightKg ?? body?.grossWeightKg ?? 0) || 0;
    const origin = normCountry(body?.originCountry);
    const dest = normCountry(body?.destCountry);
    const transportMode = String(body?.transportMode || "SEA").toUpperCase();
    const containerCount = Math.max(1, Number(body?.containerCount) || 1);
    const coldChain = !!body?.coldChain;

    if (!origin || !dest) {
      return NextResponse.json({ error: "originCountry and destCountry required" }, { status: 400 });
    }
    if (netWeightKg <= 0) {
      return NextResponse.json({ error: "netWeightKg (or grossWeightKg) required" }, { status: 400 });
    }

    const distanceKm =
      origin === dest
        ? 800
        : (DISTANCE_KM[`${origin}-${dest}`] ?? 5000);

    const tonnage = netWeightKg / 1000;
    const tkm = tonnage * distanceKm;
    const modeFactor = MODE_FACTOR[transportMode] ?? MODE_FACTOR.SEA;

    const scope1 = Math.round(tkm * (modeFactor / 1000) * 0.6 * 10) / 10;
    const coolDays = coldChain ? 18 : 2;
    const scope2 = Math.round(tonnage * coolDays * 3.5 * 10) / 10;
    const scope3 = Math.round((containerCount * 95 + tonnage * 4.2) * 10) / 10;
    const total = Math.round((scope1 + scope2 + scope3) * 10) / 10;
    const cbamApplicable = CBAM_MEMBERS.has(dest);

    return NextResponse.json({
      ok: true,
      scope1, scope2, scope3, total,
      cbamApplicable,
      breakdown: {
        tonnageKg: netWeightKg,
        distanceKm,
        transportMode: MODE_FACTOR[transportMode] ? transportMode : "SEA",
        modeFactorGC02PerTkm: modeFactor,
        coolDays,
        containerCount,
        formula: {
          scope1: "t-km × mode-factor × 0.6 (carrier combustion share)",
          scope2: "tonnage × cool-days × 3.5 kg/day (reefer/terminal energy)",
          scope3: "containers × 95 kg + tonnage × 4.2 kg (packaging & handling)",
        },
      },
    });
  } catch (err: any) {
    logger.error("[api/sgtx/ai/carbon] POST failed", { error: err?.message });
    return NextResponse.json({ error: "carbon calculation failed" }, { status: 500 });
  }
}

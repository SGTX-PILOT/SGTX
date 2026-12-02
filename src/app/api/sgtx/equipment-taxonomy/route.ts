// SGTX — §13 EQUIPMENT_TAXONOMY API.
// GET  /api/sgtx/equipment-taxonomy                     → full canonical catalogue
// GET  /api/sgtx/equipment-taxonomy?type=CONTAINER      → category-filtered list
// GET  /api/sgtx/equipment-taxonomy?normalize=40ft hc   → normalized canonical code
// GET  /api/sgtx/equipment-taxonomy?validate=DRY_20&mode=OCEAN → equipment × mode validation
// POST /api/sgtx/equipment-taxonomy  body { weightKg, volumeM3?, temperatureControlled?,
//        isDangerousGoods?, isLiquid? } → deterministic matchEquipmentForCargo
//        (the legacy `liquid` body spelling is tolerated as an alias).
//
// Auth: `x-tenant-gtid` header, injected by the middleware after JWT
// verification (mirrors /api/sgtx/logistics-intelligence). 401 without a
// token is the expected behaviour.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  EQUIPMENT_TAXONOMY_VERSION,
  EQUIPMENT_TYPES,
  EQUIPMENT_CATEGORIES,
  normalizeEquipmentCode,
  matchEquipmentForCargo,
  validateEquipmentForMode,
  type EquipmentCategory,
} from "@/lib/sgtx/equipment-taxonomy";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    // ?normalize=40ft hc → normalized code + entry.
    const normalizeRaw = req.nextUrl.searchParams.get("normalize");
    if (normalizeRaw) {
      const code = normalizeEquipmentCode(normalizeRaw);
      if (!code) {
        return NextResponse.json(
          { ok: false, input: normalizeRaw, normalized: null, reason: "no canonical equipment code matches this spelling" },
          { status: 404 },
        );
      }
      const entry = EQUIPMENT_TYPES.find((t) => t.code === code) ?? null;
      return NextResponse.json({ ok: true, input: normalizeRaw, normalized: code, entry });
    }

    // ?validate=CODE&mode=RAIL → equipment × mode validation.
    const validateRaw = req.nextUrl.searchParams.get("validate");
    if (validateRaw) {
      const mode = req.nextUrl.searchParams.get("mode") || "";
      const validation = validateEquipmentForMode(validateRaw, mode);
      return NextResponse.json({
        ok: true,
        equipment: validateRaw,
        normalized: normalizeEquipmentCode(validateRaw),
        mode,
        validation,
      });
    }

    // ?type= filter over the canonical categories.
    const typeFilter = req.nextUrl.searchParams.get("type");
    if (typeFilter && !(EQUIPMENT_CATEGORIES as string[]).includes(typeFilter.toUpperCase())) {
      return NextResponse.json(
        { ok: false, error: "INVALID_CATEGORY", categories: EQUIPMENT_CATEGORIES },
        { status: 400 },
      );
    }
    const types = typeFilter
      ? EQUIPMENT_TYPES.filter((t) => t.category === (typeFilter.toUpperCase() as EquipmentCategory))
      : EQUIPMENT_TYPES;

    return NextResponse.json({
      ok: true,
      version: EQUIPMENT_TAXONOMY_VERSION,
      categories: EQUIPMENT_CATEGORIES,
      count: types.length,
      types,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[api/equipment-taxonomy] GET failed", { error: msg });
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });

    const weightKg = Number(body?.weightKg);
    if (!Number.isFinite(weightKg) || weightKg <= 0) {
      return NextResponse.json(
        { ok: false, error: "VALIDATION_ERROR", code: "VALIDATION_ERROR", missing: ["weightKg"], reason: "weightKg must be a positive number" },
        { status: 422 },
      );
    }

    const boolOrUndef = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : undefined);
    const numOrUndef = (v: unknown): number | undefined => {
      const n = Number(v);
      return v != null && Number.isFinite(n) ? n : undefined;
    };

    // §13 deterministic cargo → equipment match (no persistence).
    const match = matchEquipmentForCargo({
      weightKg,
      volumeM3: numOrUndef(body?.volumeM3),
      temperatureControlled: boolOrUndef(body?.temperatureControlled),
      isDangerousGoods: boolOrUndef(body?.isDangerousGoods),
      // §13 canonical field is isLiquid; legacy `liquid` body spelling kept.
      isLiquid: boolOrUndef(body?.isLiquid) ?? boolOrUndef(body?.liquid),
    });

    logger.info("[api/equipment-taxonomy] cargo matched", {
      callerGtid,
      weightKg,
      recommendations: match.recommendations,
    });
    return NextResponse.json({ ok: true, ...match });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[api/equipment-taxonomy] POST failed", { error: msg });
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

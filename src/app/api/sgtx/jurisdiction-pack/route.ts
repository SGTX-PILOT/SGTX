import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  createPack,
  listPacks,
  getPack,
  PACK_STATES,
  PACK_LIFECYCLE_TRANSITIONS,
  PACK_MODULE_KEYS,
  PACK_MODULE_DESCRIPTIONS,
  CORRIDOR_READINESS_ITEMS,
  CLASS_A_QUORUM,
} from "@/lib/sgtx/jurisdiction-pack";

export const dynamic = "force-dynamic";

// GET /api/sgtx/jurisdiction-pack — list packs (+ blueprint constants for the UI)
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const packs = await listPacks({
      country: sp.get("country") ?? undefined,
      state: (sp.get("state") as any) ?? undefined,
    });
    const pack = sp.get("packId") ? await getPack(sp.get("packId")!) : null;
    return NextResponse.json({
      ok: true,
      count: packs.length,
      packs: pack ? [pack] : packs,
      blueprint: {
        lifecycle: PACK_LIFECYCLE_TRANSITIONS,
        moduleKeys: PACK_MODULE_KEYS,
        moduleDescriptions: PACK_MODULE_DESCRIPTIONS,
        corridorReadinessItems: CORRIDOR_READINESS_ITEMS,
        classAQuorum: CLASS_A_QUORUM,
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

// POST /api/sgtx/jurisdiction-pack — create a pack (JP-0 Draft)
// Body: { country, version?, modules? }
export async function POST(req: NextRequest) {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const result = await createPack({
      country: body.country,
      version: body.version != null ? Number(body.version) : undefined,
      modules: body.modules,
      note: body.note,
    });
    if (result && result.ok === false) return NextResponse.json(result, { status: 422 });
    return NextResponse.json(result, { status: 201 });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}

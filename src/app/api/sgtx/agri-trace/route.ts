// ═══════════════════════════════════════════════════════════════════════════
// SGTX — First-Mile Agri Traceability API (Innovation Cycle 2, backlog N8)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/agri-trace
//   → agri network stats (agri trade count, chain coverage per stage,
//     MENA→EU corridor breakdown) + recent chains
//
// GET  /api/sgtx/agri-trace?ustn=SGTX-… | MC-…
//   → full corridor chain detail for one trade: the 8-stage view
//     (events, evidence summaries, covered/missing stages, first-mile gap)
//
// POST /api/sgtx/agri-trace  body: { action: "record", ustn, stage,
//        actorGtid?, location?, evidenceRef?, payload? }
//   → append one stage event (FARM_PLOT | HARVEST | COOLING | PACKING |
//     TRANSPORT | PORT | EBL | CUSTOMS). A caller evidenceRef is kept
//     verbatim (tagged CALLER); otherwise the engine auto-links the stage to
//     a REAL platform artifact row when one exists (SHIP/CERT/DOC-BL/DECL);
//     when none exists the event records honestly with evidenceRef = null.
//
// POST /api/sgtx/agri-trace  body: { action: "seed", ustn }
//   → deterministic DEMO_SEED back-fill of the four first-mile stages
//     (FARM_PLOT → HARVEST → COOLING → PACKING) for an agri trade that lacks
//     them. Dates derive from the trade's own timestamps; lot/plot ids from
//     the USTN hash; real evidence refs only. Idempotent per stage.
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import {
  AGRI_STAGES,
  isAgriTrade,
  agriStats,
  chainForTrade,
  listChains,
  recordEvent,
  seedDemoChain,
} from "@/lib/sgtx/agri-trace";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const chain = await chainForTrade(ustn.trim());
      return NextResponse.json({
        ok: true,
        stageOrder: AGRI_STAGES,
        ...chain,
      });
    }

    const stats = await agriStats();
    const chains = await listChains(8);
    return NextResponse.json({
      ok: true,
      stageOrder: AGRI_STAGES,
      stats,
      chains,
    });
  } catch (e: unknown) {
    logger.error("[api/agri-trace] GET failed", {
      error: (e as Error)?.message,
    });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) {
      return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });
    }

    const action = String(body?.action ?? "");
    if (action !== "record" && action !== "seed") {
      return NextResponse.json(
        { error: 'action must be "record" or "seed"' },
        { status: 400 },
      );
    }

    const ustn = typeof body?.ustn === "string" ? body.ustn.trim() : "";
    if (!ustn) {
      return NextResponse.json({ error: "ustn required" }, { status: 400 });
    }

    if (action === "record") {
      const stage = typeof body?.stage === "string" ? body.stage.trim() : "";
      if (!stage) {
        return NextResponse.json({ error: "stage required" }, { status: 400 });
      }
      if (!(AGRI_STAGES as readonly string[]).includes(stage)) {
        return NextResponse.json(
          {
            error: `invalid stage "${stage}" — must be one of: ${AGRI_STAGES.join(" | ")}`,
          },
          { status: 400 },
        );
      }

      const locationInput = body?.location;
      if (
        locationInput !== undefined &&
        locationInput !== null &&
        (typeof locationInput !== "object" || Array.isArray(locationInput))
      ) {
        return NextResponse.json(
          { error: "location must be a JSON object {name?, country?, lat?, lng?}" },
          { status: 400 },
        );
      }
      if (locationInput && typeof locationInput === "object") {
        const loc = locationInput as Record<string, unknown>;
        if (loc.name !== undefined && typeof loc.name !== "string") {
          return NextResponse.json({ error: "location.name must be a string" }, { status: 400 });
        }
        if (loc.country !== undefined && typeof loc.country !== "string") {
          return NextResponse.json({ error: "location.country must be a string" }, { status: 400 });
        }
        for (const coord of ["lat", "lng"] as const) {
          const v = loc[coord];
          if (v === undefined) continue;
          if (typeof v !== "number" || !Number.isFinite(v)) {
            return NextResponse.json(
              { error: `location.${coord} must be a finite number` },
              { status: 400 },
            );
          }
        }
      }

      const evidenceRef =
        typeof body?.evidenceRef === "string" ? body.evidenceRef.trim() : undefined;
      if (evidenceRef !== undefined && evidenceRef.length > 500) {
        return NextResponse.json(
          { error: "evidenceRef too long (max 500 chars)" },
          { status: 400 },
        );
      }

      const payloadInput = body?.payload;
      if (
        payloadInput !== undefined &&
        payloadInput !== null &&
        (typeof payloadInput !== "object" || Array.isArray(payloadInput))
      ) {
        return NextResponse.json(
          { error: "payload must be a JSON object" },
          { status: 400 },
        );
      }

      const result = await recordEvent({
        ustn,
        stage: stage as (typeof AGRI_STAGES)[number],
        actorGtid:
          typeof body?.actorGtid === "string" && body.actorGtid.trim()
            ? body.actorGtid.trim()
            : undefined,
        location: locationInput as Record<string, unknown> | undefined,
        evidenceRef: evidenceRef || undefined,
        payload: payloadInput as Record<string, unknown> | undefined,
      });

      return NextResponse.json({
        ok: true,
        ...result,
      });
    }

    if (action === "seed") {
      // Route-level pre-checks so policy violations return 400/404 cleanly
      // (the lib re-validates as a backstop).
      const { db } = await import("@/lib/db");
      const trade = await db.trade.findUnique({
        where: { ustn },
        select: { commodityHs: true },
      });
      if (!trade) {
        return NextResponse.json({ error: `Trade ${ustn} not found` }, { status: 404 });
      }
      if (!isAgriTrade(trade)) {
        return NextResponse.json(
          {
            error: `trade ${ustn} is not agri (commodityHs="${trade.commodityHs ?? "null"}") — demo seed only covers HS chapters 01-24`,
          },
          { status: 400 },
        );
      }

      const result = await seedDemoChain(ustn);
      return NextResponse.json({ ok: true, ...result });
    }

    // Unreachable (action pre-validated above) — kept as a defensive backstop.
    return NextResponse.json(
      { error: 'action must be "record" or "seed"' },
      { status: 400 },
    );
  } catch (e: unknown) {
    logger.error("[api/agri-trace] POST failed", {
      error: (e as Error)?.message,
    });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

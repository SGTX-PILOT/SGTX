// SGTX — §9 MODE_FEASIBILITY_ENGINE API.
// POST /api/sgtx/mode-feasibility  body = ModeFeasibilityInput (+ optional
//   ustn / tradeRequestKey persistence context) → deterministic per-mode
//   feasibility assessment, assessed AND persisted to
//   ModeFeasibilityAssessment via runModeFeasibility.
//   422 VALIDATION_ERROR when any of origin / destination / weightKg /
//   readyDate / latestDeliveryDate is missing or invalid.
// GET  /api/sgtx/mode-feasibility?ustn=… | ?key=… | ?ref=MFA-… → latest
//   persisted assessment for that reference.
//
// Auth: `x-tenant-gtid` header, injected by the middleware after JWT
// verification (mirrors /api/sgtx/logistics-intelligence). POST mutations
// additionally pass the middleware CSRF gate (X-CSRF-Token echoes the JWT
// csrf claim). 401 without a token is the expected behaviour.
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import {
  runModeFeasibility,
  getLatestAssessment,
  type ModeFeasibilityInput,
} from "@/lib/sgtx/mode-feasibility";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ ok: false, error: `invalid body: ${error}` }, { status: 400 });

    // Required-field validation → 422 with a machine-readable code.
    // §9 mission contract: origin, destination, weightKg, readyDate and
    // latestDeliveryDate are all mandatory (the time window drives R5).
    const missing: string[] = [];
    const origin = body?.origin ? String(body.origin).trim() : "";
    const destination = body?.destination ? String(body.destination).trim() : "";
    if (!origin) missing.push("origin");
    if (!destination) missing.push("destination");
    const weightKg = Number(body?.weightKg);
    if (!Number.isFinite(weightKg) || weightKg <= 0) missing.push("weightKg");
    const readyDateStr = body?.readyDate != null ? String(body.readyDate) : "";
    const readyDate = readyDateStr ? new Date(readyDateStr) : null;
    if (!readyDate || Number.isNaN(readyDate.getTime())) missing.push("readyDate");
    const latestStr = body?.latestDeliveryDate != null ? String(body.latestDeliveryDate) : "";
    const latestDate = latestStr ? new Date(latestStr) : null;
    if (!latestDate || Number.isNaN(latestDate.getTime())) missing.push("latestDeliveryDate");
    if (missing.length > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: "VALIDATION_ERROR",
          code: "VALIDATION_ERROR",
          missing,
          reason: "required fields: origin, destination, weightKg, readyDate, latestDeliveryDate (ISO)",
        },
        { status: 422 },
      );
    }

    const strOrUndef = (v: unknown): string | undefined => (v == null ? undefined : String(v));
    const numOrUndef = (v: unknown): number | undefined => {
      const n = Number(v);
      return v != null && Number.isFinite(n) ? n : undefined;
    };
    const boolOrUndef = (v: unknown): boolean | undefined => (typeof v === "boolean" ? v : v === "true" ? true : v === "false" ? false : undefined);
    const arrOrUndef = (v: unknown): string[] | undefined =>
      Array.isArray(v) ? v.map((x) => String(x)) : undefined;

    const input: ModeFeasibilityInput = {
      origin,
      destination,
      cargoDescription: strOrUndef(body?.cargoDescription),
      hsCode: strOrUndef(body?.hsCode),
      weightKg,
      volumeM3: numOrUndef(body?.volumeM3),
      pieceMaxKg: numOrUndef(body?.pieceMaxKg),
      dimensions: strOrUndef(body?.dimensions),
      isDangerousGoods: boolOrUndef(body?.isDangerousGoods),
      // §9 R3 — DG UN number accepts both spellings; explicit class override.
      unNumber: strOrUndef(body?.unNumber),
      dgUnNumber: strOrUndef(body?.dgUnNumber) ?? strOrUndef(body?.unNumber),
      dgClass: strOrUndef(body?.dgClass),
      temperatureControlled: boolOrUndef(body?.temperatureControlled),
      setPointC: numOrUndef(body?.setPointC),
      readyDate: readyDateStr,
      latestDeliveryDate: latestStr,
      declaredValueUsd: numOrUndef(body?.declaredValueUsd),
      incoterm: strOrUndef(body?.incoterm),
      requiredCapabilities: arrOrUndef(body?.requiredCapabilities),
      permits: arrOrUndef(body?.permits),
      budgetUsd: numOrUndef(body?.budgetUsd),
    };

    // §9 assess + persist in one call (runModeFeasibility).
    const run = await runModeFeasibility(input, {
      ustn: strOrUndef(body?.ustn),
      tradeRequestKey: strOrUndef(body?.tradeRequestKey),
    });
    if (!run.ok || !run.result) {
      return NextResponse.json({ ok: false, error: run.reason ?? "assessment failed" }, { status: 500 });
    }
    const result = run.result;

    logger.info("[api/mode-feasibility] assessed", {
      callerGtid,
      overallVerdict: result.overallVerdict,
      recommended: result.recommendedModes[0]?.mode ?? null,
      assessmentRef: run.assessmentRef ?? null,
      persisted: run.persisted ?? false,
    });

    return NextResponse.json({
      ok: true,
      assessmentRef: run.assessmentRef ?? null,
      persisted: run.persisted ?? false,
      persistenceError: run.persistenceError,
      origin: result.origin,
      destination: result.destination,
      geo: result.geo,
      overallVerdict: result.overallVerdict,
      recommendedModes: result.recommendedModes,
      modeVerdicts: result.modeVerdicts,
      rationale: result.rationale,
      engineVersion: result.engineVersion,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[api/mode-feasibility] POST failed", { error: msg });
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

// GET /api/sgtx/mode-feasibility?ustn=USTN | ?key=TRADE_REQUEST_KEY | ?ref=MFA-YYYYMMDD-NNNNN
// → latest persisted assessment for that reference.
export async function GET(req: NextRequest) {
  try {
    const callerGtid = req.headers.get("x-tenant-gtid");
    if (!callerGtid) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const ustn = req.nextUrl.searchParams.get("ustn");
    const key = req.nextUrl.searchParams.get("key");
    const ref = req.nextUrl.searchParams.get("ref");
    const lookup = ustn || key || ref;
    if (!lookup) {
      return NextResponse.json(
        { ok: false, error: "MISSING_QUERY", reason: "provide ?ustn= or ?key= (tradeRequestKey) or ?ref= (assessmentRef)" },
        { status: 400 },
      );
    }
    const result = await getLatestAssessment(lookup);
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: "NOT_FOUND", reason: result.reason }, { status: 404 });
    }
    return NextResponse.json({ ok: true, assessment: result.assessment });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    logger.error("[api/mode-feasibility] GET failed", { error: msg });
    return NextResponse.json({ ok: false, error: msg }, { status: 500 });
  }
}

// SGTX — §11 Shipment Change Control API.
// (task 3-c: content-touch to force route recompile + db.ts HMR staleness guard re-evaluation)
// POST  /api/sgtx/shipment-change-control        — open a change control record
//   body: { ustn, shipmentId?, triggerType, triggerDetail, deltaPct?, deltaFields? }
//   422 UNKNOWN_TRIGGER on a triggerType outside the §11 trigger set.
// GET   /api/sgtx/shipment-change-control?ustn=  — list change controls for a USTN
//   (optional &changeRef= filters to a single record)
// PATCH /api/sgtx/shipment-change-control        — action on an open change control
//   body: { changeRef, action: "update-step"|"approve"|"withdraw", payload }
//     update-step → payload { domain, findings: string[], status? }
//     approve     → payload { approverGtid }   (422 CHAIN_INCOMPLETE before COMPLETE)
//     withdraw    → payload { reason }         (422 REASON_TOO_SHORT under 20 chars)
import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { getCaller } from "@/lib/sgtx/auth/caller";
import { logger } from "@/lib/sgtx/logger";
import {
  openShipmentChangeControl,
  updateChainStep,
  approveChange,
  withdrawChange,
  listChanges,
} from "@/lib/sgtx/shipment-change-control";

export const dynamic = "force-dynamic";

// POST — open a change control (§11).
export async function POST(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) {
      return NextResponse.json({ ok: false, error: `malformed JSON body: ${error}` }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    if (!input?.ustn || typeof input.ustn !== "string") {
      return NextResponse.json({ ok: false, error: "ustn required" }, { status: 400 });
    }
    if (!input?.triggerType || typeof input.triggerType !== "string") {
      return NextResponse.json({ ok: false, error: "triggerType required" }, { status: 400 });
    }
    if (
      !input?.triggerDetail ||
      typeof input.triggerDetail !== "object" ||
      Array.isArray(input.triggerDetail)
    ) {
      return NextResponse.json(
        { ok: false, error: "triggerDetail (object) required" },
        { status: 400 },
      );
    }
    const result = await openShipmentChangeControl({
      ustn: input.ustn,
      shipmentId: typeof input.shipmentId === "string" ? input.shipmentId : undefined,
      triggerType: input.triggerType,
      triggerDetail: input.triggerDetail as Record<string, unknown>,
      deltaPct: typeof input.deltaPct === "number" ? input.deltaPct : undefined,
      deltaFields: Array.isArray(input.deltaFields)
        ? (input.deltaFields as unknown[]).filter((f): f is string => typeof f === "string")
        : undefined,
    });
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: result.status });
    }
    return NextResponse.json({ ok: true, change: result.change }, { status: 201 });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[api/shipment-change-control] POST failed", { error: message });
    return NextResponse.json({ ok: false, error: message || "internal error" }, { status: 500 });
  }
}

// GET — list change controls for a USTN (?changeRef= optional single filter).
export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const ustn = sp.get("ustn");
    if (!ustn) {
      return NextResponse.json({ ok: false, error: "ustn required" }, { status: 400 });
    }
    const changeRef = sp.get("changeRef") || undefined;
    const result = await listChanges(ustn, { changeRef });
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: result.status });
    }
    return NextResponse.json({ ok: true, count: result.changes.length, changes: result.changes });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[api/shipment-change-control] GET failed", { error: message });
    return NextResponse.json({ ok: false, error: message || "internal error" }, { status: 500 });
  }
}

// PATCH — update-step | approve | withdraw on an open change control.
export async function PATCH(req: NextRequest) {
  try {
    const { data: body, error } = await safeJsonBody(req);
    if (error) {
      return NextResponse.json({ ok: false, error: `malformed JSON body: ${error}` }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const changeRef = typeof input?.changeRef === "string" ? input.changeRef : "";
    const action = typeof input?.action === "string" ? input.action : "";
    const payload = (input?.payload && typeof input.payload === "object"
      ? input.payload
      : {}) as Record<string, unknown>;
    if (!changeRef) {
      return NextResponse.json({ ok: false, error: "changeRef required" }, { status: 400 });
    }

    if (action === "update-step") {
      if (typeof payload.domain !== "string" || !payload.domain) {
        return NextResponse.json({ ok: false, error: "payload.domain required" }, { status: 400 });
      }
      if (!Array.isArray(payload.findings)) {
        return NextResponse.json(
          { ok: false, error: "payload.findings (string[]) required" },
          { status: 400 },
        );
      }
      const status =
        payload.status === "PENDING" || payload.status === "IN_PROGRESS" || payload.status === "DONE"
          ? payload.status
          : undefined;
      const result = await updateChainStep(changeRef, payload.domain, {
        findings: payload.findings.filter((f): f is string => typeof f === "string"),
        status,
      });
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: result.status });
      }
      return NextResponse.json({ ok: true, change: result.change });
    }

    if (action === "approve") {
      const caller = getCaller(req);
      const approverGtid =
        typeof payload.approverGtid === "string" && payload.approverGtid
          ? payload.approverGtid
          : caller.tenantGtid || "";
      const result = await approveChange(changeRef, approverGtid);
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: result.status });
      }
      return NextResponse.json({ ok: true, change: result.change });
    }

    if (action === "withdraw") {
      if (typeof payload.reason !== "string") {
        return NextResponse.json({ ok: false, error: "payload.reason required" }, { status: 400 });
      }
      const result = await withdrawChange(changeRef, payload.reason);
      if (!result.ok) {
        return NextResponse.json({ ok: false, error: result.reason, code: result.code }, { status: result.status });
      }
      return NextResponse.json({ ok: true, change: result.change });
    }

    return NextResponse.json(
      { ok: false, error: `unknown action: ${action || "(none)"} (expected update-step|approve|withdraw)` },
      { status: 400 },
    );
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    logger.error("[api/shipment-change-control] PATCH failed", { error: message });
    return NextResponse.json({ ok: false, error: message || "internal error" }, { status: 500 });
  }
}

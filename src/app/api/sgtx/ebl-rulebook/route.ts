// ═══════════════════════════════════════════════════════════════════════════
// SGTX — eBL Rulebook Mapping + Custody Simulation API (Innovation Cycle 2, N9)
// ═══════════════════════════════════════════════════════════════════════════
//
// GET  /api/sgtx/ebl-rulebook
//   → rulebook mapping table + MLETR jurisdiction snapshot + stats + records
//
// GET  /api/sgtx/ebl-rulebook?ustn=SGTX-…
//   → full custody chain (eventsJson parsed, per-event rulebook provision)
//     for one trade
//
// POST /api/sgtx/ebl-rulebook  body: { action: "open", ustn, rulebook?,
//      initialHolderGtid?, initialHolderRole? }        → SIMULATION ledger open
//      { action: "transfer", custodyId, toGtid, toRole? } → SIMULATION transfer
//      { action: "surrender", custodyId }                → SIMULATION surrender
//      { action: "possession-assert", custodyId }       → SIMULATION evidence
//        (extra action exercising the fourth RULEBOOK_MAP row live)
//
// HONESTY CONTRACT: the authorized eBL issuance gate is BLOCKED — no signed
// test eBL fixture ships with the TrustVC SDK, so NOTHING here issues,
// transfers, surrenders, or verifies a real electronic bill of lading.
// Every response carries { simulation: true, eblGate: "BLOCKED", note } and
// rulebook citations are research-snapshot artifacts (see
// src/lib/sgtx/ebl-rulebook/index.ts). This route follows the consensus
// route pattern: JWT/session auth + CSRF are enforced by the platform
// middleware (src/proxy.ts) for /api/sgtx/*; the actor identity is read
// from the middleware-injected headers via getCaller().
// ═══════════════════════════════════════════════════════════════════════════
import { NextRequest, NextResponse } from "next/server";
import { logger } from "@/lib/sgtx/logger";
import { mapDomainError } from "@/lib/sgtx/http-error-map";
import { getCaller } from "@/lib/sgtx/auth/caller";
import {
  custodyForTrade,
  listCustodies,
  openCustody,
  possessionAssert,
  rulebookSummary,
  surrender,
  transfer,
} from "@/lib/sgtx/ebl-rulebook";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const ustn = req.nextUrl.searchParams.get("ustn");

    if (ustn) {
      const trimmed = ustn.trim();
      if (!trimmed) {
        return NextResponse.json(
          { error: "ustn query parameter must be non-empty" },
          { status: 400 },
        );
      }
      const result = await custodyForTrade(trimmed);
      return NextResponse.json(result);
    }

    const limitParam = req.nextUrl.searchParams.get("limit");
    if (limitParam !== null) {
      const limit = Number(limitParam);
      if (!Number.isFinite(limit) || limit < 1) {
        return NextResponse.json(
          { error: "limit query parameter must be a positive number" },
          { status: 400 },
        );
      }
      const result = await listCustodies(limit);
      return NextResponse.json(result);
    }

    const summary = await rulebookSummary();
    return NextResponse.json(summary);
  } catch (e: any) {
    logger.error("[api/ebl-rulebook] GET failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

export async function POST(req: NextRequest) {
  try {
    const { safeJsonBody } = await import("@/lib/sgtx/safe-json");
    const { data: body, error } = await safeJsonBody(req);
    if (error) return NextResponse.json({ error: `invalid body: ${error}` }, { status: 400 });

    const action = String(body?.action || "");
    // Actor provenance from the middleware-injected identity headers.
    const caller = getCaller(req);
    const actorGtid = caller.tenantGtid ?? null;

    switch (action) {
      case "open": {
        const ustn = String(body?.ustn || "").trim();
        if (!ustn) {
          return NextResponse.json(
            { error: "ustn is required for action \"open\"" },
            { status: 400 },
          );
        }
        const result = await openCustody({
          ustn,
          rulebook: body?.rulebook,
          initialHolderGtid:
            typeof body?.initialHolderGtid === "string" && body.initialHolderGtid.trim() !== ""
              ? body.initialHolderGtid.trim()
              : null,
          initialHolderRole: body?.initialHolderRole,
          actorGtid,
        });
        return NextResponse.json(result);
      }

      case "transfer": {
        const custodyId = String(body?.custodyId || "").trim();
        const toGtid = String(body?.toGtid || "").trim();
        if (!custodyId || !toGtid) {
          return NextResponse.json(
            { error: "custodyId and toGtid are required for action \"transfer\"" },
            { status: 400 },
          );
        }
        const result = await transfer({
          custodyId,
          toGtid,
          toRole: body?.toRole,
          actorGtid,
        });
        return NextResponse.json(result);
      }

      case "surrender": {
        const custodyId = String(body?.custodyId || "").trim();
        if (!custodyId) {
          return NextResponse.json(
            { error: "custodyId is required for action \"surrender\"" },
            { status: 400 },
          );
        }
        const result = await surrender({ custodyId, actorGtid });
        return NextResponse.json(result);
      }

      case "possession-assert": {
        // Extra action (beyond the three backlog-specified ones) that
        // exercises the POSSESSION-ASSERT RULEBOOK_MAP row live. Evidentiary
        // event only — no holder state change.
        const custodyId = String(body?.custodyId || "").trim();
        if (!custodyId) {
          return NextResponse.json(
            { error: "custodyId is required for action \"possession-assert\"" },
            { status: 400 },
          );
        }
        const result = await possessionAssert({ custodyId, actorGtid });
        return NextResponse.json(result);
      }

      default:
        return NextResponse.json(
          {
            error:
              'action must be "open" | "transfer" | "surrender" | "possession-assert"',
          },
          { status: 400 },
        );
    }
  } catch (e: any) {
    logger.error("[api/ebl-rulebook] POST failed", { error: e?.message });
    const __mapped = mapDomainError(e);
    return NextResponse.json({ error: __mapped.message }, { status: __mapped.status });
  }
}

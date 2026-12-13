// @ts-nocheck
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
/**
 * SGTX Customs Gateway — Submit declaration API
 * ===========================================================================
 * POST /api/sgtx/customs-gateway/declaration/[id]/submit
 *   Body: {} (optional: { idempotencyKey })
 *   Returns: { ok, result }
 *
 * L0: This route is the G1-gated, broker-authorized, idempotent submission
 * endpoint. The submitDeclaration() lib function:
 *   1. Checks Governor G1 ALLOW verdict (mandatory before submission).
 *   2. Verifies broker authorization (GTID + relationship + credential).
 *   3. Looks up the country adapter via the Adapter Registry.
 *   4. NEVER submits before broker certification (canSubmit gate).
 *   5. Persists an idempotency_key in IntegrationConnectorLog so retries
 *      replay the same result.
 */

import { NextRequest, NextResponse } from "next/server";
import { submitDeclaration, getDeclaration } from "@/lib/sgtx/customs-gateway";
import { canSubmit, preconditionsForSubmit } from "@/lib/sgtx/customs-gateway/declaration-lifecycle";
import { logger } from "@/lib/sgtx/logger";
// DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) — a successfully submitted customs
// declaration must also write the canonical CUSTOMS_FILED (G4 customs) TradeEvent
// so the 11-step workflow (computed from TradeEvent rows) reflects real domain
// state instead of a manual workflow button.
import { bridgeDomainEvent } from "@/lib/sgtx/workflow/domain-event-bridge";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ ok: false, error: "id is required" }, { status: 400 });
    }

    // Pre-flight: show the broker why submission would be blocked (if it is).
    const declaration = await getDeclaration(id);
    if (!declaration) {
      return NextResponse.json({ ok: false, error: "Declaration not found" }, { status: 404 });
    }
    if (!canSubmit(declaration.state)) {
      return NextResponse.json({
        ok: false,
        error: `Cannot submit from state ${declaration.state}`,
        preconditions: preconditionsForSubmit(declaration.state),
      }, { status: 409 });
    }

    const result = await submitDeclaration(id);

    // ── DOMAIN→WORKFLOW EVENT BRIDGE (task 4-b) ─────────────────────────
    // submitDeclaration persisted the submission (declaration ACKNOWLEDGED +
    // idempotency record). On success, ALSO write the canonical G4-customs
    // CUSTOMS_FILED event. Idempotent + never throws — a bridge failure NEVER
    // fails the submission the adapter already accepted.
    if (result?.ok) {
      const bridgeUstn = result.ustn || declaration?.ustn || "";
      if (bridgeUstn) {
        try {
          await bridgeDomainEvent({
            ustn: bridgeUstn,
            eventType: "CUSTOMS_FILED",
            description: "Customs declaration submitted through gateway",
            actorGtid: declaration?.brokerGtid || null,
            source: "CBR_GATEWAY",
            metadata: {
              declarationId: id,
              declarationNo: result.externalReference || result.governmentReference || null,
              adapterId: result.adapterId,
              submissionStatus: result.status,
              jurisdiction: declaration?.jurisdiction || null,
              idempotencyKey: result.idempotencyKey || null,
            },
          });
        } catch (bridgeErr: any) {
          logger.warn("[api/customs-gateway/declaration/[id]/submit] domain-event bridge failed (non-blocking)", {
            declarationId: id,
            error: bridgeErr?.message || String(bridgeErr),
          });
        }
      } else {
        logger.warn("[api/customs-gateway/declaration/[id]/submit] no USTN on declaration — workflow bridge skipped", {
          declarationId: id,
        });
      }
    }

    const status = result.ok ? 200 : (result.status === "MANUAL_FALLBACK" ? 502 : 409);
    return NextResponse.json({ ok: result.ok, result }, { status });
  } catch (err: any) {
    logger.error("[api/customs-gateway/declaration/[id]/submit] POST failed", { error: err?.message });
    return NextResponse.json(
      { ok: false, error: err?.message || "internal error" },
      { status: 500 },
    );
  }
}

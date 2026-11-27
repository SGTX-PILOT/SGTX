// SGTX v18 §G-06 — Reverse-Trade Financial Adjustment API
import { requireGovernor } from "@/lib/sgtx/governor/require-governor";
// POST /api/sgtx/reverse-trade/adjustment
//
// Records a financial adjustment linked to a lineage node. Per §G-06 a
// refund does NOT erase the original payment — it creates a separate
// adjustment with its own mandate reference.
//
// Body:
//   {
//     ustn: string,                                  // lineage node USTN
//     adjustment: {
//       type: "REFUND" | "CREDIT" | "REPLACEMENT" | "PENALTY",
//       amount: number,                              // positive, in major units
//       currency: string,                            // ISO 4217 (e.g. "USD")
//       settled: boolean,
//       mandateRef?: string,                          // ISO 20022 mandate reference
//     }
//   }
//
// Response:
//   200 — { ok: true }
//   400 — { ok: false, reason: "..." }
//   500 — { error: "internal error" }

import { NextRequest, NextResponse } from "next/server";
import { recordFinancialAdjustment } from "@/lib/sgtx/reverse-trade";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

const USTN_REGEX = /^USTN-\d{4}-[A-Z][A-Z0-9]{2,}-\d{5}$/;
const VALID_TYPES = ["REFUND", "CREDIT", "REPLACEMENT", "PENALTY"];

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { ok: false, reason: "JSON body required." },
        { status: 400 },
      );
    }

    const ustn = body.ustn;
    if (!ustn || typeof ustn !== "string" || !USTN_REGEX.test(ustn)) {
      return NextResponse.json(
        {
          ok: false,
          reason:
            "ustn must match format USTN-YYYY-LOCATION-NNNNN (e.g. USTN-2026-CAIRO-00891).",
        },
        { status: 400 },
      );
    }

    const adj = body.adjustment || body.financialAdjustment;
    if (!adj || typeof adj !== "object") {
      return NextResponse.json(
        { ok: false, reason: "adjustment object required." },
        { status: 400 },
      );
    }

    if (!VALID_TYPES.includes(adj.type)) {
      return NextResponse.json(
        {
          ok: false,
          reason: `type must be one of: ${VALID_TYPES.join(", ")}`,
        },
        { status: 400 },
      );
    }

    if (!Number.isFinite(Number(adj.amount)) || Number(adj.amount) <= 0) {
      return NextResponse.json(
        { ok: false, reason: "amount must be a positive number." },
        { status: 400 },
      );
    }

    if (!adj.currency || typeof adj.currency !== "string") {
      return NextResponse.json(
        { ok: false, reason: "currency is required (ISO 4217)." },
        { status: 400 },
      );
    }

    if (typeof adj.settled !== "boolean") {
      return NextResponse.json(
        { ok: false, reason: "settled must be a boolean." },
        { status: 400 },
      );
    }

    const result = await recordFinancialAdjustment(ustn, {
      type: adj.type,
      amount: Number(adj.amount),
      currency: adj.currency,
      settled: adj.settled,
      mandateRef: adj.mandateRef || adj.mandate_ref || undefined,
    });

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, reason: result.reason },
        { status: 400 },
      );
    }

    return NextResponse.json({
      ok: true,
      ustn,
      adjustment: {
        type: adj.type,
        amount: Number(adj.amount),
        currency: adj.currency,
        settled: adj.settled,
        mandateRef: adj.mandateRef || adj.mandate_ref || null,
      },
      recorded_at: new Date().toISOString(),
    });
  } catch (e: any) {
    logger.error("[api/sgtx/reverse-trade/adjustment] POST failed", {
      error: e?.message,
    });
    return NextResponse.json(
      { error: "internal error", reason: e?.message || "unknown" },
      { status: 500 },
    );
  }
}

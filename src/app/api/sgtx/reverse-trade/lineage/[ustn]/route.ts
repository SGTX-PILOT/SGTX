// SGTX v18 §G-06 — Reverse-Trade Lineage Tree API
// GET /api/sgtx/reverse-trade/lineage/[ustn]
//
// Returns the full parent/child lineage tree for a given USTN. Per §G-06
// the parent USTN is preserved immutably and child shipments (return,
// recovery, distressed, replacement) carry their own independent lifecycle
// histories traceably linked to the parent.
//
// Response codes:
//   200 — { ustn, tree: LineageTree, retrieved_at }
//   400 — { error: "INVALID_FORMAT" | "MISSING_USTN", reason }
//   404 — { error: "NOT_FOUND" }
//   500 — { error: "internal error" }

import { NextRequest, NextResponse } from "next/server";
import { buildLineageTree } from "@/lib/sgtx/reverse-trade";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

// USTN format for reverse-trade lineages: USTN-YYYY-LOCATION-NNNNN
// (e.g. USTN-2026-CAIRO-00891). Location is an uppercase alphabetic token
// of 3+ chars; the numeric suffix is exactly 5 digits.
const USTN_REGEX = /^USTN-\d{4}-[A-Z][A-Z0-9]{2,}-\d{5}$/;

export async function GET(
  _req: NextRequest,
  { params }: { params: { ustn: string } },
) {
  try {
    const ustn = params?.ustn;

    // Step 1: missing USTN.
    if (!ustn) {
      return NextResponse.json(
        { error: "MISSING_USTN", reason: "ustn path parameter is required." },
        { status: 400 },
      );
    }

    // Step 2: validate USTN format.
    if (!USTN_REGEX.test(ustn)) {
      return NextResponse.json(
        {
          error: "INVALID_FORMAT",
          reason:
            "ustn must match format USTN-YYYY-LOCATION-NNNNN (e.g. USTN-2026-CAIRO-00891).",
          pattern: "USTN-\\d{4}-[A-Z][A-Z0-9]{2,}-\\d{5}",
        },
        { status: 400 },
      );
    }

    // Step 3: build the lineage tree (DB lookup + mock fallback).
    const tree = await buildLineageTree(ustn);

    // Step 4: null = no data (shouldn't happen because of mock fallback
    // but we handle it for safety).
    if (!tree) {
      return NextResponse.json(
        { error: "NOT_FOUND", reason: `no lineage tree for ${ustn}.` },
        { status: 404 },
      );
    }

    // Step 5: success.
    return NextResponse.json({
      ustn,
      tree,
      retrieved_at: new Date().toISOString(),
    });
  } catch (e: any) {
    logger.error("[api/sgtx/reverse-trade/lineage/[ustn]] GET failed", {
      error: e?.message,
    });
    return NextResponse.json(
      { error: "internal error", reason: e?.message || "unknown" },
      { status: 500 },
    );
  }
}

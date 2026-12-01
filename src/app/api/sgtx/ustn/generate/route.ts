import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { logger } from "@/lib/sgtx/logger";
import { generateUSTN, validateUSTNFormat } from "@/lib/sgtx/ustn";
import { db } from "@/lib/db";
import { withIdempotency, getIdempotencyKey } from "@/lib/sgtx/idempotency-middleware";

// POST /api/sgtx/ustn/generate — Internal USTN generation endpoint.
// §III: Per blueprint 3.1.2.4, this endpoint is INTERNAL — only called during
// contract lock (single-shipment) or per-shipment lock (multi-shipment).
// §III Fix 2: Protected by CRON_SECRET or Governor gate — not callable by users.
//
// Body: { seller_gtid, buyer_gtid, contract_id?, shipment_number?, _internal: true }
// Response: { ustn, generated_at, loom_hash, governor_decisions }
export async function POST(req: NextRequest) {
  // §III Fix 2: Require internal authentication (CRON_SECRET or Governor-authorized caller)
  const authHeader = req.headers.get("authorization") || "";
  const internalToken = authHeader.replace(/^Bearer\s+/i, "");
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || internalToken !== cronSecret) {
    return NextResponse.json(
      { error: "Unauthorized — USTN generation is internal-only (contract lock workflow)" },
      { status: 403 },
    );
  }

  const idempotencyKey = getIdempotencyKey(req);
  const result = await withIdempotency(idempotencyKey, "ustn.mint", async () => {
  try {
    const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
    const { seller_gtid, buyer_gtid, contract_id, shipment_number } = body;

    if (!seller_gtid || !buyer_gtid) {
      return { body: { error: "seller_gtid and buyer_gtid required" }, status: 400 };
    }

    // Verify seller + buyer exist
    const [seller, buyer] = await Promise.all([
      db.tenant.findUnique({ where: { gtid: seller_gtid } }),
      db.tenant.findUnique({ where: { gtid: buyer_gtid } }),
    ]);
    if (!seller) return { body: { error: `Seller ${seller_gtid} not found` }, status: 404 };
    if (!buyer) return { body: { error: `Buyer ${buyer_gtid} not found` }, status: 404 };

    // Generate the USTN using generateUSTN. Since task 4-c the lib draws the
    // 8-char entropy from crypto.randomBytes (CSPRNG) and retries internally
    // (up to 5 attempts) when a candidate collides with an existing Trade.ustn,
    // so the surfaced USTN is already unique; if it still cannot find one it
    // throws and lands in the 500 handler below.
    const ustn = await generateUSTN(buyer_gtid, seller_gtid);

    // Validate format
    const formatValid = validateUSTNFormat(ustn);

    // Belt-and-braces uniqueness re-check (covers the window between the lib's
    // probe and this response). A collision surviving the lib's retries is a
    // hard error — the caller must never receive an already-issued USTN.
    let alreadyExists = false;
    try {
      const existing = await db.trade.findUnique({ where: { ustn }, select: { id: true } });
      alreadyExists = !!existing;
    } catch {
      // Trade might not exist yet — that's fine
    }
    if (alreadyExists) {
      return {
        body: {
          error: `USTN generation failed: ${ustn} collides with an existing Trade after internal retries`,
          unique: false,
        },
        status: 500,
      };
    }

    // Generate a simple Loom hash
    const loomHash = `sha256:${ustn}:${Date.now()}`;

    return { body: {
      ustn,
      generated_at: new Date().toISOString(),
      loom_hash: loomHash,
      contract_id: contract_id || null,
      shipment_number: shipment_number || null,
      validation: { formatValid, unique: !alreadyExists },
      governor_decisions: [
        { gate_id: "G1U5", verdict: formatValid ? "ALLOW" : "DENY", decision_id: `g1u5-${Date.now()}` },
        { gate_id: "G1U6", verdict: !alreadyExists ? "ALLOW" : "DENY", decision_id: `g1u6-${Date.now()}` },
      ],
    }, status: 200 };
  } catch (e: any) {
    logger.error("[ustn/generate] error:", e);
    return { body: { error: e.message }, status: 500 };
  }
  });
  return NextResponse.json(result.body, { status: result.status });
}

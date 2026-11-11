// SGTX — Phase 9 Post-closure observation status endpoint (blueprint gap R2)
// Returns the observation-period status for a USTN: closed, in-observation,
// days remaining, mutation policy (APPEND_ONLY / IMMUTABLE), blocker code.
import { NextResponse } from "next/server";
import { getPostClosureStatus } from "@/lib/sgtx/closure-policy/post-closure";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const ustn = url.searchParams.get("ustn");
  const days = Number(url.searchParams.get("days")) || 90;

  if (!ustn) {
    return NextResponse.json(
      { ok: false, error: "ustn query param required" },
      { status: 400 },
    );
  }

  try {
    const status = await getPostClosureStatus(ustn, days);
    return NextResponse.json(status, { status: 200 });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: (e as Error).message, ustn },
      { status: 500 },
    );
  }
}

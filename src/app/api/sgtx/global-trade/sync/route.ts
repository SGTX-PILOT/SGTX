// POST /api/sgtx/global-trade/sync — refresh the Global Trade Registry from
// its free open sources. Admin-guarded (OWNER/ADMIN role via JWT) — fail-closed.
//   body: { source: "all" | "countries" | "macro" | "taxes" | "treaties" | "fx"
//           | "tariffs" | "needs" | "sources", reporters?: string[] }
import { NextRequest, NextResponse } from "next/server";
import { getCaller } from "@/lib/sgtx/auth/caller";
import { runSourceSync, type SourceKey } from "@/lib/sgtx/global-trade-registry";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const SOURCE_ALIASES: Record<string, SourceKey> = {
  all: "all",
  sources: "sources",
  countries: "world-countries",
  macro: "worldbank-indicators",
  taxes: "vat-rates",
  treaties: "desta-treaties",
  fx: "frankfurter-fx",
  tariffs: "wits-tariffs",
  needs: "wits-trade",
};

export async function GET(req: NextRequest) {
  // Discovery: which sources can be synced + their aliases
  const caller = getCaller(req as any);
  if (!caller.isAuthenticated || (caller.role !== "OWNER" && caller.role !== "ADMIN")) {
    return NextResponse.json({ ok: false, error: "Admin access required (OWNER/ADMIN)" }, { status: 403 });
  }
  return NextResponse.json({ ok: true, aliases: Object.keys(SOURCE_ALIASES) });
}

export async function POST(req: NextRequest) {
  try {
    const caller = getCaller(req as any);
    if (!caller.isAuthenticated || (caller.role !== "OWNER" && caller.role !== "ADMIN")) {
      return NextResponse.json({ ok: false, error: "Admin access required (OWNER/ADMIN)" }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const raw = String(body.source ?? "all").toLowerCase();
    const source = SOURCE_ALIASES[raw];
    if (!source) {
      return NextResponse.json({ ok: false, error: `unknown source '${raw}' — valid: ${Object.keys(SOURCE_ALIASES).join(", ")}` }, { status: 400 });
    }
    const reporters: string[] | undefined =
      Array.isArray(body.reporters) && body.reporters.length
        ? body.reporters.map((r: any) => String(r).trim().toUpperCase()).filter(Boolean)
        : undefined;

    const results = await runSourceSync(source, { reporters, mode: "manual" });
    const overall = Object.values(results).every((s) => s.status === "OK")
      ? "OK"
      : Object.values(results).some((s) => s.status === "FAILED") ? "FAILED" : "PARTIAL";
    return NextResponse.json({ ok: overall !== "FAILED", overall, results });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}

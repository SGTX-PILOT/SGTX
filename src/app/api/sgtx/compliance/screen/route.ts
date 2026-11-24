import { NextRequest, NextResponse } from "next/server";
import { safeJsonBody } from "@/lib/sgtx/safe-json";
import { requireSameTenant } from "@/lib/sgtx/governor/assert-tenant-access";
import { runComplianceScreening } from "@/lib/sgtx/governor/constitutional-addons";
// REC-2 (audit 2026-11-17) — compliance domain of the 12-domain state
// vector now auto-advances to COMPLETED/FAILED when a screening runs
// against a USTN.
import { onComplianceScreened } from "@/lib/sgtx/state-vector/event-spine";

// POST /api/sgtx/compliance/screen  { tenantGtid, ustn?, counterpartyGtid? }
export async function POST(req: NextRequest) {
  const { data: _sjd1, error: _sje1 } = await safeJsonBody(req);
    if (_sje1) return NextResponse.json({ ok: false, error: "malformed JSON body" }, { status: 400 });
    const body = _sjd1 as any;
  const idor = requireSameTenant(req, body?.tenantGtid); if (idor) return idor;
  if (!body.tenantGtid) return NextResponse.json({ error: "tenantGtid required" }, { status: 400 });
  const result = await runComplianceScreening(body);
  // ── REC-2 — state-vector compliance domain (auto-advance). Only fires
  // when the screen is tied to a USTN; the overall verdict drives COMPLETED
  // vs FAILED. Non-fatal by contract.
  if (body.ustn) {
    const passed = result.overall === "CLEAR" || result.overall === "ENHANCED_DUE_DILIGENCE";
    await onComplianceScreened(body.ustn, passed, `Compliance screening overall=${result.overall} (${result.results.length} dimensions)`);
  }
  return NextResponse.json(result);
}

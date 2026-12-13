// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — Admin Integration Status (truthful, fail-closed) — v1.1.1 §6.10 / §11
// ═══════════════════════════════════════════════════════════════════════════════
// GET /api/sgtx/admin/integration-status
//
// Surfaces the REAL containment state of every external integration surface
// (CargoX ACI / CargoX eBL / NAFEZA) plus the runtime statuses (OPA /
// WasmEdge / NATS) for the admin UI. This is the single source of truth that
// the "Integration Status" admin panel consumes so that the UI never implies
// operational integrations when the platform is fail-closed.
//
// READ-ONLY. No provider calls. No state mutations. Safe to call any time.
//
// Authorization context: PREPARATION AND CONTROLLED PROOF OF CONCEPT —
// NOT PRODUCTION-AUTHORIZED (v1.1.1 §15).
// ═══════════════════════════════════════════════════════════════════════════════
import { NextResponse } from "next/server";
import {
  getIntegrationStatusReport,
  PRODUCTION_AUTHORIZED,
} from "@/lib/sgtx/gov/integration-mode";
import { getCargoxIntegrationStatus } from "@/lib/sgtx/gov/cargox";
import { getNafezaBoundaryStatus } from "@/lib/sgtx/gov/nafeza";
import { getCargoxAciClientStatus } from "@/lib/sgtx/gov/cargox-client";

export const dynamic = "force-dynamic";

// GET /api/sgtx/admin/integration-status — truthful fail-closed status.
export async function GET() {
  return NextResponse.json({
    ok: true,
    platformStatus:
      "PREPARATION AND CONTROLLED PROOF OF CONCEPT — NOT PRODUCTION-AUTHORIZED",
    productionAuthorized: PRODUCTION_AUTHORIZED,
    generatedAt: new Date().toISOString(),
    // §6.10 — per-surface mode + note (DISABLED by default; fail-closed)
    surfaces: getIntegrationStatusReport(),
    // CargoX — signing/send BLOCKED, eBL DISABLED, no private key custody
    cargox: getCargoxIntegrationStatus(),
    // NAFEZA — no direct API, time-based clearance REMOVED, fabricated endpoints REMOVED
    nafeza: getNafezaBoundaryStatus(),
    // CargoX ACI client — endpoint + credential presence (never the creds themselves)
    cargoxAciClient: getCargoxAciClientStatus(),
    // §7 — runtimes must NOT be reported operational unless actually invoked.
    // OPA / WasmEdge are TS simulations; NATS is not deployed. Surfaced as
    // TS_SIMULATION / NOT_CONFIGURED — never "operational".
    runtimes: {
      opa: {
        status: "TS_SIMULATION",
        note:
          "Rego policies exist as TS files (src/lib/sgtx/governor/policies/*.rego.ts); the OPA runtime is NOT_CONFIGURED — policies are not loaded by a running OPA engine.",
      },
      wasmedge: {
        status: "TS_SIMULATION",
        note:
          "WasmEdge is a TypeScript simulation (src/lib/sgtx/governor/wasm-modules.ts) — no .wasm bytecode, no WasmEdge runtime, no Ed25519 verification.",
      },
      nats: {
        status: "NOT_CONFIGURED",
        note:
          "NATS is not deployed — the event spine uses an in-process event bus only.",
      },
    },
  });
}

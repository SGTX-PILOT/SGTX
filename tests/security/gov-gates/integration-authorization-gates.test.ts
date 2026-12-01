// ═══════════════════════════════════════════════════════════════════════════════
// Acceptance addendum §2 — Integration authorization-gate regression tests
// ═══════════════════════════════════════════════════════════════════════════════
// Prevents any regression to fabricated integration/agreement/authorization
// records (INT-1/INT-2/INT-3 remediations). Two layers:
//
//   1. GATE LOGIC — the integration-mode gate fails closed: PRODUCTION is
//      structurally unavailable, DISABLED is the default, invalid env values
//      fail closed, sandbox authorization requires explicit operator action.
//   2. DATA STATE — no record anywhere may present an executed agreement, a
//      granted certification, an authorized sandbox/production connection, a
//      configured credential, live external telemetry, or an institutional
//      approval. The platform is PREPARATION AND CONTROLLED PROOF OF CONCEPT;
//      DOCUMENTED means "public provider documentation catalogued" and NEVER
//      implies a contract, technical approval or connection.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect, afterEach } from "vitest";
import { createClient } from "@libsql/client";
import {
  assertIntegrationAllowed,
  getIntegrationMode,
  PRODUCTION_AUTHORIZED,
} from "@/lib/sgtx/gov/integration-mode";

const db = createClient({ url: "file:db/custom.db" });

// ── Layer 1: gate logic ───────────────────────────────────────────────────────
describe("integration-mode gate (fail-closed authorization)", () => {
  const ENV_VARS = ["SGTX_CARGOX_ACI_MODE", "SGTX_CARGOX_EBL_MODE", "SGTX_NAFEZA_MODE"] as const;

  afterEach(() => {
    for (const v of ENV_VARS) delete process.env[v];
  });

  it("PRODUCTION_AUTHORIZED is structurally false (platform not production-authorized)", () => {
    expect(PRODUCTION_AUTHORIZED).toBe(false);
  });

  it("missing env → DISABLED (fail-closed default)", () => {
    for (const v of ENV_VARS) delete process.env[v];
    expect(getIntegrationMode("CARGOX_ACI")).toBe("DISABLED");
    expect(getIntegrationMode("CARGOX_EBL")).toBe("DISABLED");
    expect(getIntegrationMode("NAFEZA")).toBe("DISABLED");
  });

  it("invalid env value → DISABLED with fail-closed", () => {
    process.env.SGTX_CARGOX_ACI_MODE = "PRODUCTION_CONNECTED_YES_PLEASE";
    expect(getIntegrationMode("CARGOX_ACI")).toBe("DISABLED");
    process.env.SGTX_NAFEZA_MODE = "yes";
    expect(getIntegrationMode("NAFEZA")).toBe("DISABLED");
  });

  it("PRODUCTION mode is set → every operation still DENIED (fail closed)", () => {
    process.env.SGTX_CARGOX_ACI_MODE = "PRODUCTION";
    const read = assertIntegrationAllowed("CARGOX_ACI", "READ");
    const write = assertIntegrationAllowed("CARGOX_ACI", "WRITE");
    expect(read.allowed).toBe(false);
    expect(write.allowed).toBe(false);
    expect(write.reason).toMatch(/NOT been granted|Failing closed|NOT PRODUCTION-AUTHORIZED/i);
  });

  it("DISABLED denies READ and WRITE", () => {
    delete process.env.SGTX_CARGOX_ACI_MODE;
    expect(assertIntegrationAllowed("CARGOX_ACI", "READ").allowed).toBe(false);
    expect(assertIntegrationAllowed("CARGOX_ACI", "WRITE").allowed).toBe(false);
  });

  it("READ_ONLY_POC permits READ but denies WRITE", () => {
    process.env.SGTX_NAFEZA_MODE = "READ_ONLY_POC";
    expect(assertIntegrationAllowed("NAFEZA", "READ").allowed).toBe(true);
    expect(assertIntegrationAllowed("NAFEZA", "WRITE").allowed).toBe(false);
  });

  it("AUTHORIZED_SANDBOX requires an explicit operator-set env value (never implicit)", () => {
    delete process.env.SGTX_CARGOX_EBL_MODE;
    expect(getIntegrationMode("CARGOX_EBL")).not.toBe("AUTHORIZED_SANDBOX");
    process.env.SGTX_CARGOX_EBL_MODE = "AUTHORIZED_SANDBOX";
    expect(getIntegrationMode("CARGOX_EBL")).toBe("AUTHORIZED_SANDBOX");
    expect(assertIntegrationAllowed("CARGOX_EBL", "WRITE").allowed).toBe(true);
  });
});

// ── Layer 2: data state (no fabricated authorization records) ─────────────────
describe("integration registry data (INT-1/INT-2/INT-3 invariants)", () => {
  it("no IntegrationCatalog row claims SANDBOX_CONNECTED or PRODUCTION_CONNECTED", async () => {
    const r = await db.execute(
      "SELECT id FROM IntegrationCatalog WHERE status IN ('SANDBOX_CONNECTED','PRODUCTION_CONNECTED')"
    );
    expect(
      r.rows.map((x) => x.id),
      `unauthorized connection claims: ${JSON.stringify(r.rows)}`
    ).toEqual([]);
  });

  it("no IntegrationCatalog row presents an executed agreement (legalAgreement)", async () => {
    const r = await db.execute("SELECT id, legalAgreement FROM IntegrationCatalog WHERE legalAgreement IS NOT NULL");
    expect(
      r.rows.map((x) => x.id),
      `agreement claims (no executed contract exists on this platform): ${JSON.stringify(r.rows)}`
    ).toEqual([]);
  });

  it("no IntegrationCatalog row claims a GRANTED certification", async () => {
    const r = await db.execute("SELECT id FROM IntegrationCatalog WHERE certification = 'GRANTED'");
    expect(r.rows.map((x) => x.id)).toEqual([]);
  });

  it("no GovConnector row enables sandbox/production flags or configured credentials", async () => {
    const r = await db.execute(
      "SELECT id, systemName, sandboxEnabled, productionEnabled, credentialsConfigured FROM GovConnector WHERE sandboxEnabled = 1 OR productionEnabled = 1 OR credentialsConfigured = 1"
    );
    expect(
      r.rows.map((x) => x.id),
      `GovConnector rows with enabled flags: ${JSON.stringify(r.rows)}`
    ).toEqual([]);
  });

  it("no GovConnector row claims SANDBOX/PRODUCTION connection modes", async () => {
    const r = await db.execute(
      "SELECT id FROM GovConnector WHERE status IN ('SANDBOX_CONNECTED','PRODUCTION_CONNECTED') OR mode IN ('SANDBOX','CONNECTED','PRODUCTION')"
    );
    expect(r.rows.map((x) => x.id)).toEqual([]);
  });

  it("no GovConnector row presents an executed legal agreement", async () => {
    const r = await db.execute("SELECT id FROM GovConnector WHERE legalAgreement IS NOT NULL");
    expect(r.rows.map((x) => x.id)).toEqual([]);
  });

  it("IntegrationHealth telemetry is SIMULATED only — no live external connection claims", async () => {
    const r = await db.execute(
      "SELECT id, name, status FROM IntegrationHealth WHERE status != 'SIMULATED' OR name NOT LIKE 'Simulated — %'"
    );
    expect(
      r.rows.map((x) => x.id),
      `IntegrationHealth rows claiming live telemetry: ${JSON.stringify(r.rows)}`
    ).toEqual([]);
  });

  it("ProviderValidation issuers are labelled SYNTHETIC — no institutional issuance claims", async () => {
    const r = await db.execute(
      "SELECT id, issuedBy FROM ProviderValidation WHERE issuedBy IS NOT NULL AND issuedBy NOT LIKE 'SYNTHETIC (no institutional issuance) — %'"
    );
    expect(
      r.rows.map((x) => x.id),
      `unlabelled institutional issuers: ${JSON.stringify(r.rows)}`
    ).toEqual([]);
  });

  it("every external-provider catalog row is DOCUMENTED at most (metadata; never a contract/approval/connection)", async () => {
    // Statuses must be DOCUMENTED (optionally with an explicit remediation
    // annotation), PORTAL_ONLY / MANUAL_ONLY (publicly documented access
    // method — no API connection implied) or NOT_DISCOVERED (honest absence).
    // Annotated variants like "DOCUMENTED (INT-2 remediation: ...)" are the
    // honest relabelling and are accepted.
    const r = await db.execute(
      "SELECT id, status FROM IntegrationCatalog WHERE status NOT LIKE 'DOCUMENTED%' AND status NOT IN ('PORTAL_ONLY','MANUAL_ONLY','NOT_DISCOVERED')"
    );
    expect(
      r.rows.map((x) => `${x.id}:${x.status}`),
      `statuses beyond the honest set: ${JSON.stringify(r.rows)}`
    ).toEqual([]);
  });
});

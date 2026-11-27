// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — §6 Feature-gating / kill-switch tests
// (Prompt v1.1.1 §10.1.B "integration blocked in DISABLED mode" + §10.1.G
// "kill switch blocks new operations immediately").
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect, afterEach } from "vitest";
import {
  getIntegrationMode,
  assertIntegrationAllowed,
  getIntegrationStatusReport,
  isKillSwitchEngaged,
} from "@/lib/sgtx/gov/integration-mode";

const ENV_VARS = {
  CARGOX_ACI: "SGTX_CARGOX_ACI_MODE",
  CARGOX_EBL: "SGTX_CARGOX_EBL_MODE",
  NAFEZA: "SGTX_NAFEZA_MODE",
} as const;

function clearModes() {
  for (const v of Object.values(ENV_VARS)) delete process.env[v];
}

describe("§6: Integration mode gate (fail-closed)", () => {
  afterEach(clearModes);

  it("defaults to DISABLED when the env var is missing (fail closed)", () => {
    clearModes();
    expect(getIntegrationMode("CARGOX_ACI")).toBe("DISABLED");
    expect(getIntegrationMode("CARGOX_EBL")).toBe("DISABLED");
    expect(getIntegrationMode("NAFEZA")).toBe("DISABLED");
  });

  it("fails closed to DISABLED on an INVALID value", () => {
    process.env[ENV_VARS.CARGOX_ACI] = "YES_PLEASE";
    expect(getIntegrationMode("CARGOX_ACI")).toBe("DISABLED");
    process.env[ENV_VARS.CARGOX_ACI] = "enabled";
    expect(getIntegrationMode("CARGOX_ACI")).toBe("DISABLED");
  });

  it("DISABLED blocks both READ and WRITE operations", () => {
    clearModes();
    const read = assertIntegrationAllowed("CARGOX_ACI", "READ");
    const write = assertIntegrationAllowed("CARGOX_ACI", "WRITE");
    expect(read.allowed).toBe(false);
    expect(write.allowed).toBe(false);
    expect(write.mode).toBe("DISABLED");
    expect(write.reason).toMatch(/DISABLED/i);
  });

  it("READ_ONLY_POC permits READ but blocks WRITE", () => {
    process.env[ENV_VARS.CARGOX_ACI] = "READ_ONLY_POC";
    expect(assertIntegrationAllowed("CARGOX_ACI", "READ").allowed).toBe(true);
    const write = assertIntegrationAllowed("CARGOX_ACI", "WRITE");
    expect(write.allowed).toBe(false);
    expect(write.mode).toBe("READ_ONLY_POC");
  });

  it("AUTHORIZED_SANDBOX permits READ and WRITE", () => {
    process.env[ENV_VARS.CARGOX_EBL] = "AUTHORIZED_SANDBOX";
    expect(assertIntegrationAllowed("CARGOX_EBL", "READ").allowed).toBe(true);
    expect(assertIntegrationAllowed("CARGOX_EBL", "WRITE").allowed).toBe(true);
  });

  it("PRODUCTION fails closed — production authorization has NOT been granted", () => {
    process.env[ENV_VARS.NAFEZA] = "PRODUCTION";
    const gate = assertIntegrationAllowed("NAFEZA", "WRITE");
    expect(gate.allowed).toBe(false);
    expect(gate.reason).toMatch(/NOT been granted/i);
  });

  it("kill switch: flipping the env var to DISABLED blocks immediately (next call)", () => {
    process.env[ENV_VARS.CARGOX_ACI] = "AUTHORIZED_SANDBOX";
    expect(assertIntegrationAllowed("CARGOX_ACI", "WRITE").allowed).toBe(true);
    // Engage the kill switch — the gate reads the live environment per call.
    process.env[ENV_VARS.CARGOX_ACI] = "DISABLED";
    expect(isKillSwitchEngaged("CARGOX_ACI")).toBe(true);
    expect(assertIntegrationAllowed("CARGOX_ACI", "WRITE").allowed).toBe(false);
  });

  it("surfaces a truthful administrative status report (§6.10)", () => {
    clearModes();
    const report = getIntegrationStatusReport();
    expect(report).toHaveLength(3);
    for (const entry of report) {
      expect(entry.mode).toBe("DISABLED");
      expect(entry.productionAuthorized).toBe(false);
    }
  });
});

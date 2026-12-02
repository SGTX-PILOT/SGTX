// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — Security tests (Prompt v1.1.1 §10.1.C / §10.1.E)
//   * Route authorization: oneclick-trigger + adapters/[name]/submit enforce
//     authentication and Governor (H-02.7) — static source assertions on the
//     exact enforcement patterns, following the established CERT-24 style.
//   * eBL mutations fail closed at the SERVICE layer (H-01) — functional.
//   * CargoX provider client fails closed in DISABLED mode with no network
//     activity (C-02 / §10.1.B "no live provider requests in ordinary CI").
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function readSource(rel: string): string {
  return readFileSync(resolve(process.cwd(), rel), "utf-8");
}

describe("H-02.7: authorization enforced on previously-bypassing routes", () => {
  it("oneclick-trigger POST requires authentication AND invokes requireGovernor", () => {
    const src = readSource("src/app/api/sgtx/gov/oneclick-trigger/route.ts");
    expect(src).toMatch(/import \{ requireGovernor \}/);
    expect(src).toMatch(/await requireGovernor\(req,/);
    expect(src).toMatch(/caller\.isAuthenticated/);
    expect(src).toMatch(/status: 401/);
  });

  it("adapters/[name]/submit INVOKES requireGovernor (previously imported but never called)", () => {
    const src = readSource("src/app/api/sgtx/gov/adapters/[name]/submit/route.ts");
    expect(src).toMatch(/await requireGovernor\(req,/);
    expect(src).toMatch(/caller\.isAuthenticated/);
    expect(src).toMatch(/status: 401/);
  });

  it("dcsa/eBL route gates issue_td and surrender behind SGTX_CARGOX_EBL_MODE (H-01)", () => {
    const src = readSource("src/app/api/sgtx/dcsa/ebl/route.ts");
    expect(src).toMatch(/assertIntegrationAllowed\("CARGOX_EBL", "WRITE"/);
    expect(src).toMatch(/status: 501/);
    // Caller-supplied signature is never forwarded to a mutation:
    expect(src).not.toMatch(/issueTD\(body\.eblId/);
    expect(src).not.toMatch(/surrenderEBL\(body\.eblId/);
  });

  it("cargoX shipment route is retired (structured 501, no /v3/shipments submission)", () => {
    const src = readSource("src/app/api/sgtx/gov/cargox/shipment/route.ts");
    expect(src).toMatch(/status: 501/);
    expect(src).not.toMatch(/submitShipment\(ustn, envelope\)/);
  });

  it("nafeza declare route returns structured 501 containment (no fake declarationId/acid)", () => {
    const src = readSource("src/app/api/sgtx/gov/nafeza/declare/route.ts");
    expect(src).toMatch(/status: 501/);
    expect(src).not.toMatch(/declarationId: result\.declarationId/);
    expect(src).not.toMatch(/acid: result\.acid/);
  });
});

describe("H-01: eBL mutations fail closed at the service layer (defense in depth)", () => {
  beforeEach(() => {
    delete process.env.SGTX_CARGOX_EBL_MODE;
  });
  afterEach(() => {
    delete process.env.SGTX_CARGOX_EBL_MODE;
  });

  it("issueTD throws when the eBL surface is DISABLED (default)", async () => {
    const { issueTD } = await import("@/lib/sgtx/dcsa");
    await expect(issueTD("ebl-1", "BL-123", { sig: "caller-supplied" })).rejects.toThrow(
      /disabled \(fail-closed\)/,
    );
  });

  it("surrenderEBL throws when the eBL surface is DISABLED (default)", async () => {
    const { surrenderEBL } = await import("@/lib/sgtx/dcsa");
    await expect(surrenderEBL("ebl-1", { endorsement: "caller-supplied" })).rejects.toThrow(
      /disabled \(fail-closed\)/,
    );
  });

  it("caller-supplied signature data is explicitly rejected as signing proof", async () => {
    const { issueTD, surrenderEBL } = await import("@/lib/sgtx/dcsa");
    const issueErr = await issueTD("ebl-1", "BL-123", { sig: "forged" }).catch((e) => e);
    expect(String(issueErr.message)).not.toContain("ISSUED");
    const surrenderErr = await surrenderEBL("ebl-1", { endorsement: "forged" }).catch((e) => e);
    expect(String(surrenderErr.message)).not.toContain("SURRENDERED");
  });
});

describe("C-02/§10.1.B: CargoX provider client fails closed — no live provider requests", () => {
  beforeEach(() => {
    delete process.env.SGTX_CARGOX_ACI_MODE;
    delete process.env.SGTX_CARGOX_ACCESS_TOKEN;
    delete process.env.SGTX_CARGOX_BASE_URL;
  });
  afterEach(() => {
    delete process.env.SGTX_CARGOX_ACI_MODE;
    delete process.env.SGTX_CARGOX_ACCESS_TOKEN;
    delete process.env.SGTX_CARGOX_BASE_URL;
  });

  it("is blocked in DISABLED mode (default) WITHOUT dispatching any transport call", async () => {
    const { createEgyptAciEnvelope } = await import("@/lib/sgtx/gov/cargox-client");
    let transportCalled = false;
    const labelledTestDouble = async () => {
      transportCalled = true;
      throw new Error("test double must not be reached in DISABLED mode");
    };
    const outcome = await createEgyptAciEnvelope({
      request: {
        acidNumber: "1234567890123456789",
        documents: [
          {
            filename: "invoice.pdf",
            contentType: "application/pdf",
            content: new Uint8Array([1]),
            sha256: "a".repeat(64),
          },
        ],
        documentsMetadata: [{ filename: "invoice.pdf", documentType: "INV" }],
      } as any,
      transport: labelledTestDouble,
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.blocked).toBe(true);
      expect(outcome.reason).toMatch(/DISABLED/);
    }
    expect(transportCalled).toBe(false); // NO network activity in DISABLED mode
  });

  it("missing credentials block the call — never simulated success (C-02.8)", async () => {
    process.env.SGTX_CARGOX_ACI_MODE = "AUTHORIZED_SANDBOX";
    // NOTE: credentials deliberately absent.
    const { createEgyptAciEnvelope } = await import("@/lib/sgtx/gov/cargox-client");
    let transportCalled = false;
    const outcome = await createEgyptAciEnvelope({
      request: {
        acidNumber: "1234567890123456789",
        documents: [
          {
            filename: "invoice.pdf",
            contentType: "application/pdf",
            content: new Uint8Array([1]),
            sha256: "a".repeat(64),
          },
        ],
        documentsMetadata: [{ filename: "invoice.pdf", documentType: "INV" }],
      } as any,
      transport: async () => {
        transportCalled = true;
        throw new Error("must not be reached without credentials");
      },
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.blocked).toBe(true);
      expect(outcome.reason).toMatch(/SGTX_CARGOX_ACCESS_TOKEN/);
    }
    expect(transportCalled).toBe(false);
  });

  it("sendSignedAciTransaction is BLOCKED — the send endpoint is not invented", async () => {
    const { sendSignedAciTransaction } = await import("@/lib/sgtx/gov/cargox-client");
    const result = sendSignedAciTransaction();
    expect(result.blocked).toBe(true);
    expect(result.reason).toMatch(/BLOCKED/);
  });

  it("legacy submitDocument never fabricates ACID/seal/status (C-01/C-02 regression)", async () => {
    const { submitDocument } = await import("@/lib/sgtx/gov/cargox");
    const result = await submitDocument("SGTX-EG-26-F3A-1", "a".repeat(64), "INV");
    expect(result.ok).toBe(false);
    expect(result.blocked).toBe(true);
    expect(JSON.stringify(result)).not.toMatch(/ACID-|ACI\d{8}-|NOTARIZED|blockchainSeal/);
  });

  it("legacy getDocumentStatus never returns the always-verified simulation", async () => {
    const { getDocumentStatus } = await import("@/lib/sgtx/gov/cargox");
    const result = await getDocumentStatus("1234567890123456789");
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toMatch(/"verified":\s*true|"confirmations":\s*12/);
  });
});

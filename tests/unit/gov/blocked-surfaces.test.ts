// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — blocked-surface containment tests (C-02, C-04,
// Amendment 2). Proves the fail-closed provider surfaces return truthful
// blocked results (never fabricated success) in the default DISABLED mode.
// No network access, no live provider calls.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect } from "vitest";
import { getDocumentStatus } from "@/lib/sgtx/gov/cargox";
import { requestCertificate } from "@/lib/sgtx/gov/nafeza";
import { downloadCertificate } from "@/lib/sgtx/gov";
import { getIntegrationMode } from "@/lib/sgtx/gov/integration-mode";

const VALID_ACID = "1234567890123456789";

describe("Corrective v1 — blocked provider surfaces (Amendment 2 containment)", () => {
  it("integration modes default to DISABLED in test environment", () => {
    expect(getIntegrationMode("CARGOX_ACI")).toBe("DISABLED");
    expect(getIntegrationMode("CARGOX_EBL")).toBe("DISABLED");
    expect(getIntegrationMode("NAFEZA")).toBe("DISABLED");
  });

  it("CargoX document-status read returns a truthful blocked result (no verified/timestamp fabrication)", async () => {
    const r = await getDocumentStatus(VALID_ACID);
    expect(r.ok).toBe(false);
    expect(r.blocked).toBe(true);
    expect(r.reason).toBeTruthy();
    expect((r as any).verified).toBeUndefined();
    expect((r as any).timestamp).toBeUndefined();
    expect((r as any).envelope_id).toBeUndefined();
  });

  it("CargoX blocked result carries the DISABLED mode and no fabricated identifiers", async () => {
    const r = await getDocumentStatus(VALID_ACID) as any;
    expect(r.mode).toBe("DISABLED");
    expect(r.acidValid).toBe(true); // 19-digit format validated, source NOT claimed
    expect(r.reason).toMatch(/DISABLED|BLOCKED|no verified/i);
  });

  it("NAFEZA certificate request returns 501-style blocked result (C-04)", async () => {
    const r = await requestCertificate("DECL-1", "ORIGIN") as any;
    expect(r.ok).toBe(false);
    expect(r.blocked).toBe(true);
    expect(r.reason).toBeTruthy();
    expect(r.certificateId).toBeUndefined();
    expect(r.pdfUrl).toBeUndefined();
    expect(r.status).toBeUndefined();
  });

  it("NAFEZA certificate download returns blocked result — no fabricated PDF content (C-04)", async () => {
    const r = await downloadCertificate("CERT-1") as any;
    expect(r.ok).toBe(false);
    expect(r.blocked).toBe(true);
    expect(r.pdfBase64).toBeUndefined();
    expect(r.certificateHash).toBeUndefined();
  });
});

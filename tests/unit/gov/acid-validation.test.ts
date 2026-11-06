// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — C-01 ACID tests (Prompt v1.1.1 §10.1.A)
// The ACID is a NAFEZA-issued 19-digit string. SGTX never generates one.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect } from "vitest";
import {
  isValidNafezaAcid,
  validateAcidIntake,
  looksSynthetic,
  NAFEZA_ACID_LENGTH,
} from "@/lib/sgtx/gov/acid";

describe("C-01: NAFEZA ACID validation (19-digit, string-only, no fabrication)", () => {
  it("accepts a valid 19-digit NAFEZA ACID", () => {
    expect(isValidNafezaAcid("1234567890123456789")).toBe(true);
  });

  it("preserves leading zeros (string, never parsed as integer)", () => {
    expect(isValidNafezaAcid("0012345678901234567")).toBe(true);
    const intake = validateAcidIntake({
      acid: "0012345678901234567",
      source: "EXPORTER_REPORTED",
    });
    expect(intake.state).toBe("FORMAT_VALIDATED");
    expect(intake.acid).toBe("0012345678901234567"); // leading zeros intact
  });

  it("rejects non-string values (numeric input destroys leading zeros)", () => {
    expect(isValidNafezaAcid(1234567890123456789 as unknown)).toBe(false);
    const intake = validateAcidIntake({
      acid: 1234567890123456789,
      source: "EXPORTER_REPORTED",
    });
    expect(intake.state).toBe("REJECTED");
    expect(intake.reason).toMatch(/19-digit string/i);
  });

  it("rejects 18-digit and 20-digit values", () => {
    expect(isValidNafezaAcid("123456789012345678")).toBe(false); // 18
    expect(isValidNafezaAcid("12345678901234567890")).toBe(false); // 20
  });

  it("rejects values with non-digit characters", () => {
    expect(isValidNafezaAcid("12345678901234567AB")).toBe(false);
    expect(isValidNafezaAcid("1234-5678-9012-345-67")).toBe(false);
    expect(isValidNafezaAcid(" 123456789012345678")).toBe(false);
  });

  it("rejects the SGTX-fabricated ACID-<epoch> pattern on sight (C-01 regression)", () => {
    expect(looksSynthetic("ACID-1765000000000")).toBe(true);
    const intake = validateAcidIntake({
      acid: "ACID-1765000000000",
      source: "EXPORTER_REPORTED",
    });
    expect(intake.state).toBe("REJECTED");
    expect(intake.reason).toMatch(/fabricated/i);
  });

  it("rejects the SGTX-fabricated ACIYYYYMMDD-NNNN pattern on sight (C-01 regression)", () => {
    expect(looksSynthetic("ACI20261107-0001")).toBe(true);
    const intake = validateAcidIntake({
      acid: "ACI20261107-0001",
      source: "EXPORTER_REPORTED",
    });
    expect(intake.state).toBe("REJECTED");
  });

  it("distinguishes NOT_ISSUED from REJECTED in the intake state machine", () => {
    const notIssued = validateAcidIntake({ acid: null, source: "EXPORTER_REPORTED" });
    expect(notIssued.state).toBe("NOT_ISSUED");
    expect(notIssued.acid).toBeNull();

    const rejected = validateAcidIntake({ acid: "123", source: "EXPORTER_REPORTED" });
    expect(rejected.state).toBe("REJECTED");
  });

  it("records provenance: source, receipt time, actor and evidence (C-01.6)", () => {
    const intake = validateAcidIntake({
      acid: "1234567890123456789",
      source: "AUTHORIZED_DELEGATE",
      ustn: "SGTX-EG-26-F3A-1",
      tenantGtid: "SGTX-EG-TRD-002139-7F3A",
      receivedByActorGtid: "SGTX-EG-TRD-002139-7F3A",
      evidenceRef: "inbox-msg-42",
      receivedAt: "2026-11-07T10:00:00Z",
    });
    expect(intake.state).toBe("BOUND");
    expect(intake.record?.source).toBe("AUTHORIZED_DELEGATE");
    expect(intake.record?.receivedAt).toBe("2026-11-07T10:00:00Z");
    expect(intake.record?.receivedByActorGtid).toBe("SGTX-EG-TRD-002139-7F3A");
    expect(intake.record?.evidenceRef).toBe("inbox-msg-42");
  });

  it("documents the canonical length as 19", () => {
    expect(NAFEZA_ACID_LENGTH).toBe(19);
  });
});

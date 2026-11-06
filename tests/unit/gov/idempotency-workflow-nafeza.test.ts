// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — H-03 idempotency tests + C-03/Amendment 1 workflow
// tests + C-04 NAFEZA truthfulness tests.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect } from "vitest";
import { generateGovIdempotencyKey, canonicalJson } from "@/lib/sgtx/gov/idempotency";
import {
  ACI_WORKFLOW_STATES,
  UNKNOWN_RECONCILIATION_REQUIRED,
  isSupportedTransition,
  isAciWorkflowState,
} from "@/lib/sgtx/gov/aci-workflow";
import { getDeclarationStatus } from "@/lib/sgtx/gov/nafeza";

describe("H-03: Idempotency key derivation (stable across retry delay)", () => {
  it("produces the SAME key for the same body at different times (no UTC-second component)", () => {
    const body = { ustn: "SGTX-EG-26-F3A-1", operation: "envelope.create" };
    const early = generateGovIdempotencyKey(body, new Date("2026-11-07T10:00:00Z"));
    const late = generateGovIdempotencyKey(body, new Date("2026-11-07T10:05:23Z"));
    expect(early).toBe(late); // the previous implementation differed here
  });

  it("produces DIFFERENT keys for different logical bodies", () => {
    const a = generateGovIdempotencyKey({ op: "x", requestId: "1" });
    const b = generateGovIdempotencyKey({ op: "x", requestId: "2" });
    expect(a).not.toBe(b);
  });

  it("canonicalizes key order so equivalent bodies share a key", () => {
    const a = generateGovIdempotencyKey({ ustn: "U", op: "x" });
    const b = generateGovIdempotencyKey({ op: "x", ustn: "U" });
    expect(a).toBe(b);
  });

  it("canonicalJson sorts nested keys deterministically", () => {
    expect(canonicalJson({ b: { y: 1, x: 2 }, a: 3 })).toBe('{"a":3,"b":{"x":2,"y":1}}');
  });
});

describe("C-03 + Amendment 1: ACI workflow state machine", () => {
  it("includes UNKNOWN/RECONCILIATION_REQUIRED as a first-class state", () => {
    expect(ACI_WORKFLOW_STATES).toContain("UNKNOWN/RECONCILIATION_REQUIRED");
    expect(UNKNOWN_RECONCILIATION_REQUIRED).toBe("UNKNOWN/RECONCILIATION_REQUIRED");
    expect(isAciWorkflowState("UNKNOWN/RECONCILIATION_REQUIRED")).toBe(true);
  });

  it("contains the full Prompt v1.1.1 C-03 state list", () => {
    for (const state of [
      "DRAFT", "ACID_PENDING", "ACID_RECEIVED", "ACI_DOCUMENTS_VALIDATED",
      "ACI_ENVELOPE_PREPARATION_PENDING", "ACI_ENVELOPE_PREPARED",
      "AWAITING_AUTHORIZED_SIGNATURE", "SIGNATURE_SUBMITTED", "SIGNATURE_VERIFIED",
      "ACI_SEND_PENDING", "ACI_SENT", "CARGOX_ACCEPTED", "CARGOX_REJECTED",
      "NAFEZA_IMPORTER_REVIEW_PENDING", "NAFEZA_DECLARATION_SUBMITTED",
      "CUSTOMS_OUTCOME_PENDING", "CUSTOMS_OUTCOME_CONFIRMED",
      "FAILED", "CANCELLED",
    ]) {
      expect(ACI_WORKFLOW_STATES).toContain(state);
    }
  });

  it("Amendment 1: UNKNOWN/RECONCILIATION_REQUIRED has NO blind-retry edge back to PENDING", () => {
    // From UNKNOWN the only exits are reconciliation outcomes or authorized abandonment.
    const fromUnknown = [
      "ACI_ENVELOPE_PREPARATION_PENDING", // would be a blind retry — must be false
      "ACI_SEND_PENDING", // another blind retry — must be false
      "SIGNATURE_SUBMITTED", // blind re-sign — must be false
    ];
    for (const forbidden of fromUnknown) {
      expect(isSupportedTransition("UNKNOWN/RECONCILIATION_REQUIRED", forbidden as any)).toBe(false);
    }
    // Allowed exits:
    expect(isSupportedTransition("UNKNOWN/RECONCILIATION_REQUIRED", "FAILED")).toBe(true);
    expect(isSupportedTransition("UNKNOWN/RECONCILIATION_REQUIRED", "ACI_SENT")).toBe(true);
    expect(isSupportedTransition("UNKNOWN/RECONCILIATION_REQUIRED", "CARGOX_ACCEPTED")).toBe(true);
  });

  it("payment can never jump the workflow to customs acceptance (C-03.1)", () => {
    // No direct edge from early states to provider acceptance.
    expect(isSupportedTransition("ACID_PENDING", "CARGOX_ACCEPTED")).toBe(false);
    expect(isSupportedTransition("DRAFT", "ACI_SENT")).toBe(false);
    expect(isSupportedTransition("ACI_ENVELOPE_PREPARED", "CARGOX_ACCEPTED")).toBe(false);
    // The signature gate must be passed through:
    expect(isSupportedTransition("ACI_ENVELOPE_PREPARED", "AWAITING_AUTHORIZED_SIGNATURE")).toBe(true);
    expect(isSupportedTransition("AWAITING_AUTHORIZED_SIGNATURE", "ACI_SENT")).toBe(false);
  });

  it("terminal states have no outgoing edges", () => {
    expect(isSupportedTransition("CUSTOMS_OUTCOME_CONFIRMED", "DRAFT")).toBe(false);
    expect(isSupportedTransition("FAILED", "ACI_SENT")).toBe(false);
    expect(isSupportedTransition("CANCELLED", "DRAFT")).toBe(false);
  });
});

describe("C-04: NAFEZA declaration status is time-independent and external", () => {
  it("never returns CLEARED regardless of elapsed time", async () => {
    // The previous implementation computed CLEARED from a timestamp baked into
    // the declaration id (180 minutes). Call twice with an "old" id: the result
    // must remain PENDING_EXTERNAL_CONFIRMATION.
    const oldId = "NAFEZA-1760000000000"; // epoch-ms ≈ 2025-10-09 — far older than 180 min
    const status = await getDeclarationStatus(oldId);
    expect(status.status).not.toBe("CLEARED");
    expect(status.status).toBe("PENDING_EXTERNAL_CONFIRMATION");
    expect(status.clearanceStatus).toBeNull();
  });

  it("explains the external NAFEZA boundary in the note", async () => {
    const status = await getDeclarationStatus("any-id");
    expect(status.note).toMatch(/external process/i);
    expect(status.note).toMatch(/elapsed time does not advance/i);
  });
});

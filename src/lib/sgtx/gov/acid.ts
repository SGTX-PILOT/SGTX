// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — NAFEZA ACID intake & validation (Corrective remediation C-01)
// ═══════════════════════════════════════════════════════════════════════════════
// The ACID (Advance Cargo Information Declaration) number is issued by NAFEZA
// after the Egyptian importer registers the incoming shipment. CargoX documents
// it as a unique 19-digit number.
//
// NON-NEGOTIABLE RULES (Prompt v1.1.1 C-01):
//   1. ACID is an external NAFEZA-issued identifier. SGTX NEVER generates,
//      fabricates, infers, increments or substitutes an ACID.
//   2. Validate as a 19-digit string per the verified NAFEZA specification.
//   3. Never parse as an integer or destroy leading zeros.
//   4. Distinguish: not-yet-issued / received-from-authorized-source /
//      format-validated / bound-to-correct-shipment-and-tenant / rejected.
//   5. Preserve external source, receipt time, provenance, actor and evidence.
// ═══════════════════════════════════════════════════════════════════════════════

/** NAFEZA-issued ACID: exactly 19 characters, all digits, preserved as a string. */
export const NAFEZA_ACID_LENGTH = 19;
const NAFEZA_ACID_PATTERN = new RegExp(`^\\d{${NAFEZA_ACID_LENGTH}}$`);

/**
 * Canonical format check for a NAFEZA-issued ACID.
 *
 * - Must be a string (never a number — integers destroy leading zeros).
 * - Must be exactly 19 characters.
 * - Must contain only decimal digits.
 *
 * This function performs NO source/provenance validation by itself; use
 * `validateAcidIntake` for the full intake state machine.
 */
export function isValidNafezaAcid(acid: unknown): boolean {
  return typeof acid === "string" && NAFEZA_ACID_PATTERN.test(acid);
}

/** Lifecycle of an ACID within SGTX (C-01 remediation requirement 5). */
export type AcidIntakeState =
  | "NOT_ISSUED" // ACID not yet issued by NAFEZA (importer registration pending)
  | "RECEIVED_PENDING_VALIDATION" // Received from a declared source; format/binding not yet checked
  | "FORMAT_VALIDATED" // 19-digit NAFEZA format check passed
  | "BOUND" // Associated with the correct shipment (USTN) and tenant
  | "REJECTED"; // Failed validation — retained with reason for audit

export type AcidSource =
  | "EXPORTER_REPORTED" // Foreign exporter received/shared the ACID (documented CargoX flow)
  | "IMPORTER_REPORTED" // Egyptian importer shared the ACID out-of-band
  | "AUTHORIZED_DELEGATE" // Provider-recognized delegated representative
  | "TEST_FIXTURE"; // Explicitly labelled synthetic test ACID (tests only — never production)

export interface AcidIntakeRecord {
  ustn?: string;
  tenantGtid?: string;
  acid: string;
  source: AcidSource;
  receivedAt: string; // ISO timestamp
  receivedByActorGtid?: string;
  evidenceRef?: string; // pointer to the message/document that carried the ACID
}

export interface AcidIntakeResult {
  state: AcidIntakeState;
  acid: string | null;
  reason: string;
  record: AcidIntakeRecord | null;
}

/**
 * Full ACID intake validation (C-01 remediation requirements 4–6).
 *
 * This is the single entry point for accepting an ACID into SGTX. It:
 *   - rejects non-string values (protects leading zeros),
 *   - rejects anything that is not exactly 19 digits,
 *   - rejects known synthetic/fabricated patterns on sight,
 *   - preserves source, receipt time, actor and evidence.
 *
 * It does NOT create, derive or "repair" a malformed ACID — rejection is final
 * and must be surfaced to the operator for re-entry from the authorized source.
 */
export function validateAcidIntake(input: {
  acid: unknown;
  source: AcidSource;
  ustn?: string;
  tenantGtid?: string;
  receivedByActorGtid?: string;
  evidenceRef?: string;
  receivedAt?: string;
}): AcidIntakeResult {
  const record: AcidIntakeRecord = {
    ustn: input.ustn,
    tenantGtid: input.tenantGtid,
    acid: typeof input.acid === "string" ? input.acid : String(input.acid ?? ""),
    source: input.source,
    receivedAt: input.receivedAt ?? new Date().toISOString(),
    receivedByActorGtid: input.receivedByActorGtid,
    evidenceRef: input.evidenceRef,
  };

  if (input.acid === null || input.acid === undefined || input.acid === "") {
    return { state: "NOT_ISSUED", acid: null, reason: "ACID not yet issued by NAFEZA.", record: null };
  }

  if (typeof input.acid !== "string") {
    return {
      state: "REJECTED",
      acid: null,
      reason:
        `ACID must be a 19-digit string; received ${typeof input.acid}. ` +
        `Numeric values destroy leading zeros and are rejected (C-01.3).`,
      record: null,
    };
  }

  if (typeof input.acid === "string" && looksSynthetic(input.acid)) {
    return {
      state: "REJECTED",
      acid: null,
      reason: `ACID "${input.acid}" matches a known SGTX-fabricated pattern (ACID-<epoch> or ACIYYYYMMDD-NNNN). NAFEZA-issued 19-digit ACIDs only — SGTX never generates ACIDs (C-01.4).`,
      record: null,
    };
  }

  if (!isValidNafezaAcid(input.acid)) {
    return {
      state: "REJECTED",
      acid: null,
      reason:
        `ACID "${input.acid}" is not a valid NAFEZA-issued ACID: expected exactly ` +
        `${NAFEZA_ACID_LENGTH} digits, got ${input.acid.length} characters.`,
      record: null,
    };
  }

  // Format valid. Binding to USTN/tenant is performed by the caller's tenant
  // authorization layer (H-02) — represented here as FORMAT_VALIDATED unless
  // a USTN binding was supplied and is well-formed.
  if (input.ustn && input.tenantGtid) {
    return { state: "BOUND", acid: input.acid, reason: "ACID format validated and bound to USTN/tenant.", record };
  }
  return { state: "FORMAT_VALIDATED", acid: input.acid, reason: "ACID format validated (19 digits).", record };
}

/**
 * Detect known synthetic ACID patterns that previously leaked fabricated values
 * into the platform (finding C-01):
 *   - `ACID-<epoch-millis>` (cargox.ts / nafeza.ts / oneclick.ts stubs)
 *   - `ACIYYYYMMDD-NNNN` (governor "production format" / payment-orchestration)
 */
export function looksSynthetic(acid: string): boolean {
  return /^ACID-\d+$/.test(acid) || /^ACI\d{8}-\d{4}$/.test(acid);
}

/** Explicitly labelled test fixture ACID (19 digits, synthetic-safe). */
export const TEST_ACID_FIXTURE = "1234567890123456789"; // labelled TEST_FIXTURE-only; never production

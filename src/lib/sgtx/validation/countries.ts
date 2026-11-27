// SGTX Server-Side Input Validation — ISO 3166-1 alpha-2 + equipment/mode compat.
// P0 FIX (session-6, AUDIT-SHIPPING-MODES): the wizard forces valid input via
// UI SelectBox, but the server endpoints accepted any string for destCountry /
// originCountry and didn't validate equipmentType against transportMode. This
// module closes that gap so programmatic callers can't bypass UI validation.

import { NextResponse } from "next/server";

// ============ ISO 3166-1 alpha-2 country code validation ============
// 2 uppercase letters. We accept any valid alpha-2 code (not just the 10
// hardcoded wizard countries) so the platform remains globally extensible.
const ISO_ALPHA2_RE = /^[A-Z]{2}$/;

// Sanctioned / embargoed destinations — server-side enforcement (the wizard
// also checks these client-side via validation-gates.ts G1U3, but the server
// is the source of truth).
export const HIGH_RISK_DESTINATIONS = new Set([
  "AF", "IR", "KP", "SY", "YE", "SO", "LY", "SS", "VE", "MM", "BY", "CU",
]);

/**
 * Normalize + validate an ISO 3166-1 alpha-2 country code.
 * @returns the uppercased 2-letter code, or null if invalid.
 */
export function normalizeCountryCode(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const code = input.trim().toUpperCase();
  if (!ISO_ALPHA2_RE.test(code)) return null;
  return code;
}

/**
 * Validate a country code and return a 400 NextResponse if invalid.
 * Use for required country fields on mutation endpoints.
 *
 * @param field - the field name for the error message (e.g. "dest_country")
 * @param input - the raw input value
 * @returns `{ code, error }` — if error is set, return it as the response.
 */
export function validateCountryField(
  field: string,
  input: unknown,
): { code: string; error: null } | { code: null; error: NextResponse } {
  const code = normalizeCountryCode(input);
  if (!code) {
    return {
      code: null,
      error: NextResponse.json(
        {
          error: `INVALID_${field.toUpperCase()}`,
          message: `${field} must be a valid ISO 3166-1 alpha-2 country code (2 uppercase letters). Got: ${JSON.stringify(input)}`,
        },
        { status: 400, headers: { "X-SGTX-Version": "v18.0" } },
      ),
    };
  }
  if (HIGH_RISK_DESTINATIONS.has(code)) {
    return {
      code: null,
      error: NextResponse.json(
        {
          error: `EMBARGOED_DESTINATION`,
          message: `${field}=${code} is on the sanctions / embargoed list. Trade blocked by server-side G1U3 gate.`,
        },
        { status: 403, headers: { "X-SGTX-Version": "v18.0" } },
      ),
    };
  }
  return { code, error: null };
}

// ============ Equipment ↔ Transport Mode compatibility ============
// Mirrors the wizard's mode→equipment map (src/app/trades/new/page.tsx
// Section 3). Server-side enforcement so programmatic callers can't mismatch.
export const MODE_EQUIPMENT_MAP: Record<string, string[]> = {
  OCEAN: ["CONTAINER_20", "CONTAINER_40", "CONTAINER_40HC", "CONTAINER_40REF", "CONTAINER_20REF", "CONTAINER_20HC", "BULK", "TANK", "FLAT_RACK", "OPEN_TOP"],
  AIR: ["ULD_AKE", "ULD_LD6", "ULD_PAG", "BULK_PALLET"],
  ROAD: ["TRAILER_DRY", "TRAILER_REEFER", "TRAILER_TANK", "TRAILER_FLATBED"],
  RAIL: ["WAGON_DRY", "WAGON_REEFER", "WAGON_TANK"],
  RORO: ["ROLLTRAILER", "MAFI", "VEHICLE_DECK"],
  MULTIMODAL: ["CONTAINER_20", "CONTAINER_40", "CONTAINER_40HC", "CONTAINER_40REF"],
};

/**
 * Validate that equipmentType is compatible with transportMode.
 * @returns null if valid, or an error message string.
 */
export function validateEquipmentForMode(
  transportMode: string | null | undefined,
  equipmentType: string | null | undefined,
): string | null {
  if (!transportMode || !equipmentType) return null; // either missing → skip (other validators handle required-ness)
  const allowed = MODE_EQUIPMENT_MAP[transportMode.toUpperCase()];
  if (!allowed) return null; // unknown mode → skip (transportMode validator handles enum)
  if (!allowed.includes(equipmentType.toUpperCase())) {
    return `equipment_type "${equipmentType}" is not compatible with transport_mode "${transportMode}". Allowed: ${allowed.join(", ")}`;
  }
  return null;
}

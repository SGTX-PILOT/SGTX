// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — INCOTERM NAMED-PLACE VALIDATION (Master Logistics Baseline §10, P0)
// ═══════════════════════════════════════════════════════════════════════════════
// Baseline §10: "For DAP, DPU and DDP require a sufficiently specified delivery
//  destination. Validate the named port/place where relevant for other
//  Incoterms. … Validate the chosen Incoterms version and interpretation."
//
// AUDIT CONTEXT (LOG-C §10): the responsibility engines were solid (risk NOT
// inferred from the freight payer), but NO named-place validation existed —
// trade requests captured country/port only and no `namedIncotermPlace` field
// was validated anywhere. This module is the missing validation gate.
// ═══════════════════════════════════════════════════════════════════════════════

export const INCOTERMS_VERSIONS = ["2020", "2010"] as const;
export const CURRENT_INCOTERMS_VERSION = "2020";

export const INCOTERMS_2020 = [
  "EXW", "FCA", "CPT", "CIP", "DAP", "DPU", "DDP",
  "FAS", "FOB", "CFR", "CIF",
] as const;
export type Incoterm = (typeof INCOTERMS_2020)[number];

// Place-requirement classification per Incoterms 2020 rules:
//   DELIVERY_PLACE_REQUIRED — the term is meaningless without a sufficiently
//     specified destination: DAP, DPU, DDP (arrival terms), EXW (named place
//     of delivery at seller's premises).
//   NAMED_PORT_OR_PLACE — sea terms name a port: FAS, FOB, CFR, CIF (port of
//     shipment/destination as applicable).
//   NAMED_PLACE — any-term terms: FCA, CPT, CIP (named place of delivery /
//     destination).
export const PLACE_REQUIREMENTS: Record<string, "DELIVERY_PLACE_REQUIRED" | "NAMED_PORT_OR_PLACE" | "NAMED_PLACE" | "NONE"> = {
  EXW: "DELIVERY_PLACE_REQUIRED",
  FCA: "NAMED_PLACE",
  CPT: "NAMED_PLACE",
  CIP: "NAMED_PLACE",
  DAP: "DELIVERY_PLACE_REQUIRED",
  DPU: "DELIVERY_PLACE_REQUIRED",
  DDP: "DELIVERY_PLACE_REQUIRED",
  FAS: "NAMED_PORT_OR_PLACE",
  FOB: "NAMED_PORT_OR_PLACE",
  CFR: "NAMED_PORT_OR_PLACE",
  CIF: "NAMED_PORT_OR_PLACE",
};

export type PlaceValidation = {
  ok: boolean;
  code?: string;
  reason?: string;
  requirement: "DELIVERY_PLACE_REQUIRED" | "NAMED_PORT_OR_PLACE" | "NAMED_PLACE" | "NONE";
  incoterm?: string;
};

/**
 * Validate the named place for an Incoterm (pure — no DB).
 *
 * "Sufficiently specified" (baseline): a real destination, not a bare
 * country/ISO code. We require ≥ 3 characters with at least one letter,
 * and reject values that are only a country name when the term needs a
 * facility/city/port-level destination (DAP/DPU/DDP to just "Egypt" is not
 * sufficiently specified — "SGTX Warehouse, Damietta, Egypt" is).
 */
export function validateNamedIncotermPlace(
  incoterm: string,
  namedPlace?: string | null,
  opts?: { countryContext?: string; version?: string },
): PlaceValidation {
  const term = String(incoterm || "").toUpperCase().trim();

  // ── Version validation (baseline: "Validate the chosen Incoterms version") ──
  if (opts?.version && !INCOTERMS_VERSIONS.includes(String(opts.version))) {
    return {
      ok: false,
      code: "INVALID_INCOTERMS_VERSION",
      reason: `Incoterms version "${opts.version}" is not recognized — supported versions: ${INCOTERMS_VERSIONS.join(", ")} (current: ${CURRENT_INCOTERMS_VERSION})`,
      requirement: "NONE",
      incoterm: term,
    };
  }
  if (!INCOTERMS_2020.includes(term as any)) {
    return {
      ok: false,
      code: "UNKNOWN_INCOTERM",
      reason: `"${incoterm}" is not an Incoterms 2020 term (${INCOTERMS_2020.join(", ")})`,
      requirement: "NONE",
      incoterm: term,
    };
  }

  const requirement = PLACE_REQUIREMENTS[term] ?? "NONE";
  if (requirement === "NONE") {
    return { ok: true, requirement };
  }

  const place = String(namedPlace ?? "").trim();
  const isBlank = place.length === 0;
  const tooShort = place.length > 0 && place.length < 3;
  const hasLetter = /[A-Za-z]/.test(place);
  // A bare country (e.g. "EG", "Egypt", "SA") is not a sufficient destination.
  const countryCodes = new Set(["EG", "SA", "AE", "DE", "US", "GB", "FR", "IT", "ES", "TR", "JO", "MA", "IN", "CN", "JP"]);
  const isBareCountry =
    countryCodes.has(place.toUpperCase()) ||
    (opts?.countryContext &&
      place.toLowerCase() === String(opts.countryContext).toLowerCase());

  if (requirement === "DELIVERY_PLACE_REQUIRED") {
    if (isBlank || tooShort || !hasLetter) {
      return {
        ok: false,
        code: "DELIVERY_PLACE_REQUIRED",
        reason:
          `Incoterm ${term} requires a sufficiently specified delivery destination ` +
          `(named place with at least a city/facility — e.g. "SGTX Warehouse, Damietta, EG"). ` +
          `A bare country or port code is NOT sufficient (Master Logistics Baseline §10).`,
        requirement,
        incoterm: term,
      };
    }
    if (isBareCountry) {
      return {
        ok: false,
        code: "DELIVERY_PLACE_TOO_COARSE",
        reason:
          `Incoterm ${term} delivery destination "${place}" is too coarse — supply a city/facility-level ` +
          `named place (the term is meaningless without a real destination; baseline §10).`,
        requirement,
        incoterm: term,
      };
    }
    return { ok: true, requirement };
  }

  // NAMED_PORT_OR_PLACE / NAMED_PLACE — require a named port/place.
  if (isBlank || tooShort || !hasLetter) {
    return {
      ok: false,
      code: "NAMED_PORT_OR_PLACE_REQUIRED",
      reason: `Incoterm ${term} requires the named port/place to be specified (baseline §10 — validate the named port/place where relevant).`,
      requirement,
      incoterm: term,
    };
  }
  return { ok: true, requirement };
}

/**
 * Combined request-validation gate used by trade-request submission:
 * validates the Incoterm itself, its version and the named place in one call.
 * Returns 422-shaped errors suitable for direct API mapping.
 */
export function validateIncotermForRequest(input: {
  incoterm?: string | null;
  namedIncotermPlace?: string | null;
  incotermsVersion?: string | null;
  destinationCountry?: string | null;
}): PlaceValidation {
  if (!input.incoterm) {
    return {
      ok: false,
      code: "INCOTERM_REQUIRED",
      reason: "An Incoterm must be supplied and validated (baseline §10 — validate the chosen Incoterms version and interpretation).",
      requirement: "NONE",
    };
  }
  return validateNamedIncotermPlace(
    input.incoterm,
    input.namedIncotermPlace,
    {
      countryContext: input.destinationCountry ?? undefined,
      version: input.incotermsVersion ?? CURRENT_INCOTERMS_VERSION,
    },
  );
}

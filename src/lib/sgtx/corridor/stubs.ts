// SGTX v21.3 §37.17 — Corridor Stubs (modes not yet seeded)
// ============================================================================
// "The stubs below record the structure a corridor of each missing mode
//  needs. They are NOT corridors, carry no codes and cannot be selected by
//  a trade." (§37.17)
//
// Mode coverage of the seeded set (§37.4): sea container 8 (C3–C8, C10, C11)
// and RoRo 4 (C0, C1, C2, C9) — air, cross-border road, rail, multimodal and
// reverse/third-country directions have ZERO seeded corridors. Each stub
// records what is needed before it can be seeded.
//
// AT-C-03: "a trade on a corridor that is not seeded is refused naming the
// missing dossier" — `missingCorridorRefusal` produces that named refusal.
//
// Import-time invariants: stubs carry no corridor codes, are never
// selectable by a trade, and every seeded-mode claim matches §37.4.

export type StubMode =
  | "AIR"
  | "ROAD_CROSS_BORDER"
  | "RAIL"
  | "MULTIMODAL"
  | "REVERSE_THIRD_COUNTRY";

export interface CorridorStub {
  stubId: string;
  mode: StubMode;
  label: string;
  /** §37.17: stubs carry no corridor codes. */
  corridorCode: null;
  /** §37.17: stubs cannot be selected by a trade. */
  selectableByTrade: false;
  /** §37.17: "needs before it can be seeded" checklist (verbatim). */
  needsBeforeSeeded: string[];
  seededCorridorCount: 0;
}

export const CORRIDOR_STUBS: readonly CorridorStub[] = [
  {
    stubId: "STUB-AIR",
    mode: "AIR",
    label: "Air corridor (not seeded)",
    corridorCode: null,
    selectableByTrade: false,
    needsBeforeSeeded: [
      "Origin and destination packs",
      "Airport codes",
      "Air security status rules",
      "Advance cargo information",
      "Cargo handler and airline providers",
      "Temperature-controlled handling",
      "Dangerous-goods regime",
      "Air-carriage regime opinion",
    ],
    seededCorridorCount: 0,
  },
  {
    stubId: "STUB-ROAD",
    mode: "ROAD_CROSS_BORDER",
    label: "Cross-border road corridor (not seeded)",
    corridorCode: null,
    selectableByTrade: false,
    needsBeforeSeeded: [
      "Origin, transit and destination packs",
      "Border points",
      "Transit declaration and guarantee scheme",
      "Truck permits and cabotage",
      "Driver rules",
      "Consignment-note regime",
    ],
    seededCorridorCount: 0,
  },
  {
    stubId: "STUB-RAIL",
    mode: "RAIL",
    label: "Rail corridor (not seeded)",
    corridorCode: null,
    selectableByTrade: false,
    needsBeforeSeeded: [
      "Packs",
      "Terminals and interchange points",
      "Rail consignment regime",
      "Operators",
    ],
    seededCorridorCount: 0,
  },
  {
    stubId: "STUB-MULTIMODAL",
    mode: "MULTIMODAL",
    label: "Multimodal corridor (not seeded)",
    corridorCode: null,
    selectableByTrade: false,
    needsBeforeSeeded: [
      "Leg list",
      "Handover points",
      "Through-transport document",
      "Liability model",
      "Transit packs",
    ],
    seededCorridorCount: 0,
  },
  {
    stubId: "STUB-REVERSE",
    mode: "REVERSE_THIRD_COUNTRY",
    label: "Reverse and third-country corridors (not seeded)",
    corridorCode: null,
    selectableByTrade: false,
    needsBeforeSeeded: [
      "Import into Egypt and trades between non-Egyptian countries need their own dossiers",
      "No Egyptian special case may be hard-coded",
    ],
    seededCorridorCount: 0,
  },
];

/** §37.4 mode coverage of the seeded set (12 corridors). */
export const SEEDED_MODE_COVERAGE: Readonly<Record<string, number>> = {
  SEA_CONTAINER: 8, // C3–C8, C10, C11
  RORO: 4,          // C0, C1, C2, C9
  AIR: 0,
  ROAD_CROSS_BORDER: 0,
  RAIL: 0,
  MULTIMODAL: 0,
  REVERSE_THIRD_COUNTRY: 0,
};

const MODE_KEYWORDS: Array<{ mode: StubMode; re: RegExp }> = [
  { mode: "AIR", re: /(^|[-_ ])AIR([-_ ]|$)|AIR[-_]?FREIGHT|AIRPORT|AIR_?CARGO/i },
  { mode: "ROAD_CROSS_BORDER", re: /(^|[-_ ])ROAD([-_ ]|$)|TRUCK|CROSS[-_]?BORDER/i },
  { mode: "RAIL", re: /(^|[-_ ])RAIL([-_ ]|$)|TRAIN/i },
  { mode: "MULTIMODAL", re: /MULTIMODAL|MULTI[-_]?MODE/i },
  { mode: "REVERSE_THIRD_COUNTRY", re: /REVERSE|THIRD[-_]?COUNTRY|IMPORT[-_]?INTO[-_]?EG/i },
];

export function stubForMode(mode: StubMode): CorridorStub | undefined {
  return CORRIDOR_STUBS.find((s) => s.mode === mode);
}

/** Infer the unseeded mode from a free-form corridor request, if any. */
export function inferUnseededMode(requested: string): StubMode | null {
  for (const { mode, re } of MODE_KEYWORDS) {
    if (re.test(requested)) return mode;
  }
  return null;
}

export interface CorridorRefusal {
  ok: false;
  refused: true;
  /** AT-C-03: the refusal names the missing dossier. */
  missingDossier: string;
  detail: string;
  stub: CorridorStub | null;
  /** §37.2/§27.3: how the corridor becomes selectable (evidence path). */
  remedy: string;
}

/**
 * AT-C-03 — a trade on a corridor that is not seeded is refused naming the
 * missing dossier. `requested` is the corridor code or free-form mode /
 * country-pair the trade asked for.
 */
export function missingCorridorRefusal(requested: string): CorridorRefusal {
  const mode = inferUnseededMode(requested);
  const stub = mode ? stubForMode(mode) : undefined;
  if (stub) {
    return {
      ok: false,
      refused: true,
      missingDossier: `${stub.label.replace(" (not seeded)", "")} dossier`,
      detail:
        `No ${stub.mode.replace(/_/g, " ").toLowerCase()} corridor is seeded. ` +
        `A trade on an unseeded corridor is refused (§37.17: stubs are not corridors, carry no codes and cannot be selected by a trade). ` +
        `Needs before it can be seeded: ${stub.needsBeforeSeeded.join("; ")}.`,
      stub,
      remedy:
        "Open a corridor dossier through the §37.2 standard and pass the Section 27.3 readiness gate (14 evidenced items, AT-C-01).",
    };
  }
  return {
    ok: false,
    refused: true,
    missingDossier: `Corridor dossier for "${requested}"`,
    detail:
      `No seeded corridor matches "${requested}". Every corridor a trade may select is a §37.2 dossier at or above POC_SEEDED; ` +
      `reverse and third-country corridors need their own dossiers and no Egyptian special case is hard-coded (§37.17).`,
    stub: null,
    remedy:
      "Open a corridor dossier through the §37.2 standard and pass the Section 27.3 readiness gate (14 evidenced items, AT-C-01).",
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Import-time invariants — stubs can never silently become corridors
// ─────────────────────────────────────────────────────────────────────────────

(function assertStubInvariants(): void {
  if (CORRIDOR_STUBS.length !== 5) {
    throw new Error(`Corridor stub invariant: expected 5 stubs (§37.17), found ${CORRIDOR_STUBS.length}`);
  }
  for (const s of CORRIDOR_STUBS) {
    if (s.corridorCode !== null) {
      throw new Error(`Corridor stub invariant: ${s.stubId} must carry no corridor code (§37.17)`);
    }
    if (s.selectableByTrade !== false) {
      throw new Error(`Corridor stub invariant: ${s.stubId} must never be selectable by a trade (§37.17)`);
    }
    if (s.seededCorridorCount !== 0) {
      throw new Error(`Corridor stub invariant: ${s.stubId} must record zero seeded corridors (§37.4)`);
    }
    if (s.needsBeforeSeeded.length === 0) {
      throw new Error(`Corridor stub invariant: ${s.stubId} must record its needs-before-seeded checklist (§37.17)`);
    }
  }
  // §37.4 coverage table: only sea and RoRo have seeded corridors.
  for (const [mode, count] of Object.entries(SEEDED_MODE_COVERAGE)) {
    const mustBeZero = mode !== "SEA_CONTAINER" && mode !== "RORO";
    if (mustBeZero && count !== 0) {
      throw new Error(`Corridor stub invariant: §37.4 mode ${mode} must have zero seeded corridors`);
    }
  }
})();

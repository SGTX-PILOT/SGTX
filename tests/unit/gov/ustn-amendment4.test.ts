// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — Amendment 4 (Prompt v1.1.1 §0.4): full canonical
// USTN validation. Verifies ISO 3166-1 alpha-2 country enforcement, the
// current/previous-year window, positive sequence, and canonical
// normalization. No DB or provider access required.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect } from "vitest";
import {
  parseUstnV18,
  validateUstnV18,
  normalizeUstn,
} from "@/lib/sgtx/ustn/ustn-v18";

const NOW_YEAR = new Date().getUTCFullYear();
const y = (n: number) => String(n % 100).padStart(2, "0");

describe("Amendment 4 — canonical USTN validation (year window)", () => {
  it("accepts the current year", () => {
    const p = parseUstnV18(`SGTX-EG-${y(NOW_YEAR)}-F3A-1`);
    expect(p).not.toBeNull();
    expect(p!.yearFull).toBe(NOW_YEAR);
  });

  it("accepts the previous year", () => {
    const p = parseUstnV18(`SGTX-EG-${y(NOW_YEAR - 1)}-F3A-2`);
    expect(p).not.toBeNull();
    expect(p!.yearFull).toBe(NOW_YEAR - 1);
  });

  it("rejects a future year", () => {
    expect(parseUstnV18(`SGTX-EG-${y(NOW_YEAR + 1)}-F3A-1`)).toBeNull();
  });

  it("rejects a year older than the previous calendar year", () => {
    expect(parseUstnV18(`SGTX-EG-${y(NOW_YEAR - 2)}-F3A-1`)).toBeNull();
  });

  it("rejects the old open sliding window years (e.g. 99 → 2099)", () => {
    // Regression guard: the pre-Amendment-4 window inferred 99 → 2099.
    expect(parseUstnV18("SGTX-EG-99-F3A-1")).toBeNull();
  });
});

describe("Amendment 4 — ISO 3166-1 alpha-2 country enforcement", () => {
  it("accepts real alpha-2 codes", () => {
    for (const c of ["EG", "VN", "DE", "SA", "US"]) {
      expect(validateUstnV18(`SGTX-${c}-${y(NOW_YEAR)}-F3A-1`)).toBe(true);
    }
  });

  it("rejects a syntactically valid but non-ISO country (ZZ)", () => {
    expect(validateUstnV18(`SGTX-ZZ-${y(NOW_YEAR)}-F3A-1`)).toBe(false);
  });

  it("rejects lowercase-disguised nonsense countries after normalization (xx)", () => {
    expect(validateUstnV18(`sgtx-xx-${y(NOW_YEAR)}-f3a-1`)).toBe(false);
  });
});

describe("Amendment 4 — canonical normalization", () => {
  it("lowercase input is accepted and parsed uppercased", () => {
    const p = parseUstnV18(`sgtx-eg-${y(NOW_YEAR)}-f3a-7`);
    expect(p).not.toBeNull();
    expect(p!.country).toBe("EG");
  });

  it("surrounding whitespace is trimmed", () => {
    expect(validateUstnV18(`  SGTX-EG-${y(NOW_YEAR)}-F3A-1  `)).toBe(true);
  });

  it("accidental double hyphens collapse to single hyphens", () => {
    expect(validateUstnV18(`SGTX--EG---${y(NOW_YEAR)}-F3A-1`)).toBe(true);
  });

  it("normalizeUstn is idempotent", () => {
    const once = normalizeUstn(`  sgtx--eg-${y(NOW_YEAR)}--f3a-1 `);
    expect(normalizeUstn(once)).toBe(once);
  });
});

describe("Amendment 4 — positive sequence", () => {
  it("rejects a zero sequence", () => {
    expect(validateUstnV18(`SGTX-EG-${y(NOW_YEAR)}-F3A-0`)).toBe(false);
  });

  it("accepts a large positive sequence", () => {
    expect(validateUstnV18(`SGTX-EG-${y(NOW_YEAR)}-F3A-999999`)).toBe(true);
  });
});

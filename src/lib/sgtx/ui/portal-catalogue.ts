// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — PORTAL & SURFACE CATALOGUE
// ═══════════════════════════════════════════════════════════════════════════════
// Canonical name + accent color for each of the 12 SGTX role portals and each
// of the 5 cinematic surface modals. Used by the toast-feedback listener so
// every "Opening portal N" / "Opening surface K" toast can name the right
// portal/surface and pick up its brand accent.
//
// Accent colors mirror the existing PORTAL_SHOWCASE table in
// `src/app/_components/cinematic/portals-showcase.tsx` (single source of truth
// for portal branding) and the accent constants baked into each cinematic
// surface file (`air-freight-surface.tsx`, `roro-surface.tsx`, …).
//
// NO blue/indigo as primary: every portal/surface accent was already chosen
// to keep within the SGTX cinematic palette (cyan / emerald / amber / rose /
// violet accents on a `#02040c` background).
// ═══════════════════════════════════════════════════════════════════════════════

export interface CatalogueEntry {
  /** Display name — short, human-readable, shown in the toast description. */
  name: string;
  /** Hex accent color — used to tint the toast icon. */
  accent: string;
}

/**
 * The 12 SGTX role portals — matches the order in PORTAL_SHOWCASE
 * (Buyer=1, Seller=2, LSP=3, SHIP=4, LAB=5, QC=6, CBR=7, FIN-Bank=8,
 *  FIN-PFI=9, GOV=10, ADM=11, MP=12).
 */
export const PORTAL_NAMES: Record<number, CatalogueEntry> = {
  1:  { name: "Buyer Portal",              accent: "#60a5fa" },
  2:  { name: "Seller Portal",             accent: "#a78bfa" },
  3:  { name: "LSP Portal",                accent: "#22d3ee" },
  4:  { name: "Shipping Line Portal",      accent: "#38bdf8" },
  5:  { name: "Laboratory Portal",         accent: "#818cf8" },
  6:  { name: "QC Inspection Portal",      accent: "#2dd4bf" },
  7:  { name: "Customs Broker Portal",     accent: "#fbbf24" },
  8:  { name: "Financier (Bank) Portal",    accent: "#34d399" },
  9:  { name: "Financier (PFI) Portal",    accent: "#fb7185" },
  10: { name: "Government Portal",         accent: "#facc15" },
  11: { name: "Admin Portal",              accent: "#c084fc" },
  12: { name: "Marketplace Partner Portal", accent: "#e879f9" },
};

/**
 * The 5 cinematic surface modals — keyed by the same string `detail`
 * that the Command Palette dispatches via `sgtx:open-surface`.
 *
 * (`'air' | 'roro' | 'multimodal' | 'reverse-trade' | 'canonical'`)
 */
export const SURFACE_NAMES: Record<string, CatalogueEntry> = {
  "air":           { name: "Air Freight Surface",            accent: "#06b6d4" },
  "roro":          { name: "RoRo Portal Surface",             accent: "#f59e0b" },
  "multimodal":    { name: "Multi-Modal Chain Builder",       accent: "#a855f7" },
  "reverse-trade": { name: "Reverse-Trade Lineage Surface",   accent: "#fb7185" },
  "canonical":    { name: "Canonical Architecture Surface",   accent: "#10b981" },
  "providers":     { name: "Provider Network POC Console",    accent: "#22d3ee" },
};

/**
 * Lookup helper — returns the catalogue entry, or a sensible fallback if an
 * unknown id slips through (defensive — never throws, never blocks a toast).
 */
export function getPortalEntry(n: number): CatalogueEntry {
  return PORTAL_NAMES[n] ?? { name: `Portal ${n}`, accent: "#94a3b8" };
}

/**
 * Lookup helper — returns the catalogue entry for a surface kind, or a
 * sensible fallback if an unknown kind slips through.
 */
export function getSurfaceEntry(kind: string): CatalogueEntry {
  return SURFACE_NAMES[kind] ?? { name: kind, accent: "#94a3b8" };
}

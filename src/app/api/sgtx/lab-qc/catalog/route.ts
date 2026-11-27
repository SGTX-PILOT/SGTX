// SGTX — canonical lab-test + QC-inspection price catalog for the trade
// request wizard. GET /api/sgtx/lab-qc/catalog
//
// The wizard previously hardcoded a 5-panel fee table client-side that had
// already drifted from the server's source of truth (the server union has
// 11 lab test types; BRIX/SUGAR_CONTENT were not even valid types). This
// route exposes the server catalog + DEFAULT_*_PRICE_BAND_USD bands so the
// wizard's fee estimates always match the pricing engine.
//
// Product policy preserved: PESTICIDE_RESIDUE is the baseline food-safety
// panel included free with a perishables trade (baselineFree: true) — the
// same policy the trade-request route persists in labTest.parameters.
import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_LAB_TEST_PRICE_BAND_USD, DEFAULT_QC_INSPECTION_PRICE_BAND_USD } from "@/lib/sgtx/lab-qc";
import { logger } from "@/lib/sgtx/logger";

export const dynamic = "force-dynamic";

const LAB_LABELS: Record<string, { label: string; description: string }> = {
  PESTICIDE_RESIDUE: { label: "Pesticide Residue Panel", description: "Baseline food-safety — MRLs per Codex" },
  MICROBIOLOGICAL: { label: "Microbiological Panel", description: "E. coli, Salmonella, Listeria, TPC, Yeast & Mould" },
  HEAVY_METALS: { label: "Heavy Metals Panel", description: "Pb, Cd, As, Hg (ICP-MS)" },
  MYCOTOXIN: { label: "Mycotoxin Panel", description: "Aflatoxin, DON, fumonisin screening" },
  OCHRATOXIN: { label: "Ochratoxin Panel", description: "OTA screening for stored crops" },
  SULPHITE: { label: "Sulphite Residue", description: "SO2 residues (dried fruit & wine)" },
  FUNGICIDE: { label: "Fungicide Panel", description: "Post-harvest treatment residues" },
  NUTRITION: { label: "Nutrition Panel", description: "Proximates, sugars, energy declaration" },
  GMO: { label: "GMO Screening", description: "Screening for GM events" },
  ALLERGEN: { label: "Allergen Panel", description: "Priority allergen screening" },
  AUTHENTICITY: { label: "Authenticity / Origin", description: "Isotope & marker authenticity verification" },
};

const QC_LABELS: Record<string, string> = {
  PRE_SHIPMENT_QC: "Pre-shipment Inspection",
  LOADING_SUPERVISION: "Loading Supervision",
  DESTINATION_QC: "Destination Inspection",
  SAMPLING: "Sampling",
  COLD_CHAIN_AUDIT: "Cold-chain Audit",
};

export async function GET() {
  try {
    const labTests = Object.entries(DEFAULT_LAB_TEST_PRICE_BAND_USD).map(([testType, band]) => {
      const baselineFree = testType === "PESTICIDE_RESIDUE";
      return {
        testType,
        label: LAB_LABELS[testType]?.label ?? testType.replace(/_/g, " "),
        description: LAB_LABELS[testType]?.description ?? "Certified panel analysis",
        band,
        feeUsd: baselineFree ? 0 : band.mid,
        isExtraCost: !baselineFree,
      };
    });
    const qcInspections = Object.entries(DEFAULT_QC_INSPECTION_PRICE_BAND_USD).map(([type, band]) => ({
      type,
      label: QC_LABELS[type] ?? type.replace(/_/g, " "),
      band,
      feeUsd: band.mid,
    }));
    return NextResponse.json({ ok: true, currency: "USD", labTests, qcInspections });
  } catch (e: any) {
    logger.error("[lab-qc/catalog] GET failed", { error: e?.message });
    return NextResponse.json({ ok: false, error: e?.message || "internal error" }, { status: 500 });
  }
}

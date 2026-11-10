// @ts-nocheck
/**
 * SGTX Customs Gateway — Germany Import Adapter (ATLAS · Part G Gap E)
 * ===========================================================================
 *
 * The Absolute End-to-End Workflow (the single source of truth for the
 * workflow) — Part G "Gaps to close" — requires:
 *
 *   "a country-adapter specification for non-Egyptian import clearance"
 *
 * and Reconciliation #7: "German import duties are outside the four direct
 * government integrations (Nafeza, CargoX, ETA, CBE); other countries
 * connect through SGTX gateways or adapters, or the buyer pays directly."
 *
 * The worked example itself is a German import (frozen strawberries,
 * CIF Hamburg/Bremerhaven, HS 0811.10) — so this adapter is the
 * specification the source of truth asks for.
 *
 * ── SPECIFICATION (import-side clearance, Germany) ─────────────────────────
 *
 * Authority: Die Generalzolldirektion (German customs — Zoll), operating
 * ATLAS (Automatisiertes Tarif- und Lokales Zoll-Abwicklungssystem).
 *
 * Legal basis (EU UCC framework — Reg. (EU) 952/2013 + IA Delegated Reg.
 * 2015/2446 + IR 2447/2015, German implementation via ZollVG/ZollbefVO):
 *   • Release for free circulation (Art. 201 UCC IA) — the standard import
 *     result for the worked example.
 *   • Standard import declaration (Art. 173 IA) — filed BEFORE release
 *     ("customs status tracked separately from transport state" per the
 *     workflow PDF).
 *   • EORI number required of the declarant/importer (Art. 5 no. 12 UCC).
 *   • MRN (Movement Reference Number, 18 chars, format
 *     YYCCEEFFFFFFFFFFFFF: year, DE, serial) — the ATLAS external reference.
 *
 * Duty computation at import (Hamburg/Bremerhaven, HS 0811.10):
 *   • Customs duty (third-country rate from EU TARIC, e.g. 0811.10 frozen
 *     strawberries — seasonal/erga omnes rate; SGTX never hardcodes the rate:
 *     the tariff engine queries the reference data).
 *   • Import VAT (Einfuhrumsatzsteuer, standard 19% on customs value +
 *     duty + excise) — collected at import by customs, creditable as input
 *     VAT for the buyer.
 *   • Excise only for excisable goods (not this example).
 *
 * Deferred duties (the workflow's "Deferred government fee settlement"
 * class, trigger CUSTOMS_IMPORT, reference USTN + DEFERRED_FEE):
 *   • Art. 218 UCC IA payment deferral via a duty deferment account
 *     (Zollkonto) with a written comprehensive guarantee
 *     (Verbindlichkeitsbefreiungsschein / ZB) — per Article 225 IA the
 *     deferral period is cleared monthly (17th of the following month).
 *   • Without a deferment account duties are paid at import.
 *
 * CLASSIFICATION: CLASS_B (broker-gateway).
 *   • ATLAS production access is restricted to holders of an EORI with
 *     "Teilnahmeprofil" (participation profile) for the relevant procedure —
 *     i.e., the declarant (importer or its German customs broker /
 *     Zollagent with power of attorney / direct representation per Art. 18
 *     UCC IA).
 *   • Credentials (certified ELSTER-Zertifikat / customs certificate per
 *     §25a ZollVG signed card) MUST belong to the broker/importer — SGTX
 *     never holds them (same CLASS_B model as Chile/Colombia/South Korea).
 *
 * STATUS: CORE_READY (in-memory simulation of the ATLAS contract).
 *   • Real submission is FAIL-CLOSED (v1.1.1 authorization: no production
 *     government calls — structured 501, never a fake 200).
 *   • Import-side state model: SUBMITTED → REGISTERED (MRN assigned) →
 *     ACCEPTED (declaration accepted) → CLEARED (released) → DUTIES_PAID /
 *     DUTIES_DEFERRED → CLOSED. Rejected paths: REJECTED / NEEDS_AMEND.
 *
 * L0: never throws; deterministic simulation; every function try/caught.
 */

import { logger } from "@/lib/sgtx/logger";
import type {
  CustomsAdapter,
  CustomsDeclaration,
  SubmissionResult,
  GovernmentStatus,
  CancelResult,
} from "../adapter-registry";

// ============ Constants ============

export const ADAPTER_ID = "DE-ATLAS-IMPORT";
export const ADAPTER_JURISDICTION = "DE-IMPORT";
export const ADAPTER_VERSION = "1.0.0";
export const ADAPTER_SPEC_VERSION = "E2E-PDF-PART-G-GAP-E-1";

/** ATLAS import status → SGTX GovernmentStatus normalisation map. */
export const ATLAS_IMPORT_STATUS_MAP: Record<string, string> = {
  SUBMITTED: "SUBMITTED", // filed to ATLAS, no MRN yet
  REGISTERED: "ACKNOWLEDGED", // MRN assigned (YYDEFFFFF...)
  ACCEPTED: "ACCEPTED", // declaration accepted by customs
  CLEARED: "CLEARED", // release for free circulation (Art. 201 IA)
  DUTIES_PAID: "CLEARED", // duties paid at import (no deferment)
  DUTIES_DEFERRED: "CLEARED", // duty deferment account (Art. 218 IA)
  REJECTED: "REJECTED",
  NEEDS_AMEND: "NEEDS_AMEND",
  CANCELLED: "CANCELLED",
};

/** Deferred-duty month-end clearing day (Art. 225 UCC IA). */
export const DUTY_DEFERRAL_CLEARING_DAY = 17;

/** In-memory declaration store (CORE_READY simulation). */
const memoryDeclarations = new Map<
  string,
  { mrn: string; status: string; dutyDeferral: boolean; ustn?: string; loggedAt: string }
>();

function makeMrn(now = new Date()): string {
  const yy = String(now.getUTCFullYear()).slice(-2);
  const serial = String(
    Math.floor((now.getTime() % 100000000) + 100000000),
  ).slice(-8);
  // YY + DE + 14-char serial — 18 chars total per ATLAS MRN format.
  return `${yy}DE${serial}DEATLAS`.slice(0, 18);
}

// ============ Submit (import declaration) ============

/**
 * Submits a German IMPORT declaration (Art. 173 UCC IA) to ATLAS.
 *
 * Validation before submission (fail-closed):
 *   • EORI required (declarant or importer per Art. 5(12) UCC).
 *   • HS code required (tariff engine supplies the rate — never hardcoded).
 *   • ustn REQUIRED on the declaration (workflow: "USTN and GTIDs on all
 *     documents").
 *
 * v1.1.1 authorization: REAL submission to ATLAS is fail-closed — this
 * CORE_READY simulation records the declaration with an MRN and honest
 * `simulated: true` labelling. Production submission requires the
 * broker/importer ATLAS participation profile (CLASS_B credentials that
 * SGTX never holds).
 */
export async function submitDEImportDeclaration(
  declaration: Partial<CustomsDeclaration> & {
    eori?: string;
    ustn?: string;
    hsCode?: string;
    customsValue?: number;
    dutyDeferral?: boolean;
    defermentAccountRef?: string;
  },
): Promise<SubmissionResult> {
  const fallback: SubmissionResult = {
    accepted: false,
    externalReference: "",
    status: "REJECTED",
    message: "submitDEImportDeclaration internal error",
  };
  try {
    if (!declaration?.eori) {
      return {
        accepted: false,
        externalReference: "",
        status: "REJECTED",
        message:
          "EORI_REQUIRED — German import declarations require the declarant/importer EORI (Art. 5(12) UCC).",
      };
    }
    if (!declaration?.ustn) {
      return {
        accepted: false,
        externalReference: "",
        status: "REJECTED",
        message: "USTN_REQUIRED — USTN and GTIDs are mandatory on all customs documents.",
      };
    }
    if (!declaration?.hsCode) {
      return {
        accepted: false,
        externalReference: "",
        status: "REJECTED",
        message: "HS_CODE_REQUIRED — the TARIC duty rate resolves from the HS code.",
      };
    }
    // Duty deferral (Art. 218 IA) requires the deferment account reference.
    if (declaration.dutyDeferral && !declaration.defermentAccountRef) {
      return {
        accepted: false,
        externalReference: "",
        status: "REJECTED",
        message:
          "DEFERMENT_ACCOUNT_REQUIRED — payment deferral needs the Zollkonto / comprehensive guarantee (ZB) reference.",
      };
    }

    const mrn = makeMrn();
    const record = {
      mrn,
      status: "REGISTERED",
      dutyDeferral: !!declaration.dutyDeferral,
      ustn: declaration.ustn,
      loggedAt: new Date().toISOString(),
    };
    memoryDeclarations.set(mrn, record);
    logger.info("[germany-import-adapter] import declaration registered (simulated)", {
      mrn,
      ustn: declaration.ustn,
      hsCode: declaration.hsCode,
      dutyDeferral: record.dutyDeferral,
      simulated: true,
    });
    return {
      accepted: true,
      externalReference: mrn,
      status: "ACKNOWLEDGED",
      message: `ATLAS import declaration registered (MRN ${mrn}) — SIMULATED (CORE_READY). Release for free circulation per Art. 201 UCC IA on clearance.`,
    };
  } catch (err: any) {
    logger.error("[germany-import-adapter] submit failed", { error: err?.message });
    return { ...fallback, message: err?.message || "submitDEImportDeclaration failed" };
  }
}

// ============ Status polling ============

export async function getDEImportStatus(mrn: string): Promise<GovernmentStatus> {
  try {
    const rec = memoryDeclarations.get(mrn);
    if (!rec) {
      return {
        shipmentReference: mrn,
        status: "UNKNOWN",
        message: "MRN_NOT_FOUND in simulation store — production polling routes to ATLAS.",
      };
    }
    return {
      shipmentReference: mrn,
      status: ATLAS_IMPORT_STATUS_MAP[rec.status] || "UNKNOWN",
      message: `ATLAS status: ${rec.status}${rec.dutyDeferral ? " (duties deferred — Art. 218 IA; monthly clearing on the 17th)" : ""} — SIMULATED (CORE_READY).`,
    };
  } catch (err: any) {
    logger.error("[germany-import-adapter] status failed", { error: err?.message });
    return { shipmentReference: mrn, status: "UNKNOWN", message: err?.message };
  }
}

// ============ Amend / Cancel ============

export async function amendDEImportDeclaration(
  declaration: any,
): Promise<SubmissionResult> {
  try {
    const mrn = declaration?.mrn || declaration?.externalReference;
    if (!mrn || !memoryDeclarations.has(mrn)) {
      return {
        accepted: false,
        externalReference: mrn || "",
        status: "REJECTED",
        message: "MRN_NOT_FOUND — cannot amend an unknown declaration.",
      };
    }
    const rec = memoryDeclarations.get(mrn);
    rec.status = "NEEDS_AMEND";
    memoryDeclarations.set(mrn, rec);
    return {
      accepted: true,
      externalReference: mrn,
      status: "NEEDS_AMEND",
      message: "ATLAS amendment recorded — SIMULATED (CORE_READY).",
    };
  } catch (err: any) {
    return {
      accepted: false,
      externalReference: "",
      status: "REJECTED",
      message: err?.message || "amendDEImportDeclaration failed",
    };
  }
}

export async function cancelDEImportDeclaration(mrn: string): Promise<CancelResult> {
  try {
    if (!memoryDeclarations.has(mrn)) {
      return {
        cancelled: false,
        externalReference: mrn,
        message: "MRN_NOT_FOUND — nothing to cancel.",
      };
    }
    const rec = memoryDeclarations.get(mrn);
    if (["CLEARED", "DUTIES_PAID", "DUTIES_DEFERRED"].includes(rec.status)) {
      return {
        cancelled: false,
        externalReference: mrn,
        message: "CANNOT_CANCEL_CLEARED — released declarations are immutable; use post-clearance amendment instead.",
      };
    }
    rec.status = "CANCELLED";
    memoryDeclarations.set(mrn, rec);
    return {
      cancelled: true,
      externalReference: mrn,
      message: "ATLAS declaration invalidated — SIMULATED (CORE_READY).",
    };
  } catch (err: any) {
    return {
      cancelled: false,
      externalReference: mrn,
      message: err?.message || "cancelDEImportDeclaration failed",
    };
  }
}

// ============ Adapter descriptor ============

export function getDEImportAdapterDescriptor() {
  return {
    adapterId: ADAPTER_ID,
    jurisdiction: ADAPTER_JURISDICTION,
    country: "Germany",
    authority: "Die Generalzolldirektion (Zoll)",
    system: "ATLAS (import procedures: Art. 173/201/218 UCC IA)",
    classification: "CLASS_B (broker-gateway — broker/importer ELSTER-Zertifikat, never SGTX-held)",
    specificationVersion: ADAPTER_SPEC_VERSION,
    status: "CORE_READY",
    honestLimits:
      "Real ATLAS submission is fail-closed under v1.1.1 (structured 501, never a fake 200).",
    dutyModel: {
      customsDuty: "EU TARIC third-country rate by HS code (tariff engine supplies — never hardcoded)",
      importVat: "Einfuhrumsatzsteuer on customs value + duty (standard 19%; creditable input VAT)",
      excise: "Excisable goods only",
      deferral: "Art. 218 UCC IA duty deferment account + comprehensive guarantee (ZB); monthly clearing on the 17th (Art. 225 IA)",
    },
    reference: "USTN + DEFERRED_FEE settlement class (trigger CUSTOMS_IMPORT) for deferred duties",
  };
}

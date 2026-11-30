// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — TPIF JURISDICTION ORCHESTRATOR
// ═══════════════════════════════════════════════════════════════════════════════
// The jurisdiction-driven planning engine. Given a trade (origin, destination,
// transport mode, optional financing + viewer role), it walks the canonical
// G0→G7 cross-portal workflow chain and — for EVERY step — decides:
//
//   1. WHICH JURISDICTION GOVERNS the step (export / import / carrier /
//      financing jurisdiction, resolved by the Jurisdiction Fabric principle
//      "the strictest rule wins"),
//   2. WHO EXECUTES it (which of the 12 portals),
//   3. WHICH PROVIDER IS SELECTED and WHY (mandatory scheme, appointed body,
//      MLETR recognition, coverage) — or whether the step runs on a
//      platform-native engine, or manually under Simple Mode.
//
// The output is an OrchestrationPlan: an ordered list of steps, each carrying
// its jurisdiction reasoning and the exact provider adapter operations the POC
// runner will simulate. The SAME plan shape will drive production integration
// (adapter bodies swap from simulated to live fetch 1:1).
// ═══════════════════════════════════════════════════════════════════════════════

import { WORKFLOW_CHAIN } from "@/lib/sgtx/cross-portal-workflow";
import { TECH_PROVIDERS, getProvider, type TechProvider } from "./registry";

// ─── Types ───────────────────────────────────────────────────────────────────

export type TransportMode = "SEA_FCL" | "SEA_LCL" | "AIR" | "LAND" | "RAIL" | "MULTIMODAL";

export interface PlanInput {
  origin: string;         // ISO alpha-2 (exporter jurisdiction)
  destination: string;    // ISO alpha-2 (importer jurisdiction)
  mode: TransportMode;
  financing?: boolean;    // LC / bank-financed trade?
  viewerRole?: string;    // which portal user is asking (12 portals)
  commodity?: string;
}

export type ExecutionMode =
  | "PROVIDER_POC"       // external technology provider (simulated adapter)
  | "PLATFORM_NATIVE"    // SGTX engine (governor, tariff, sanctions, settlement…)
  | "SIMPLE_MODE_MANUAL";// manual execution with automated step transitions

export interface PlannedOp {
  op: string;            // adapter op key, e.g. "cargox.submitNafeza"
  summary: string;
  args?: unknown[];      // runtime args (op-specific: ACID number, doc id…)
}

export interface OrchestrationStep {
  seq: number;
  gate: string;                    // G0…G7 (canonical chain gate)
  stepId: string;                  // canonical chain step id
  title: string;
  portal: string;                  // executing portal key
  portalName: string;              // human-readable portal name
  /** Which jurisdiction governs this step + the legal reasoning. */
  jurisdiction: {
    code: string;                  // ISO alpha-2 or "INTL" (carrier regime)
    basis: string;                 // why this jurisdiction governs
  };
  execution: {
    mode: ExecutionMode;
    providerKey?: string;          // when PROVIDER_POC
    providerName?: string;
    reason: string;                // jurisdiction-driven selection reasoning
  };
  ops: PlannedOp[];                // adapter ops to simulate (PROVIDER_POC)
}

export interface OrchestrationPlan {
  input: PlanInput;
  steps: OrchestrationStep[];
  providersEngaged: string[];      // provider keys used
  jurisdictionsConsidered: string[];
  notes: string[];
}

// ─── Jurisdiction knowledge base ─────────────────────────────────────────────

interface ImportRegime {
  country: string;
  scheme: string;
  authority: string;
  /** Mandatory advance-document channel — provider keys. */
  documentChannel: string[];       // provider keys appointed for doc lodging
  /** Appointed inspection bodies for the destination PSI regime. */
  inspectionBodies: string[];      // provider keys
  note: string;
}

const IMPORT_REGIMES: ImportRegime[] = [
  {
    country: "EG",
    scheme: "NAFEZA ACID + GOEIC",
    authority: "Egyptian Customs (NAFEZA) / GOEIC",
    documentChannel: ["cargox"],
    inspectionBodies: ["sgs", "intertek", "cotecna", "bureau-veritas"],
    note: "Advance Cargo Information Declaration is mandatory: documents must be lodged via the appointed BDT channel (CargoX) BEFORE loading; GOEIC-appointed bodies perform conformity inspection.",
  },
  {
    country: "KE",
    scheme: "KEBS PVoC",
    authority: "Kenya Bureau of Standards",
    documentChannel: [],
    inspectionBodies: ["sgs", "intertek", "bureau-veritas"],
    note: "Pre-Export Verification of Conformity certificate is mandatory before shipment; KEBS-appointed bodies issue the CoC at origin.",
  },
  {
    country: "SA",
    scheme: "SASO Saber",
    authority: "Saudi Standards, Metrology and Quality Organization",
    documentChannel: [],
    inspectionBodies: ["bureau-veritas", "intertek", "sgs"],
    note: "Saber platform requires a Product Certificate of Conformity (PCoC) plus a Shipment CoC (SCoC) from an appointed body.",
  },
  {
    country: "IQ",
    scheme: "COSQC COI",
    authority: "Central Organization for Standardization and Quality Control (Iraq)",
    documentChannel: [],
    inspectionBodies: ["sgs", "intertek", "bureau-veritas"],
    note: "Certificate of Inspection mandatory for regulated goods before loading.",
  },
  {
    country: "KW",
    scheme: "KUCAS",
    authority: "Kuwait Public Authority for Industry",
    documentChannel: [],
    inspectionBodies: ["bureau-veritas", "intertek"],
    note: "Kuwait Conformity Assurance Scheme — technical inspection + conformity certificate.",
  },
  {
    country: "NG",
    scheme: "SONCAP",
    authority: "Standards Organisation of Nigeria",
    documentChannel: [],
    inspectionBodies: ["intertek", "sgs", "bureau-veritas"],
    note: "SONCAP conformity assessment with Product Certificate + Certificate of Conformity.",
  },
  {
    country: "TZ",
    scheme: "PVoC (TBS)",
    authority: "Tanzania Bureau of Standards",
    documentChannel: [],
    inspectionBodies: ["sgs", "intertek"],
    note: "Mandatory PVoC for regulated imports.",
  },
  {
    // COO/CTO audit (v21.4.1): Cotecna is a genuinely appointed conformity body in
    // Senegal (Ministry of Commerce import-verification programme) — adding the
    // regime makes the full 16-adapter registry demonstrable in POC runs.
    country: "SN",
    scheme: "CAEI (Certificat de Contrôle et d'Assurance des Importations)",
    authority: "Senegal Ministry of Commerce (DCE)",
    documentChannel: [],
    inspectionBodies: ["cotecna", "sgs", "bureau-veritas"],
    note: "Mandatory pre-shipment verification (CAEI) for regulated imports; Cotecna is an appointed inspection body in the Senegal programme.",
  },
];

function regimeFor(country: string): ImportRegime | undefined {
  return IMPORT_REGIMES.find((r) => r.country === country.toUpperCase());
}

// eBL selection by corridor + financing posture.
function selectEblProvider(input: PlanInput): { provider: TechProvider; reason: string } | null {
  const dest = input.destination.toUpperCase();
  const origin = input.origin.toUpperCase();

  // 1. Egypt import → the appointed BDT channel is legally mandatory.
  if (dest === "EG") {
    return {
      provider: getProvider("cargox")!,
      reason: `Destination ${dest} — NAFEZA ACID regime makes CargoX BDT the appointed document channel (Customs Law 207/2020). No legal alternative for ACID lodging.`,
    };
  }
  // 2. Bank-financed trade with LC presentation → bank-grade ETR network.
  if (input.financing) {
    return {
      provider: getProvider("bolero")!,
      reason: "Financed trade with documentary presentation — Bolero ETR offers the UCP 600/URBPO ruleset financing banks require for title pledge.",
    };
  }
  // 3. Singapore corridor (origin or destination) → MLETR-first framework.
  if (origin === "SG" || dest === "SG") {
    return {
      provider: getProvider("tradetrust")!,
      reason: `${origin === "SG" ? "Origin" : "Destination"} Singapore — ETA 2010 s.8B (MLETR) makes TradeTrust wrapped documents fully admissible; national stack preference.`,
    };
  }
  // 4. Bulk/agri cargo → bulk eBL specialist.
  if ((input.commodity ?? "").match(/grain|wheat|corn|soy|bulk|ore|crude|sugar/i)) {
    return {
      provider: getProvider("essdocs")!,
      reason: "Bulk commodity cargo — CargoDocs supports co-mingled cargo and partial discharge that parcel eBLs cannot express.",
    };
  }
  // 5. Mediterranean/MENA corridor where WaveBL carrier adoption is strongest.
  if (["GR", "TR", "IT", "ES", "IL"].includes(origin) && ["EG", "TR", "GR", "IT"].includes(dest)) {
    return {
      provider: getProvider("wavebl")!,
      reason: "Mediterranean corridor — highest carrier eBL adoption density on the WaveBL network (MSC/ZIM lanes).",
    };
  }
  // 6. Default: jurisdiction-neutral digital original.
  return {
    provider: getProvider("enigio")!,
    reason: "No corridor-mandatory platform — trace:original selected as the jurisdiction-neutral digital original (MLETR-aligned, offline-verifiable, no vendor lock-in).",
  };
}

// Trucking selection by coverage.
function selectTruckingProvider(country: string): { provider: TechProvider; reason: string } | null {
  const c = country.toUpperCase();
  const trella = getProvider("trella")!;
  const trucknet = getProvider("trucknet")!;
  if (trella.jurisdictions.includes(c)) {
    return { provider: trella, reason: `${c} covered by Trella's verified-carrier marketplace (instant booking, GPS, ePOD).` };
  }
  if (trucknet.jurisdictions.includes(c)) {
    return { provider: trucknet, reason: `${c} covered by Trucknet's cross-border road network.` };
  }
  return null; // → Simple Mode manual trucking via LSP portal
}

// Lab selection by coverage.
function selectLabProvider(country: string): { provider: TechProvider; reason: string } | null {
  const c = country.toUpperCase();
  const eurofins = getProvider("eurofins")!;
  const merieux = getProvider("merieux")!;
  if (eurofins.jurisdictions.includes(c)) {
    return { provider: eurofins, reason: `${c} served by Eurofins' ISO 17025 network — full MRL/microbiology panels with structured eCertificates.` };
  }
  if (merieux.jurisdictions.includes(c)) {
    return { provider: merieux, reason: `${c} served by Mérieux NutriSciences food-safety laboratories.` };
  }
  return null;
}

// Inspection body selection from the destination regime appointment list.
function selectInspectionProvider(dest: string): { provider: TechProvider; reason: string; regime: ImportRegime } | null {
  const regime = regimeFor(dest);
  if (!regime) return null;
  // First appointed body for determinism in the POC.
  const key = regime.inspectionBodies[0];
  const provider = getProvider(key);
  if (!provider) return null;
  return {
    provider,
    reason: `Destination ${dest} runs the ${regime.scheme} regime — ${provider.name} is an appointed body (${regime.authority}).`,
    regime,
  };
}

// Tracking selection by mode.
function selectTrackingProvider(mode: TransportMode): { provider: TechProvider; reason: string } {
  if (mode === "SEA_FCL" || mode === "SEA_LCL") {
    return {
      provider: getProvider("vizion")!,
      reason: `Ocean ${mode === "SEA_FCL" ? "FCL" : "LCL"} — Vizion tracks by B/L number with terminal gate events, feeding the SGTX event spine.`,
    };
  }
  return {
    provider: getProvider("project44")!,
    reason: `${mode} mode — project44 unifies ${mode.toLowerCase()} milestone events across carriers with predictive ETA.`,
  };
}

// ─── Portal naming (the 12 portals) ──────────────────────────────────────────

const PORTAL_NAMES: Record<string, string> = {
  "trader-buyer": "Buyer Portal (1)",
  "trader-seller": "Seller Portal (2)",
  lsp: "LSP Portal (3)",
  ship: "Shipping Line Portal (4)",
  lab: "Laboratory Portal (5)",
  qc: "QC Inspection Portal (6)",
  cbr: "Customs Broker Portal (7)",
  bank: "Financier (Bank) Portal (8)",
  gov: "Government Portal (10)",
  admin: "Admin Portal (11)",
};

// ─── The planner ─────────────────────────────────────────────────────────────

export function planOrchestration(input: PlanInput): OrchestrationPlan {
  const steps: OrchestrationStep[] = [];
  const notes: string[] = [];
  const providersEngaged = new Set<string>();
  let seq = 0;

  const dest = input.destination.toUpperCase();
  const origin = input.origin.toUpperCase();
  const regime = regimeFor(dest);
  const ebl = selectEblProvider(input);
  const inspection = selectInspectionProvider(dest);
  const lab = selectLabProvider(origin);
  const originTrucking = selectTruckingProvider(origin);
  const destTrucking = selectTruckingProvider(dest);
  const tracking = selectTrackingProvider(input.mode);

  if (!regime) {
    notes.push(
      `Destination ${dest} has no mandatory PSI/advance-cargo regime in the registry — inspection runs as platform-native QC (QC Portal 6) and customs via the platform customs engine.`,
    );
  } else {
    notes.push(`Destination ${dest} regime resolved: ${regime.scheme} (${regime.authority}). ${regime.note}`);
  }

  const push = (s: Omit<OrchestrationStep, "seq">) => {
    steps.push({ ...s, seq: ++seq });
  };

  // Walk the canonical chain and specialise each step.
  for (const chainStep of WORKFLOW_CHAIN) {
    const base = {
      gate: chainStep.gate,
      stepId: chainStep.id,
      title: chainStep.label,
      portal: chainStep.portal,
      portalName: PORTAL_NAMES[chainStep.portal] ?? chainStep.portal,
    };

    switch (chainStep.id) {
      case "G0_REQUEST":
        push({
          ...base,
          jurisdiction: { code: dest, basis: `Buyer's jurisdiction (${dest}) governs the purchase contract and product standards demanded.` },
          execution: { mode: "PLATFORM_NATIVE", reason: "Trade request captured by SGTX Trade Request engine with jurisdiction-aware doc-rules v2." },
          ops: [],
        });
        break;

      case "G1_RESPONSE":
        push({
          ...base,
          jurisdiction: { code: origin, basis: `Seller's jurisdiction (${origin}) governs export licensing and origin declarations.` },
          execution: { mode: "PLATFORM_NATIVE", reason: "Seller quote + acceptance flow through the Governor's contract gates (OPA policies)." },
          ops: [],
        });
        break;

      case "G2_CONTRACT":
        push({
          ...base,
          jurisdiction: {
            code: `${origin}/${dest}`,
            basis: "Strictest-rule resolution between seller and buyer jurisdictions (Jurisdiction Fabric, precedence tier 1).",
          },
          execution: { mode: "PLATFORM_NATIVE", reason: "Contract lock hashes terms onto the TradeEvent spine; sanctions + FX-control gates re-verified." },
          ops: [],
        });
        break;

      case "G2B_FINANCING":
        if (!input.financing) {
          push({
            ...base,
            jurisdiction: { code: dest, basis: "Financing gate is optional for this trade." },
            execution: { mode: "SIMPLE_MODE_MANUAL", reason: "No financing requested — gate SKIPPED (recorded as explicit skip marker on the event spine)." },
            ops: [],
          });
        } else {
          const provider = getProvider("bolero")!;
          providersEngaged.add("bolero");
          push({
            ...base,
            jurisdiction: { code: dest, basis: `Financing bank's jurisdiction (${dest}) governs the security instrument; UCP 600 presentation rules apply.` },
            execution: {
              mode: "PROVIDER_POC",
              providerKey: "bolero",
              providerName: provider.name,
              reason: "Bank requires an electronic title record it can hold a lien over — Bolero ETR pledge model (UK Electronic Trade Documents Act 2023).",
            },
            ops: [{ op: "bolero.createEtr", summary: "Create electronic title record for the financed cargo" }],
          });
        }
        break;

      case "G3_LOGISTICS": {
        const ops: PlannedOp[] = [];
        const subNotes: string[] = [];
        let providerKey: string | undefined;
        let providerName: string | undefined;
        let reason = "";
        let mode: ExecutionMode = "PLATFORM_NATIVE";

        // Trucking (pre-carriage) — origin coverage decides.
        if (originTrucking) {
          providersEngaged.add(originTrucking.provider.key);
          ops.push({ op: "trella.postLoad", summary: `Publish pre-carriage load (${originTrucking.provider.name} marketplace)`, args: ["PRE_CARRIAGE"] });
          ops.push({ op: "trella.assignDriver", summary: "Carrier assigned + GPS live" });
          subNotes.push(`Pre-carriage trucking via ${originTrucking.provider.name}: ${originTrucking.reason}`);
        } else {
          subNotes.push(`Pre-carriage trucking: no marketplace coverage in ${origin} — LSP Portal (3) dispatches manually under Simple Mode.`);
        }

        // eBL issuance.
        if (ebl) {
          providersEngaged.add(ebl.provider.key);
          const eblOp = EBL_ISSUANCE_OP[ebl.provider.key];
          if (eblOp) ops.push({ op: eblOp, summary: `Issue ${ebl.provider.name} electronic bill of lading` });
          subNotes.push(`eBL: ${ebl.reason}`);
          providerKey = ebl.provider.key;
          providerName = ebl.provider.name;
          reason = ebl.reason;
          mode = "PROVIDER_POC";
        }

        // Egypt ACID: document lodging MUST happen before loading.
        if (regime && regime.documentChannel.includes("cargox")) {
          providersEngaged.add("cargox");
          ops.push({ op: "cargox.uploadBdt", summary: "Lodge export documents via CargoX BDT for ACID", args: [`ACID-${suffix5()}`] });
          ops.push({ op: "cargox.submitNafeza", summary: "Submit to NAFEZA ACID — registration before vessel loading" });
          subNotes.push("ACID pre-lodging enforced: Egypt Customs Law 207/2020 requires registration before loading.");
        }

        push({
          ...base,
          jurisdiction: {
            code: "INTL",
            basis: "Carrier regime governs the transport document (Hague-Visby / Hague Rules); port-state laws apply at both ends.",
          },
          execution: {
            mode,
            providerKey,
            providerName,
            reason: subNotes.join(" · ") || "Platform logistics engine assigns transport + booking.",
          },
          ops,
        });
        for (const n of subNotes) if (!notes.includes(n)) notes.push(n);
        break;
      }

      case "G4_LAB": {
        if (lab) {
          providersEngaged.add(lab.provider.key);
          push({
            ...base,
            jurisdiction: { code: origin, basis: `Testing performed at origin (${origin}) under the importing country's MRL/microbiological limits (strictest-rule).` },
            execution: {
              mode: "PROVIDER_POC",
              providerKey: lab.provider.key,
              providerName: lab.provider.name,
              reason: lab.reason,
            },
            ops: [
              { op: "eurofins.createOrder", summary: `Register sample with ${lab.provider.name} (pesticide multi-residue panel)`, args: ["Pesticide multi-residue 600+"] },
              { op: "eurofins.issueCoa", summary: "Signed eCertificate of Analysis returned to SGTX" },
            ],
          });
        } else {
          push({
            ...base,
            jurisdiction: { code: origin, basis: `Testing at origin (${origin}).` },
            execution: { mode: "SIMPLE_MODE_MANUAL", reason: `No external lab network coverage in ${origin} — Laboratory Portal (5) runs testing and uploads the certificate manually (Simple Mode).` },
            ops: [],
          });
        }
        break;
      }

      case "G4B_QC": {
        if (inspection) {
          providersEngaged.add(inspection.provider.key);
          push({
            ...base,
            jurisdiction: { code: dest, basis: `Destination conformity regime governs inspection: ${inspection.regime.scheme} (${inspection.regime.authority}).` },
            execution: {
              mode: "PROVIDER_POC",
              providerKey: inspection.provider.key,
              providerName: inspection.provider.name,
              reason: inspection.reason,
            },
            ops: [
              { op: INSPECTION_BOOK_OP[inspection.provider.key] ?? "sgs.bookInspection", summary: `Book ${inspection.provider.name} inspection under ${inspection.regime.scheme}`, args: [inspection.regime.scheme] },
              { op: INSPECTION_CERT_OP[inspection.provider.key] ?? "sgs.issueCoc", summary: "Certificate of Conformity issued + attached to the trade" },
            ],
          });
        } else {
          push({
            ...base,
            jurisdiction: { code: dest, basis: `Destination ${dest} has no appointed-body PSI regime.` },
            execution: { mode: "SIMPLE_MODE_MANUAL", reason: "Third-party QC performed via the QC Inspection Portal (6) with manual report upload (Simple Mode)." },
            ops: [],
          });
        }
        break;
      }

      case "G4_CUSTOMS": {
        const ops: PlannedOp[] = [];
        const subNotes: string[] = [];
        let providerKey: string | undefined;
        let providerName: string | undefined;

        if (regime?.documentChannel.includes("cargox")) {
          providersEngaged.add("cargox");
          ops.push({ op: "cargox.submitNafeza", summary: "ACID registration confirmed at declaration time (documents already lodged at G3)" });
          subNotes.push("Customs declaration rides the ACID registration completed pre-loading — broker validates rather than re-files.");
          providerKey = "cargox";
          providerName = getProvider("cargox")!.name;
        }

        push({
          ...base,
          jurisdiction: { code: dest, basis: `Import declaration is governed by the customs law of ${dest}${regime ? ` (${regime.scheme})` : ""}.` },
          execution: {
            mode: providerKey ? "PROVIDER_POC" : "PLATFORM_NATIVE",
            providerKey,
            providerName,
            reason: subNotes.join(" · ") || `SGTX customs engine files via the ${dest} government adapter (Customs Gateway); broker reviews + releases.`,
          },
          ops,
        });
        for (const n of subNotes) if (!notes.includes(n)) notes.push(n);
        break;
      }

      case "G5_EXECUTION": {
        providersEngaged.add(tracking.provider.key);
        const ops: PlannedOp[] = [];
        if (input.mode === "SEA_FCL" || input.mode === "SEA_LCL") {
          ops.push({ op: "vizion.subscribeBl", summary: `Subscribe B/L to ${tracking.provider.name} milestone events`, args: [`SGTXBL${suffix5()}`] });
        } else {
          ops.push({ op: "project44.subscribe", summary: `Subscribe shipment to ${tracking.provider.name} (${input.mode})`, args: [input.mode] });
        }
        push({
          ...base,
          jurisdiction: { code: "INTL", basis: "Carriage of goods by the governing transport convention (Hague-Visby / CMR / COTIF-CIM / Montreal by mode)." },
          execution: {
            mode: "PROVIDER_POC",
            providerKey: tracking.provider.key,
            providerName: tracking.provider.name,
            reason: tracking.reason,
          },
          ops,
        });
        break;
      }

      case "G6_CLEARANCE": {
        const ops: PlannedOp[] = [];
        const subNotes: string[] = [];
        let providerKey: string | undefined;
        let providerName: string | undefined;

        // eBL surrender at destination.
        if (ebl) {
          const surrenderOp = EBL_SURRENDER_OP[ebl.provider.key];
          if (surrenderOp) ops.push({ op: surrenderOp, summary: `Surrender ${ebl.provider.name} eBL for cargo release` });
          subNotes.push(`Title surrender via ${ebl.provider.name} — telex-release equivalent under MLETR possession rules.`);
          providerKey = ebl.provider.key;
          providerName = ebl.provider.name;
        }
        // Bolero pledge release if financed.
        if (input.financing) {
          ops.push({ op: "bolero.pledgeToBank", summary: "Title pledged to financing bank until settlement completes" });
          subNotes.push("Bolero ETR lien held by the financing bank until payment is settled.");
        }
        // Last-mile trucking.
        if (destTrucking) {
          providersEngaged.add(destTrucking.provider.key);
          ops.push({ op: "trella.postLoad", summary: `Publish last-mile load (${destTrucking.provider.name})`, args: ["LAST_MILE"] });
          ops.push({ op: "trella.assignDriver", summary: "Carrier assigned + GPS live" });
          subNotes.push(`Last-mile trucking via ${destTrucking.provider.name}: ${destTrucking.reason}`);
        } else {
          subNotes.push(`Last-mile trucking: no marketplace coverage in ${dest} — LSP dispatches manually under Simple Mode.`);
        }

        push({
          ...base,
          jurisdiction: { code: dest, basis: `Release is an act of the ${dest} customs administration; payment settles under the settlement-router's banking-law rules.` },
          execution: {
            mode: ops.length ? "PROVIDER_POC" : "PLATFORM_NATIVE",
            providerKey,
            providerName,
            reason: subNotes.join(" · ") || "SGTX settlement router executes ISO 20022 payment on customs release.",
          },
          ops,
        });
        for (const n of subNotes) if (!notes.includes(n)) notes.push(n);
        break;
      }

      case "G7_DELIVERY": {
        const ops: PlannedOp[] = [];
        const subNotes: string[] = [];
        let providerKey: string | undefined;
        let providerName: string | undefined;

        if (destTrucking) {
          providersEngaged.add(destTrucking.provider.key);
          ops.push({ op: "trella.deliverPod", summary: `Digital proof of delivery (${destTrucking.provider.name} ePOD: photo + signature + GPS)` });
          subNotes.push(`Delivery evidence: ${destTrucking.provider.name} ePOD attached to the trade record.`);
          providerKey = destTrucking.provider.key;
          providerName = destTrucking.provider.name;
        }

        push({
          ...base,
          jurisdiction: { code: dest, basis: `Delivery acceptance governed by the buyer's law (${dest}) under the agreed Incoterm.` },
          execution: {
            mode: ops.length ? "PROVIDER_POC" : "PLATFORM_NATIVE",
            providerKey,
            providerName,
            reason: subNotes.join(" · ") || "Buyer confirms POD in the Buyer Portal; trade closes on the event spine with reconciliation.",
          },
          ops,
        });
        for (const n of subNotes) if (!notes.includes(n)) notes.push(n);
        break;
      }

      default:
        push({
          ...base,
          jurisdiction: { code: `${origin}/${dest}`, basis: "Cross-jurisdiction step." },
          execution: { mode: "PLATFORM_NATIVE", reason: chainStep.action },
          ops: [],
        });
    }
  }

  return {
    input,
    steps,
    providersEngaged: [...providersEngaged],
    jurisdictionsConsidered: [origin, dest],
    notes,
  };
}

// ─── Op tables (provider → canonical op keys) ────────────────────────────────

const EBL_ISSUANCE_OP: Record<string, string> = {
  tradetrust: "tradetrust.wrapDocument",
  enigio: "enigio.createOriginal",
  cargox: "cargox.issueEbl",
  bolero: "bolero.createEtr",
  wavebl: "wavebl.importCarrierEbl",
  essdocs: "essdocs.issueBulkEbl",
};

const EBL_SURRENDER_OP: Record<string, string> = {
  tradetrust: "tradetrust.surrender",
  cargox: "cargox.surrenderEbl",
  wavebl: "wavebl.surrender",
  enigio: "enigio.transfer",
  essdocs: "essdocs.issueBulkEbl",
  bolero: "bolero.pledgeToBank",
};

const INSPECTION_BOOK_OP: Record<string, string> = {
  sgs: "sgs.bookInspection",
  "bureau-veritas": "bureau-veritas.openSaberRequest",
  intertek: "intertek.bookJob",
  cotecna: "cotecna.bookInspection",
};

const INSPECTION_CERT_OP: Record<string, string> = {
  sgs: "sgs.issueCoc",
  "bureau-veritas": "bureau-veritas.issueSaberCert",
  intertek: "intertek.issueCoC",
  cotecna: "cotecna.issueReport",
};

function suffix5(): string {
  return Math.floor(Math.random() * 90000 + 10000).toString();
}

// ─── Canned scenarios — all 6 transport modes, jurisdiction diversity ─────────

export interface PocScenario {
  key: string;
  title: string;
  origin: string;
  destination: string;
  mode: TransportMode;
  financing: boolean;
  commodity: string;
  viewerRole: string;      // the portal user running the POC
  story: string;           // one-line corridor story
}

export const POC_SCENARIOS: PocScenario[] = [
  {
    key: "EG-CITRUS-SEA-FCL",
    title: "Spain citrus → Egypt (Sea FCL)",
    origin: "ES",
    destination: "EG",
    mode: "SEA_FCL",
    financing: true,
    commodity: "Fresh oranges (citrus), reefer container",
    viewerRole: "cbr",
    story: "Valencia oranges to Alexandria under an LC — CargoX ACID lodging, Eurofins MRL testing, GOEIC inspection, Trella both ends.",
  },
  {
    key: "SG-RUBBER-SEA-FCL",
    title: "Singapore rubber → Germany (Sea FCL)",
    origin: "SG",
    destination: "DE",
    mode: "SEA_FCL",
    financing: false,
    commodity: "Natural rubber TSR-20",
    viewerRole: "trader-seller",
    story: "MLETR-first corridor: TradeTrust wrapped eBL sails to Hamburg; Eurofins tests at origin; Vizion tracks the B/L.",
  },
  {
    key: "KE-AVOCADO-AIR",
    title: "Kenya avocado → Saudi Arabia (Air)",
    origin: "KE",
    destination: "SA",
    mode: "AIR",
    financing: false,
    commodity: "Hass avocado, 5-tonne airfreight consignment",
    viewerRole: "qc",
    story: "Nairobi to Riyadh — Saber SCoC (Bureau Veritas) required at destination, Trucknet pre-carriage in Kenya, project44 air milestones, Trella last-mile in Riyadh.",
  },
  {
    key: "SA-PETROCHEM-LAND",
    title: "Saudi petrochem → Jordan (Land)",
    origin: "SA",
    destination: "JO",
    mode: "LAND",
    financing: false,
    commodity: "Polypropylene granules, 6 road tankers",
    viewerRole: "lsp",
    story: "Jubail to Amman overland — Trella KSA pre-carriage, Trucknet Jordan last-mile, CMR transport document. No PSI regime at destination (JO): platform QC inspectors handle conformity manually.",
  },
  {
    key: "DE-MACHINERY-RAIL",
    title: "Germany machinery → China (Rail)",
    origin: "DE",
    destination: "CN",
    mode: "RAIL",
    financing: true,
    commodity: "CNC machining centre, 3 platforms",
    viewerRole: "bank",
    story: "Duisburg to Chongqing on the New Silk Road — Bolero ETR pledged to the bank, project44 rail visibility.",
  },
  {
    key: "VN-ELECTRONICS-MULTIMODAL",
    title: "Vietnam electronics → US (Multimodal)",
    origin: "VN",
    destination: "US",
    mode: "MULTIMODAL",
    financing: false,
    commodity: "Consumer electronics, 4x40HC",
    viewerRole: "trader-buyer",
    story: "Haiphong sea + LA rail + road legs — Enigio neutral eBL, project44 multimodal unification, LSP manual last mile.",
  },
  {
    key: "TR-GRAIN-LCL",
    title: "Turkey grain → Egypt (Sea LCL)",
    origin: "TR",
    destination: "EG",
    mode: "SEA_LCL",
    financing: false,
    commodity: "Organic durum wheat, LCL consolidation",
    viewerRole: "gov",
    story: "Mersin to Damietta LCL — essDOCS bulk grain eBL, CargoX ACID mandatory, Cotecna GOEIC inspection.",
  },
];

export function getScenario(key: string): PocScenario | undefined {
  return POC_SCENARIOS.find((s) => s.key === key);
}

// ─── Coverage matrix (for the UI) ────────────────────────────────────────────

export interface CoverageCell {
  country: string;
  scheme: string | null;           // mandatory regime (if any)
  ebl: string[];                   // provider names
  inspection: string[];
  lab: string[];
  trucking: string[];
  tracking: string[];
}

export const COVERAGE_COUNTRIES = [
  "EG", "SA", "AE", "KE", "SG", "DE", "ES", "TR", "GB", "US", "IQ", "KW", "NG", "TZ", "JO", "VN", "CN", "PK", "IL", "CH",
];

export function coverageMatrix(): CoverageCell[] {
  return COVERAGE_COUNTRIES.map((country) => {
    const regime = regimeFor(country);
    const inCountry = (p: TechProvider) => p.jurisdictions.includes(country);
    return {
      country,
      scheme: regime?.scheme ?? null,
      ebl: TECH_PROVIDERS.filter((p) => p.category === "EBL" && inCountry(p)).map((p) => p.name),
      inspection: TECH_PROVIDERS.filter((p) => p.category === "INSPECTION" && inCountry(p)).map((p) => p.name),
      lab: TECH_PROVIDERS.filter((p) => p.category === "LAB" && inCountry(p)).map((p) => p.name),
      trucking: TECH_PROVIDERS.filter((p) => p.category === "TRUCKING" && inCountry(p)).map((p) => p.name),
      tracking: TECH_PROVIDERS.filter((p) => p.category === "TRACKING" && inCountry(p)).map((p) => p.name),
    };
  });
}

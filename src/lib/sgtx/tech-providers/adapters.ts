// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — TPIF POC ADAPTERS (SIMULATED PROVIDER APIs)
// ═══════════════════════════════════════════════════════════════════════════════
// Faithful SIMULATIONS of each provider's real API contract. These adapters
// exist so the full end-to-end orchestration is demonstrable TODAY — every
// call produces the same request shape, response shape and artifact format the
// production integration will produce. When real credentials arrive, each
// adapter body is replaced 1:1 with a live fetch — the orchestrator, the UI
// and the evidence store do not change.
//
// SIMULATION RULES (POC discipline):
//   • Deterministic-ish IDs: provider-prefixed + run-scoped random suffix.
//   • Realistic latency CLASSES are reported (e.g. 850 ms) but not actually
//     slept — the POC runner applies its own pacing so the UI can animate.
//   • Cryptographic-looking hashes are generated with SHA-256 of the payload
//     + nonce — verifiable shape, no fake claims of a real blockchain.
//   • Every simulated response carries `"simulated": true` so evidence
//     artifacts can never be mistaken for production documents.
// ═══════════════════════════════════════════════════════════════════════════════

import { createHash, randomBytes } from "crypto";
import { getProvider, type TechProvider } from "./registry";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AdapterCall {
  /** e.g. "cargox.bdt.submitNafeza" */
  op: string;
  /** The provider's documented endpoint for this operation. */
  verb: string;
  path: string;
  request: Record<string, unknown>;
  response: Record<string, unknown>;
  artifact?: PocArtifact;
  latencyMs: number;   // the latency CLASS this call belongs to
  at: string;          // ISO timestamp
}

export interface PocArtifact {
  kind: string;          // "EBL" | "COC" | "COA" | "POD" | "TRACKING_SUB" | …
  label: string;
  ref: string;           // provider artifact ID (eBL number, cert number…)
  hash?: string;         // sha256 — content integrity proof
  extra?: Record<string, unknown>;
  simulated: true;
}

export interface AdapterResult {
  ok: boolean;
  call: AdapterCall;
  error?: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function sha256(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

function suffix(n = 6): string {
  return randomBytes(n).toString("hex").toUpperCase().slice(0, n);
}

function nowIso(): string {
  return new Date().toISOString();
}

function providerBase(key: string): string {
  const p = getProvider(key);
  return p?.integration.sandbox ?? `https://api.poc.${key}.sgtx.dev/v1 (simulated)`;
}

/** Build the canonical simulated call envelope. */
function mkCall(
  providerKey: string,
  op: string,
  verb: string,
  path: string,
  request: Record<string, unknown>,
  response: Record<string, unknown>,
  artifact: PocArtifact | undefined,
  latencyMs: number,
): AdapterResult {
  const provider = getProvider(providerKey);
  const call: AdapterCall = {
    op: `${providerKey}.${op}`,
    verb,
    path,
    request: { ...request, __provider: provider?.name ?? providerKey, __base: providerBase(providerKey) },
    response: { ...response, simulated: true },
    artifact,
    latencyMs,
    at: nowIso(),
  };
  return { ok: true, call };
}

// ─── Adapter implementations per provider ────────────────────────────────────
// Each adapter exposes operations used by the orchestrator. Signature:
//   (ctx: { runId: string; trade: { ustn: string; commodity: string; … } }) => AdapterResult

export type AdapterCtx = {
  runId: string;
  ustn: string;
  commodity: string;
  origin: string;
  destination: string;
  mode: string;
};

// — TradeTrust (OpenAttestation wrapped documents) —
export const tradetrustAdapter = {
  wrapDocument(ctx: AdapterCtx): AdapterResult {
    const docId = `TT-WD-${suffix(8)}`;
    const merkleRoot = sha256(`${ctx.runId}:tradetrust:merkle`);
    return mkCall(
      "tradetrust", "wrapDocument", "POST", "/documents/wrap",
      { ustn: ctx.ustn, documentType: "BILL_OF_LADING", issuerDid: `did:ethr:0x${suffix(20).toLowerCase()}` },
      { documentId: docId, merkleRoot, tokenRegistry: `0x${suffix(20).toLowerCase()}`, wrapped: true },
      {
        kind: "EBL", label: "TradeTrust wrapped eBL", ref: docId, hash: merkleRoot,
        extra: { standard: "OpenAttestation v4", tokenRegistry: "Ethereum Sepolia (simulated)" },
        simulated: true,
      }, 720,
    );
  },
  transferTitle(ctx: AdapterCtx, docId: string, toHolder: string): AdapterResult {
    const txHash = `0x${sha256(`${ctx.runId}:tt:transfer:${docId}`).slice(0, 40)}`;
    return mkCall(
      "tradetrust", "transferTitle", "POST", `/documents/${docId}/transfer`,
      { holder: toHolder, proof: "holder-of-key" },
      { transferred: true, transactionHash: txHash, beneficiaryHolder: toHolder },
      undefined, 540,
    );
  },
  surrender(ctx: AdapterCtx, docId: string): AdapterResult {
    return mkCall(
      "tradetrust", "surrender", "POST", `/documents/${docId}/surrender`,
      { toCarrier: true },
      { surrendered: true, telexReleaseEquivalent: true },
      undefined, 380,
    );
  },
};

// — Enigio trace:original —
export const enigioAdapter = {
  createOriginal(ctx: AdapterCtx): AdapterResult {
    const anchorId = `EN-TO-${suffix(8)}`;
    const anchorHash = sha256(`${ctx.runId}:enigio:${anchorId}`);
    return mkCall(
      "enigio", "createOriginal", "POST", "/originals",
      { ustn: ctx.ustn, documentType: "BILL_OF_LADING", format: "trace:original JSON + PDF/A-3" },
      { anchorId, anchorHash, blockchainAnchor: { chain: "Public chain anchor (simulated)", txId: `0x${sha256(anchorHash).slice(0, 32)}` } },
      {
        kind: "EBL", label: "Enigio trace:original eBL", ref: anchorId, hash: anchorHash,
        extra: { offlineVerifiable: true, centralRegistry: false },
        simulated: true,
      }, 610,
    );
  },
  transfer(ctx: AdapterCtx, anchorId: string, toHolder: string): AdapterResult {
    return mkCall(
      "enigio", "transfer", "POST", `/originals/${anchorId}/transfer`,
      { newHolder: toHolder },
      { transferred: true, possessionChainLength: 3 },
      undefined, 460,
    );
  },
};

// — CargoX Ultra (BDT + NAFEZA) —
export const cargoxAdapter = {
  uploadBdt(ctx: AdapterCtx, acidNumber: string): AdapterResult {
    const docId = `BDT-${suffix(8)}`;
    const notarisationHash = sha256(`${ctx.runId}:cargox:${docId}`);
    return mkCall(
      "cargox", "uploadBdt", "POST", "/bdt/documents",
      { acid: acidNumber, ustn: ctx.ustn, documentType: "COMMERCIAL_INVOICE+PACKING_LIST+BL" },
      { documentId: docId, notarisedOnEthereum: true, notarisationHash, walletVerified: true },
      {
        kind: "BDT", label: "CargoX BDT document set", ref: docId, hash: notarisationHash,
        extra: { acid: acidNumber, chain: "Ethereum mainnet notarisation (simulated)" },
        simulated: true,
      }, 890,
    );
  },
  submitNafeza(ctx: AdapterCtx, docId: string, acidNumber: string): AdapterResult {
    const acceptanceRef = `NAFEZA-${suffix(8)}`;
    return mkCall(
      "cargox", "submitNafeza", "POST", `/bdt/documents/${docId}/submit/nafeza`,
      { acid: acidNumber, documentId: docId },
      { accepted: true, acceptanceRef, status: "REGISTERED_WITH_ACID" },
      {
        kind: "CUSTOMS_REG", label: "NAFEZA ACID registration", ref: acceptanceRef,
        extra: { acid: acidNumber, documentId: docId },
        simulated: true,
      }, 1040,
    );
  },
  issueEbl(ctx: AdapterCtx): AdapterResult {
    const eblNo = `CXL-eBL-${suffix(8)}`;
    return mkCall(
      "cargox", "issueEbl", "POST", `/ebl`,
      { ustn: ctx.ustn, issuer: "carrier (via CargoX)" },
      { eblNumber: eblNo, blockchainTx: `0x${sha256(ctx.runId + eblNo).slice(0, 40)}` },
      {
        kind: "EBL", label: "CargoX eBL", ref: eblNo, hash: sha256(eblNo),
        simulated: true,
      }, 950,
    );
  },
  surrenderEbl(ctx: AdapterCtx, eblNo: string): AdapterResult {
    return mkCall(
      "cargox", "surrenderEbl", "POST", `/ebl/${eblNo}/surrender`,
      { port: ctx.destination },
      { surrendered: true, nafezaReleaseLinked: true, bdtStatus: "SURRENDERED" },
      undefined, 480,
    );
  },
};

// — Bolero (ETR) —
export const boleroAdapter = {
  createEtr(ctx: AdapterCtx): AdapterResult {
    const etrId = `BOL-ETR-${suffix(8)}`;
    return mkCall(
      "bolero", "createEtr", "POST", "/etr",
      { ustn: ctx.ustn, ruleset: "UCP600-compatible" },
      { etrId, status: "ISSUED", lienStatus: "NONE" },
      {
        kind: "EBL", label: "Bolero electronic title record", ref: etrId, hash: sha256(etrId),
        extra: { bankPresentationReady: true },
        simulated: true,
      }, 680,
    );
  },
  pledgeToBank(ctx: AdapterCtx, etrId: string): AdapterResult {
    return mkCall(
      "bolero", "pledgeToBank", "POST", `/etr/${etrId}/transfer`,
      { toRole: "FINANCING_BANK", mode: "PLEDGE" },
      { pledged: true, lienStatus: "PLEDGED_TO_BANK" },
      undefined, 500,
    );
  },
};

// — WaveBL —
export const waveblAdapter = {
  importCarrierEbl(ctx: AdapterCtx): AdapterResult {
    const eblNo = `WBL-${suffix(8)}`;
    return mkCall(
      "wavebl", "importCarrierEbl", "POST", "/ebl/import",
      { ustn: ctx.ustn, carrier: "participating carrier (simulated)" },
      { eblNumber: eblNo, distributed: true, peers: 3 },
      {
        kind: "EBL", label: "WaveBL carrier eBL", ref: eblNo, hash: sha256(eblNo),
        simulated: true,
      }, 590,
    );
  },
  surrender(ctx: AdapterCtx, eblNo: string): AdapterResult {
    return mkCall(
      "wavebl", "surrender", "POST", `/ebl/${eblNo}/surrender`,
      { port: ctx.destination },
      { surrendered: true, releaseCode: suffix(4) },
      undefined, 420,
    );
  },
};

// — essDOCS CargoDocs —
export const essdocsAdapter = {
  issueBulkEbl(ctx: AdapterCtx): AdapterResult {
    const docId = `EDX-${suffix(8)}`;
    return mkCall(
      "essdocs", "issueBulkEbl", "POST", "/cargodocs",
      { ustn: ctx.ustn, cargo: ctx.commodity, bulk: true },
      { documentId: docId, partialDischargeSupported: true },
      {
        kind: "EBL", label: "CargoDocs bulk eBL", ref: docId, hash: sha256(docId),
        simulated: true,
      }, 760,
    );
  },
};

// — SGS —
export const sgsAdapter = {
  bookInspection(ctx: AdapterCtx, scheme: string): AdapterResult {
    const jobId = `SGS-JOB-${suffix(8)}`;
    return mkCall(
      "sgs", "bookInspection", "POST", "/inspections",
      { ustn: ctx.ustn, scheme, location: ctx.origin, commodity: ctx.commodity },
      { jobId, status: "SCHEDULED", inspectorOffice: `${ctx.origin}-PSI-01` },
      undefined, 620,
    );
  },
  issueCoc(ctx: AdapterCtx, jobId: string): AdapterResult {
    const certId = `SGS-CoC-${suffix(8)}`;
    return mkCall(
      "sgs", "issueCoc", "GET", `/certificates/${certId}`,
      { jobId },
      { certificateId: certId, result: "CONFORMING", signedPdf: `${certId}.pdf (simulated)` },
      {
        kind: "COC", label: "SGS Certificate of Conformity", ref: certId, hash: sha256(certId),
        extra: { scheme: "PVoC/PSI (simulated result: conforming)" },
        simulated: true,
      }, 940,
    );
  },
};

// — Bureau Veritas —
export const bureauVeritasAdapter = {
  openSaberRequest(ctx: AdapterCtx): AdapterResult {
    const reqId = `BV-SBR-${suffix(8)}`;
    return mkCall(
      "bureau-veritas", "openSaberRequest", "POST", "/certification-requests",
      { ustn: ctx.ustn, scheme: "SASO Saber", destination: ctx.destination },
      { requestId: reqId, status: "IN_REVIEW", saberPlatformRef: `SBR-${suffix(6)}` },
      undefined, 700,
    );
  },
  issueSaberCert(ctx: AdapterCtx, reqId: string): AdapterResult {
    const certId = `BV-PCoC-${suffix(8)}`;
    return mkCall(
      "bureau-veritas", "issueSaberCert", "GET", `/certificates/${certId}`,
      { requestId: reqId },
      { certificateId: certId, certificateType: "PCoC", saberStatus: "APPROVED" },
      {
        kind: "COC", label: "Bureau Veritas Saber PCoC", ref: certId, hash: sha256(certId),
        extra: { platform: "Saber (simulated)" },
        simulated: true,
      }, 880,
    );
  },
};

// — Intertek —
export const intertekAdapter = {
  bookJob(ctx: AdapterCtx): AdapterResult {
    const jobId = `ITK-JOB-${suffix(8)}`;
    return mkCall(
      "intertek", "bookJob", "POST", "/jobs",
      { ustn: ctx.ustn, service: "PSI/CoC", destination: ctx.destination },
      { jobId, status: "CONFIRMED" },
      undefined, 580,
    );
  },
  issueCoC(ctx: AdapterCtx, jobId: string): AdapterResult {
    const certId = `ITK-CoC-${suffix(8)}`;
    return mkCall(
      "intertek", "issueCoC", "GET", `/jobs/${jobId}/result`,
      {},
      { certificateId: certId, result: "PASS" },
      {
        kind: "COC", label: "Intertek Certificate of Conformity", ref: certId, hash: sha256(certId),
        simulated: true,
      }, 810,
    );
  },
};

// — Cotecna —
export const cotecnaAdapter = {
  bookInspection(ctx: AdapterCtx): AdapterResult {
    const jobId = `CTN-JOB-${suffix(8)}`;
    return mkCall(
      "cotecna", "bookInspection", "POST", "/inspections",
      { ustn: ctx.ustn, cargo: ctx.commodity, supervision: "LOADING" },
      { jobId, status: "SCHEDULED" },
      undefined, 640,
    );
  },
  issueReport(ctx: AdapterCtx, jobId: string): AdapterResult {
    const reportId = `CTN-RPT-${suffix(8)}`;
    return mkCall(
      "cotecna", "issueReport", "GET", `/inspections/${jobId}/report`,
      {},
      { reportId, quality: "SATISFACTORY", sealing: "CONTAINER_SEALED" },
      {
        kind: "INSPECTION_REPORT", label: "Cotecna inspection report", ref: reportId, hash: sha256(reportId),
        simulated: true,
      }, 900,
    );
  },
};

// — Eurofins —
export const eurofinsAdapter = {
  createOrder(ctx: AdapterCtx, panel: string): AdapterResult {
    const orderId = `EUF-ORD-${suffix(8)}`;
    return mkCall(
      "eurofins", "createOrder", "POST", "/orders",
      { ustn: ctx.ustn, panel, sampleMatrix: ctx.commodity },
      { orderId, status: "SAMPLE_REGISTERED", lab: `${ctx.origin}-LAB-01` },
      undefined, 560,
    );
  },
  issueCoa(ctx: AdapterCtx, orderId: string): AdapterResult {
    const coaId = `EUF-CoA-${suffix(8)}`;
    return mkCall(
      "eurofins", "issueCoa", "GET", `/orders/${orderId}/certificate`,
      {},
      { certificateId: coaId, verdict: "COMPLIANT", mrlBreaches: 0, signedJson: true },
      {
        kind: "COA", label: "Eurofins Certificate of Analysis", ref: coaId, hash: sha256(coaId),
        extra: { panel: "Pesticide multi-residue 600+ (simulated compliant)" },
        simulated: true,
      }, 1120,
    );
  },
};

// — Mérieux —
export const merieuxAdapter = {
  registerAnalysis(ctx: AdapterCtx): AdapterResult {
    const anId = `MXN-AN-${suffix(8)}`;
    return mkCall(
      "merieux", "registerAnalysis", "POST", "/analyses",
      { ustn: ctx.ustn, scope: "food-safety microbiology" },
      { analysisId: anId, status: "REGISTERED" },
      undefined, 540,
    );
  },
  issueCoa(ctx: AdapterCtx, anId: string): AdapterResult {
    const coaId = `MXN-CoA-${suffix(8)}`;
    return mkCall(
      "merieux", "issueCoa", "GET", `/analyses/${anId}/result`,
      {},
      { certificateId: coaId, verdict: "COMPLIANT" },
      {
        kind: "COA", label: "Mérieux NutriSciences CoA", ref: coaId, hash: sha256(coaId),
        simulated: true,
      }, 980,
    );
  },
};

// — Trella —
export const trellaAdapter = {
  postLoad(ctx: AdapterCtx, leg: "PRE_CARRIAGE" | "LAST_MILE"): AdapterResult {
    const loadId = `TRL-LOAD-${suffix(8)}`;
    return mkCall(
      "trella", "postLoad", "POST", "/loads",
      { ustn: ctx.ustn, leg, origin: leg === "PRE_CARRIAGE" ? ctx.origin : ctx.destination, destination: leg === "PRE_CARRIAGE" ? "Port terminal" : "Consignee warehouse", cargo: ctx.commodity },
      { loadId, status: "PUBLISHED", marketplaceTimeoutSec: 300 },
      undefined, 480,
    );
  },
  assignDriver(ctx: AdapterCtx, loadId: string): AdapterResult {
    const driver = `TRELLA-CARRIER-${suffix(4)}`;
    return mkCall(
      "trella", "assignDriver", "GET", `/loads/${loadId}`,
      {},
      { loadId, status: "ASSIGNED", carrierId: driver, truckPlate: `${suffix(3)}-${suffix(4)}`, gpsEnabled: true },
      undefined, 620,
    );
  },
  deliverPod(ctx: AdapterCtx, loadId: string): AdapterResult {
    const podId = `TRL-POD-${suffix(8)}`;
    return mkCall(
      "trella", "deliverPod", "POST", `/loads/${loadId}/pod`,
      {},
      { podId, delivered: true, photoProof: true, signature: true },
      {
        kind: "POD", label: "Trella digital proof of delivery", ref: podId, hash: sha256(podId),
        extra: { gps: "verified at delivery (simulated)", photo: true, signature: true },
        simulated: true,
      }, 520,
    );
  },
};

// — Trucknet —
export const trucknetAdapter = {
  bookShipment(ctx: AdapterCtx): AdapterResult {
    const shipId = `TN-SHP-${suffix(8)}`;
    return mkCall(
      "trucknet", "bookShipment", "POST", "/shipments",
      { ustn: ctx.ustn, corridor: `${ctx.origin} → ${ctx.destination}`, bonded: true },
      { shipmentId: shipId, status: "BOOKED" },
      undefined, 580,
    );
  },
};

// — project44 —
export const project44Adapter = {
  subscribe(ctx: AdapterCtx, mode: string): AdapterResult {
    const subId = `P44-SUB-${suffix(8)}`;
    return mkCall(
      "project44", "subscribe", "POST", "/tracking/containers",
      { ustn: ctx.ustn, mode, webhookTarget: "https://sgtx.vercel.app/api/v1/release/webhook (simulated)" },
      { subscriptionId: subId, carriersConnected: 250, predictiveEta: true },
      {
        kind: "TRACKING_SUB", label: "project44 milestone subscription", ref: subId,
        extra: { mode, webhook: "SGTX event spine" },
        simulated: true,
      }, 450,
    );
  },
};

// — Vizion —
export const vizionAdapter = {
  subscribeBl(ctx: AdapterCtx, blNumber: string): AdapterResult {
    const subId = `VZN-SUB-${suffix(8)}`;
    return mkCall(
      "vizion", "subscribeBl", "POST", "/subscribe/bl",
      { blNumber, ustn: ctx.ustn },
      { subscriptionId: subId, status: "ACTIVE", firstEventExpectedSec: 900 },
      {
        kind: "TRACKING_SUB", label: "Vizion B/L tracking subscription", ref: subId,
        extra: { blNumber },
        simulated: true,
      }, 430,
    );
  },
};

// ─── Dispatch: op key → adapter function ─────────────────────────────────────
// The orchestrator references ops by their canonical "provider.op" key; this
// dispatcher resolves them. Keeping it explicit (no reflection) means every
// simulated op is reviewable in one place.

type OpHandler = (ctx: AdapterCtx, ...args: unknown[]) => AdapterResult;

export const ADAPTER_OPS: Record<string, OpHandler> = {
  "tradetrust.wrapDocument": (ctx) => tradetrustAdapter.wrapDocument(ctx),
  "tradetrust.transferTitle": (ctx, docId, to) => tradetrustAdapter.transferTitle(ctx, String(docId), String(to)),
  "tradetrust.surrender": (ctx, docId) => tradetrustAdapter.surrender(ctx, String(docId)),
  "enigio.createOriginal": (ctx) => enigioAdapter.createOriginal(ctx),
  "enigio.transfer": (ctx, anchorId, to) => enigioAdapter.transfer(ctx, String(anchorId), String(to)),
  "cargox.uploadBdt": (ctx, acid) => cargoxAdapter.uploadBdt(ctx, String(acid)),
  "cargox.submitNafeza": (ctx, docId, acid) => cargoxAdapter.submitNafeza(ctx, String(docId), String(acid)),
  "cargox.issueEbl": (ctx) => cargoxAdapter.issueEbl(ctx),
  "cargox.surrenderEbl": (ctx, eblNo) => cargoxAdapter.surrenderEbl(ctx, String(eblNo)),
  "bolero.createEtr": (ctx) => boleroAdapter.createEtr(ctx),
  "bolero.pledgeToBank": (ctx, etrId) => boleroAdapter.pledgeToBank(ctx, String(etrId)),
  "wavebl.importCarrierEbl": (ctx) => waveblAdapter.importCarrierEbl(ctx),
  "wavebl.surrender": (ctx, eblNo) => waveblAdapter.surrender(ctx, String(eblNo)),
  "essdocs.issueBulkEbl": (ctx) => essdocsAdapter.issueBulkEbl(ctx),
  "sgs.bookInspection": (ctx, scheme) => sgsAdapter.bookInspection(ctx, String(scheme)),
  "sgs.issueCoc": (ctx, jobId) => sgsAdapter.issueCoc(ctx, String(jobId)),
  "bureau-veritas.openSaberRequest": (ctx) => bureauVeritasAdapter.openSaberRequest(ctx),
  "bureau-veritas.issueSaberCert": (ctx, reqId) => bureauVeritasAdapter.issueSaberCert(ctx, String(reqId)),
  "intertek.bookJob": (ctx) => intertekAdapter.bookJob(ctx),
  "intertek.issueCoC": (ctx, jobId) => intertekAdapter.issueCoC(ctx, String(jobId)),
  "cotecna.bookInspection": (ctx) => cotecnaAdapter.bookInspection(ctx),
  "cotecna.issueReport": (ctx, jobId) => cotecnaAdapter.issueReport(ctx, String(jobId)),
  "eurofins.createOrder": (ctx, panel) => eurofinsAdapter.createOrder(ctx, String(panel)),
  "eurofins.issueCoa": (ctx, orderId) => eurofinsAdapter.issueCoa(ctx, String(orderId)),
  "merieux.registerAnalysis": (ctx) => merieuxAdapter.registerAnalysis(ctx),
  "merieux.issueCoa": (ctx, anId) => merieuxAdapter.issueCoa(ctx, String(anId)),
  "trella.postLoad": (ctx, leg) => trellaAdapter.postLoad(ctx, leg as "PRE_CARRIAGE" | "LAST_MILE"),
  "trella.assignDriver": (ctx, loadId) => trellaAdapter.assignDriver(ctx, String(loadId)),
  "trella.deliverPod": (ctx, loadId) => trellaAdapter.deliverPod(ctx, String(loadId)),
  "trucknet.bookShipment": (ctx) => trucknetAdapter.bookShipment(ctx),
  "project44.subscribe": (ctx, mode) => project44Adapter.subscribe(ctx, String(mode)),
  "vizion.subscribeBl": (ctx, bl) => vizionAdapter.subscribeBl(ctx, String(bl)),
};

export function adapterOpExists(op: string): boolean {
  return op in ADAPTER_OPS;
}

// SGTX Part 7 — Government Integration Orchestration
// Nafeza (Customs SAD + certificates), CargoX (ACI), ETA (e-Invoice),
// CBE (payment via PSPs), Direct Bank Settlement (non-custodial),
// idempotency keys, retry policies, reconciliation files (MT940, ISO 20022 camt.053).

import { db } from "@/lib/db";
import crypto from "crypto";

// ============ 7.9: Idempotency Key Generation ============
export function generateIdempotencyKey(requestBody: object): string {
  // CORRECTED (H-03.6, 7 Nov 2026): JCS canonicalisation (RFC 8785 approximation)
  // with sorted keys. The previous derivation appended a UTC-second timestamp,
  // which made retries >1s apart produce NEW keys and defeated dedupe. The key
  // is now stable across retries, restarts and concurrency. It is an SGTX-internal
  // journal key — NOT a claim that CargoX honors an X-Idempotency-Key header.
  const canonical = JSON.stringify(requestBody, Object.keys(requestBody).sort());
  return crypto.createHash("sha256").update(canonical).digest("hex");
}

// ============ 7.7: Retry Policy ============
export const RETRY_POLICIES: Record<string, { maxRetries: number; backoff: number[]; fallback: string }> = {
  ETA: { maxRetries: 3, backoff: [1000, 2000, 4000], fallback: "Generate PDF for manual submission" },
  CARGOX: { maxRetries: 3, backoff: [1000, 2000, 4000], fallback: "Manual ACID creation via web portal" },
  NAFEZA_DECLARATION: { maxRetries: 3, backoff: [1000, 2000, 4000], fallback: "Download pre-filled PDF" },
  NAFEZA_CERTIFICATE: { maxRetries: 3, backoff: [1000, 2000, 4000], fallback: "Notify lab to re-submit" },
  BANK_SETTLEMENT: { maxRetries: 3, backoff: [5000, 10000, 20000], fallback: "Finance team reviews bank statement" },
};

// ============ Connector Log Helper ============
export async function logConnectorCall(input: {
  apiName: string;
  endpoint: string;
  ustn?: string;
  requestBody: any;
  idempotencyKey: string;
}): Promise<string> {
  const logId = `LOG-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
  await db.integrationConnectorLog.create({
    data: {
      logId, apiName: input.apiName, endpoint: input.endpoint,
      ustn: input.ustn || null, idempotencyKey: input.idempotencyKey,
      requestBody: JSON.stringify(input.requestBody).slice(0, 2000),
      status: "PENDING",
    },
  });
  return logId;
}

export async function updateConnectorLog(logId: string, update: {
  responseBody?: any;
  statusCode?: number;
  status: string;
  errorMessage?: string;
  retryScheduledAt?: Date;
}): Promise<void> {
  await db.integrationConnectorLog.update({
    where: { logId },
    data: {
      responseBody: update.responseBody ? JSON.stringify(update.responseBody).slice(0, 2000) : undefined,
      statusCode: update.statusCode,
      status: update.status,
      errorMessage: update.errorMessage,
      retryScheduledAt: update.retryScheduledAt,
      attemptCount: { increment: 1 },
    },
  });
}

// ============ 7.2: Nafeza Client (Customs SAD + Certificates) ============
export async function submitNafezaDeclaration(input: {
  ustn: string;
  traderGtid: string;
  brokerGtid?: string;
  acid: string;
  invoiceNumber: string;
  invoiceValue: number;
  etaUuid: string;
  goods: { hsCode: string; description: string; netWeightKg: number; grossWeightKg: number; containerNumber: string; packages: number }[];
  certificateRequests: { type: string; refLabReport?: string }[];
  transport: { incoterm: string; portOfLoading: string; portOfDischarge: string; vesselName: string };
}): Promise<{ ok: true; declarationId: string; certificateRequests: any[] } | { ok: false; reason: string; fallback: string }> {
  const requestBody = {
    declaration_type: "EXPORT",
    trader_gtid: input.traderGtid,
    broker_gtid: input.brokerGtid,
    ustn: input.ustn,
    acid: input.acid,
    invoice: { number: input.invoiceNumber, value: input.invoiceValue, currency: "USD", eta_uuid: input.etaUuid },
    goods: input.goods.map(g => ({ hs_code: g.hsCode, description: g.description, net_weight_kg: g.netWeightKg, gross_weight_kg: g.grossWeightKg, container_number: g.containerNumber, packages: g.packages, package_type: "CARTON" })),
    certificate_requests: input.certificateRequests,
    transport: input.transport,
  };

  // CORRECTED (C-04, 7 Nov 2026): the previous body simulated an accepted
  // NAFEZA declaration on an unverified endpoint (`POST /api/v2/declaration`)
  // and fabricated declaration IDs + certificate request IDs. SGTX holds no
  // official NAFEZA API contract, authorization or credentials; NAFEZA remains
  // the authoritative government system for its processes. This function now
  // fails closed with a truthful reason — the blueprint's proposed direct
  // NAFEZA SAD endpoint remains an UNVERIFIED interface (Addendum v1.0 §5).
  void generateIdempotencyKey;
  void logConnectorCall;
  void requestBody;
  return {
    ok: false,
    reason:
      "BLOCKED: direct NAFEZA declaration submission is not implemented. SGTX holds no official " +
      "NAFEZA API contract, authorization or credentials, and must not fabricate declaration " +
      "acceptance. The Egyptian importer reviews/co-signs ACI documents and submits the import " +
      "declaration in NAFEZA (external process).",
    fallback: "Import declaration is submitted by the Egyptian importer in NAFEZA; SGTX surfaces this as an external task.",
  } as { ok: false; reason: string; fallback: string };
}

export async function requestNafezaCertificate(input: {
  declarationId: string;
  type: string; // PHYTOSANITARY | HEALTH | CERTIFICATE_OF_ORIGIN | EUR1
  labReportRef: string;
  ustn: string;
}): Promise<{ ok: true; certificateId: string; downloadUrl: string } | { ok: false; reason: string }> {
  // CORRECTED (C-04, 7 Nov 2026): fabricated certificate IDs and download URLs
  // on an unverified endpoint are removed. Fails closed with a truthful reason.
  return {
    ok: false,
    reason:
      "BLOCKED: NAFEZA certificate issuance is not implemented (no official NAFEZA API contract, " +
      "authorization or credentials). SGTX must not fabricate government certificates or download URLs.",
  } as { ok: false; reason: string };
}

export async function certifyNafezaDeclaration(input: {
  declarationId: string;
  brokerGtid: string;
  ustn: string;
}): Promise<{ ok: true; certifiedAt: string } | { ok: false; reason: string }> {
  // CORRECTED (C-04, 7 Nov 2026): the simulated broker-certified NAFEZA
  // declaration on an unverified endpoint is removed. Fails closed.
  return {
    ok: false,
    reason:
      "BLOCKED: NAFEZA declaration certification is not implemented (no official NAFEZA API contract, " +
      "authorization or credentials). SGTX must not fabricate government certification outcomes.",
  } as { ok: false; reason: string };
}

// ============ 7.3: CargoX Client (ACI) ============
export async function submitCargoXShipment(input: {
  ustn: string;
  shipperTaxId: string;
  shipperName: string;
  shipperCountry: string;
  consigneeTaxId: string;
  consigneeName: string;
  consigneeCountry: string;
  goodsValue: number;
  containerNumbers: string[];
}): Promise<{ ok: true; acid: string; blockchainSeal: string } | { ok: false; reason: string; fallback: string }> {
  const requestBody = {
    external_reference: input.ustn,
    shipper: { tax_id: input.shipperTaxId, name: input.shipperName, country: input.shipperCountry },
    consignee: { tax_id: input.consigneeTaxId, name: input.consigneeName, country: input.consigneeCountry },
    goods_value: { amount: input.goodsValue, currency: "USD" },
    container_numbers: input.containerNumbers,
  };

  // CORRECTED (C-02, 7 Nov 2026): the previous body simulated `POST
  // /v3/shipments` with HMAC-SHA256 + API-key auth, FABRICATED an ACID
  // (`ACIYYYYMMDD-NNNN` — NAFEZA issues ACIDs, never SGTX) and a blockchain
  // seal. That endpoint model is RETIRED per the controlled Addendum v1.0:
  // the documented Egypt ACI envelope endpoint is
  // POST /api/v3/integrations/envelope-egypt-aci/ with OAuth Bearer +
  // multipart (implemented, gated behind SGTX_CARGOX_ACI_MODE, in
  // src/lib/sgtx/gov/cargox-client.ts). This legacy entry point fails closed.
  void requestBody;
  return {
    ok: false,
    reason:
      "BLOCKED: the legacy CargoX shipment endpoint model (POST /v3/shipments, HMAC) is retired. " +
      "The documented Egypt ACI envelope-creation endpoint is POST /api/v3/integrations/envelope-egypt-aci/ " +
      "(OAuth Bearer + multipart). Use the gated client at src/lib/sgtx/gov/cargox-client.ts. " +
      "Live calls remain BLOCKED until CargoX app approval, credentials, scopes and sandbox arrangements are confirmed.",
    fallback: "Prepare ACI documents; create the envelope via the gated Egypt ACI client once authorized.",
  } as { ok: false; reason: string; fallback: string };
}

// ============ 7.4: ETA Client (e-Invoice) ============
export async function submitEtaInvoice(input: {
  ustn: string;
  invoiceXml: string;
  invoiceNumber: string;
}): Promise<{ ok: true; uuid: string; qrCode: string } | { ok: false; simulated?: boolean; reason: string; fallback: string }> {
  const requestBody = { invoice_number: input.invoiceNumber, ustn: input.ustn };
  const idempotencyKey = generateIdempotencyKey(requestBody);
  const logId = await logConnectorCall({ apiName: "ETA", endpoint: "POST /einvoice/v1/documents", ustn: input.ustn, requestBody, idempotencyKey });

  try {
    // Simulate ETA API (mTLS with seller's e-Seal)
    const uuid = crypto.randomUUID();
    const qrCode = "iVBORw0KGgoAAAANSUhEUgAA" + crypto.randomBytes(16).toString("base64").slice(0, 32) + "...";

    // PHASE 1 TRUTHFULNESS (2026-12-05): this stub performs NO ETA API call.
    // It previously logged SUCCESS and returned ok:true, which the gateway
    // surfaced as GOVERNMENT_ACCEPTED — a fabricated authoritative decision.
    await updateConnectorLog(logId, { responseBody: { uuid, qrCode: qrCode.slice(0, 30) + "...", status: "SIMULATED" }, statusCode: 200, status: "SIMULATED" });

    return { ok: false, simulated: true, reason: "ETA submission is SIMULATED — no ETA credentials or e-Seal are configured; nothing was transmitted", fallback: "Submit via the official ETA portal" };
  } catch (e: any) {
    await updateConnectorLog(logId, { status: "FAILED", errorMessage: e.message, retryScheduledAt: new Date(Date.now() + 1000) });
    return { ok: false, reason: e.message, fallback: RETRY_POLICIES.ETA.fallback };
  }
}

// ============ 7.5: Direct Bank Settlement (Non-Custodial) ============
export async function generateBankSettlementInstruction(input: {
  ustn: string;
  tradeId?: string;
  fromIban: string;
  toIban: string;
  fromBic?: string;
  toBic?: string;
  amountUsd: number;
  valueDate?: Date;
}): Promise<{ ok: true; instructionId: string; reference: string } | { ok: false; reason: string }> {
  const instructionId = `SI-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.floor(Math.random() * 900 + 100)}`;
  const reference = `SGTX USTN ${input.ustn}`;

  await db.bankSettlementInstruction.create({
    data: {
      instructionId, ustn: input.ustn, tradeId: input.tradeId || null,
      fromIban: input.fromIban, toIban: input.toIban,
      fromBic: input.fromBic || null, toBic: input.toBic || null,
      amountUsd: input.amountUsd, currency: "USD",
      valueDate: input.valueDate || null, reference,
      status: "PENDING",
    },
  });

  return { ok: true, instructionId, reference };
}

export async function getBankSettlementInstructions(bankBic?: string, status?: string): Promise<any[]> {
  const where: any = {};
  if (bankBic) where.bankBic = bankBic;
  if (status) where.status = status;
  return db.bankSettlementInstruction.findMany({ where, orderBy: { createdAt: "desc" } });
}

export async function confirmBankSettlement(input: {
  instructionId: string;
  ustn: string;
  amount: number;
  transactionReference: string;
  settledAt: string;
  bankBic: string;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  const instruction = await db.bankSettlementInstruction.findUnique({ where: { instructionId: input.instructionId } });
  if (!instruction) return { ok: false, reason: "Settlement instruction not found." };
  if (instruction.ustn !== input.ustn) return { ok: false, reason: "USTN mismatch." };
  if (instruction.status === "SETTLED") return { ok: false, reason: "Already settled." };

  await db.bankSettlementInstruction.update({
    where: { instructionId: input.instructionId },
    data: {
      status: "SETTLED", transactionRef: input.transactionReference,
      settledAt: new Date(input.settledAt), bankBic: input.bankBic,
    },
  });

  return { ok: true };
}

// ============ 7.5.4: Reconciliation Files (MT940, ISO 20022 camt.053) ============
export function generateMt940(instructions: any[], date: string): string {
  let mt940 = `:20:SGTX${date.replace(/-/g, "")}\n:25:SGTX RECONCILIATION\n`;
  for (const inst of instructions) {
    if (inst.status !== "SETTLED") continue;
    const amount = inst.amountUsd.toFixed(2).replace(".", ",");
    mt940 += `:61:${date.slice(2).replace(/-/g, "")}C${amount}NTRF${inst.transactionRef || "NONREF"}\n`;
    mt940 += `:86:USTN ${inst.ustn}\n`;
  }
  mt940 += `:62F:C${instructions.filter(i => i.status === "SETTLED").reduce((s, i) => s + i.amountUsd, 0).toFixed(2).replace(".", ",")}\n-`;
  return mt940;
}

export function generateCamt053(instructions: any[], date: string): string {
  // ISO 20022 camt.053 (Bank to Customer Statement) XML
  const entries = instructions.filter(i => i.status === "SETTLED").map(i => `
    <Ntry>
      <Amt Ccy="${i.currency}">${i.amountUsd.toFixed(2)}</Amt>
      <CdtDbtInd>CRDT</CdtDbtInd>
      <Sts>BOOK</Sts>
      <BookgDt><Dt>${date}</Dt></BookgDt>
      <AcctSvcrRef>${i.transactionRef || "NONREF"}</AcctSvcrRef>
      <NtryDtls><TxDtls><RmtInf><Ustrd>USTN ${i.ustn}</Ustrd></RmtInf></TxDtls></NtryDtls>
    </Ntry>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.053.001.02">
  <BkToCstmrStmt>
    <Stmt>
      <Id>SGTX${date.replace(/-/g, "")}</Id>
      <ElctrncSeqNb>1</ElctrncSeqNb>
      <CreDtTm>${new Date().toISOString()}</CreDtTm>
      <Acct><Id><IBAN>SGTX0000000000000</IBAN></Id></Acct>
      ${entries}
    </Stmt>
  </BkToCstmrStmt>
</Document>`;
}

// ============ 7.1: One-Click Trigger Map ============
export const TRIGGER_MAP: Record<string, { api: string; endpoint: string; triggerCondition: string; dataSent: string }[]> = {
  "Buyer accepts quote → contract lock": [
    { api: "ETA", endpoint: "POST /einvoice/v1/documents", triggerCondition: "Immediate (no payment)", dataSent: "Invoice XML (UBL 2.1)" },
  ],
  "Seller clicks Pay Stage 1": [
    { api: "CargoX", endpoint: "POST /v3/shipments", triggerCondition: "After PSP webhook confirms split", dataSent: "Shipment envelope" },
    { api: "Nafeza", endpoint: "POST /api/v2/declaration", triggerCondition: "After CargoX ACID received", dataSent: "SAD + certificate requests" },
  ],
  "Lab submits results": [
    { api: "Nafeza", endpoint: "POST /api/v2/declaration/{id}/certificates", triggerCondition: "After lab results are compliant", dataSent: "Certificate request with lab report ref" },
  ],
  "Broker certifies declaration": [
    { api: "Nafeza", endpoint: "PUT /api/v2/declaration/{id}/certify", triggerCondition: "After broker clicks Certify", dataSent: "Broker's digital seal" },
  ],
  "Buyer clicks Settle Payment": [
    { api: "CBE (via PSP or bank)", endpoint: "PSP-specific or MT940/ISO 20022", triggerCondition: "After buyer approves settlement", dataSent: "Payment instruction" },
  ],
};

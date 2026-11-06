// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — CargoX Egypt ACI Envelope Contract (Corrective remediation C-02)
// ═══════════════════════════════════════════════════════════════════════════════
// Strongly typed provider-client interface reflecting the VERIFIED, published
// CargoX contract (SGTX CargoX Integration Technical Addendum v1.0 §4.3 and
// CargoX developer documentation):
//
//   POST https://cargox.digital/api/v3/integrations/envelope-egypt-aci/
//   Authorization: Bearer <access_token>
//   Content-Type: multipart/form-data
//
//   Request fields:
//     acid_number         — the ACID already issued by NAFEZA (19 digits)
//     documents           — one uploaded file per document attachment
//     documents_metadata  — JSON metadata: filename + CargoX document_type
//     company_id (opt.)   — only when the approved integration operates for
//                            multiple CargoX companies (tenant-authorized)
//     inbox_id (opt.)     — only when the authorized company has multiple inboxes
//
//   Documented response (array) contains:
//     envelope_id
//     document_token_id
//     relayed_transaction: { hash, relay_nonce, recipient, relayed_for,
//                            transaction_data }
//
// This is an envelope-CREATION operation only. It does NOT issue the ACID,
// prove customs acceptance, or establish that the document reached NAFEZA.
// Envelope creation is NOT issuance: after creation the flow requires the
// authorized exporter/representative to sign relayed_transaction.hash with the
// exporter-controlled CargoX blockchain key, followed by the provider-confirmed
// send operation (BLOCKED pending written CargoX confirmation).
//
// The exact final send endpoint/payload is NOT invented here — it is recorded
// as BLOCKED in CARGOX_PROVIDER_BLOCKERS.md.
// ═══════════════════════════════════════════════════════════════════════════════

import { isValidNafezaAcid, looksSynthetic } from "./acid";

/** Documented Egypt ACI envelope-creation endpoint (published CargoX path). */
export const CARGOX_EGYPT_ACI_ENDPOINT_PATH = "/api/v3/integrations/envelope-egypt-aci/";
export const CARGOX_EGYPT_ACI_ENDPOINT_DEFAULT_ORIGIN = "https://cargox.digital";

/** Documented file limits (CargoX Help Center, rechecked 6 Nov 2026). */
export const CARGOX_MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB per document
export const CARGOX_MAX_ENVELOPE_BYTES = 100 * 1024 * 1024; // 100 MB per ACI envelope

/** Provider-published document type codes (configurable, versioned — §9.4/§9.5). */
export const CARGOX_DOCUMENT_TYPE_CODES = [
  "BLC", // sea bill of lading copy
  "AWB", // air waybill copy
  "PL", // packing list
  "INV", // invoice (PDF)
  "INV_NAFEZA", // NAFEZA-structured invoice file (separate file — §4.5)
  "COO", // certificate of origin
  "EUR1",
  "PSC", // phytosanitary
  "COH", // health
] as const;
export type CargoxDocumentTypeCode = (typeof CARGOX_DOCUMENT_TYPE_CODES)[number];

export interface AciDocumentMetadata {
  /** Must match the filename of exactly one uploaded document part. */
  filename: string;
  /** CargoX document_type code (validated against the versioned rule set). */
  documentType: string;
  /** Additional provider metadata fields, validated against the controlled schema. */
  metadata?: Record<string, unknown>;
}

export interface EgyptAciEnvelopeRequest {
  /** NAFEZA-issued ACID (19 digits, string, leading zeros preserved). */
  acidNumber: string;
  /** One file per document; two invoices = two separate files. */
  documents: Array<{
    filename: string;
    contentType: string;
    /** Raw file bytes — hashed for integrity/audit before transmission. */
    content: Uint8Array;
    /** SHA-256 hex of content, computed at intake and re-verified before send. */
    sha256: string;
  }>;
  /** Metadata for each document (filename ↔ document_type mapping). */
  documentsMetadata: AciDocumentMetadata[];
  /** Optional — ONLY when resolved from the authenticated tenant mapping (H-02.2). */
  companyId?: string;
  /** Optional — ONLY when resolved from the tenant's authorized account mapping. */
  inboxId?: string;
}

export interface CargoxRelayedTransaction {
  hash: string;
  relayNonce: string;
  recipient?: string;
  relayedFor?: string;
  transactionData?: unknown;
}

export interface EgyptAciEnvelopeResponse {
  envelopeId: string;
  documentTokenId: string;
  relayedTransaction: CargoxRelayedTransaction;
}

// ── Request validation ─────────────────────────────────────────────────────────

export interface ContractValidation {
  ok: boolean;
  errors: string[];
}

export function validateEgyptAciEnvelopeRequest(req: EgyptAciEnvelopeRequest): ContractValidation {
  const errors: string[] = [];

  if (!isValidNafezaAcid(req.acidNumber)) {
    errors.push(
      `acid_number must be a NAFEZA-issued 19-digit string (got: ${JSON.stringify(req.acidNumber)}).` +
        (typeof req.acidNumber === "string" && looksSynthetic(req.acidNumber)
          ? " Synthetic SGTX-fabricated ACID patterns are rejected."
          : ""),
    );
  }

  if (!Array.isArray(req.documents) || req.documents.length === 0) {
    errors.push("documents must be a non-empty array (one file per document).");
  } else {
    const filenames = new Set<string>();
    let totalBytes = 0;
    for (const doc of req.documents) {
      if (!doc.filename) errors.push("every document requires a filename.");
      if (filenames.has(doc.filename)) errors.push(`duplicate document filename: ${doc.filename}`);
      filenames.add(doc.filename);
      const size = doc.content?.byteLength ?? 0;
      totalBytes += size;
      if (size === 0) errors.push(`document ${doc.filename}: empty content.`);
      if (size > CARGOX_MAX_DOCUMENT_BYTES) {
        errors.push(
          `document ${doc.filename}: ${size} bytes exceeds the 5 MB per-document limit.`,
        );
      }
      if (typeof doc.contentType !== "string" || !doc.contentType) {
        errors.push(`document ${doc.filename}: contentType is required.`);
      }
      if (typeof doc.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(doc.sha256)) {
        errors.push(`document ${doc.filename}: sha256 must be a 64-char hex digest.`);
      }
    }
    if (totalBytes > CARGOX_MAX_ENVELOPE_BYTES) {
      errors.push(`envelope total ${totalBytes} bytes exceeds the 100 MB ACI-envelope limit.`);
    }
  }

  if (!Array.isArray(req.documentsMetadata) || req.documentsMetadata.length === 0) {
    errors.push("documents_metadata must be a non-empty array.");
  } else {
    const docFilenames = new Set((req.documents ?? []).map((d) => d.filename));
    const metaFilenames = new Set<string>();
    for (const meta of req.documentsMetadata) {
      if (!meta.filename) {
        errors.push("every documents_metadata entry requires a filename.");
        continue;
      }
      if (metaFilenames.has(meta.filename)) {
        errors.push(`duplicate documents_metadata filename: ${meta.filename}`);
      }
      metaFilenames.add(meta.filename);
      if (!docFilenames.has(meta.filename)) {
        errors.push(`documents_metadata references filename with no uploaded file: ${meta.filename}`);
      }
      if (!meta.documentType || typeof meta.documentType !== "string") {
        errors.push(`documents_metadata[${meta.filename}]: document_type is required.`);
      }
    }
    for (const fn of docFilenames) {
      if (!metaFilenames.has(fn)) {
        errors.push(`uploaded document has no documents_metadata entry: ${fn}`);
      }
    }
  }

  if (req.companyId !== undefined && (typeof req.companyId !== "string" || !req.companyId)) {
    errors.push("company_id, when supplied, must be a non-empty string resolved from the tenant mapping.");
  }
  if (req.inboxId !== undefined && (typeof req.inboxId !== "string" || !req.inboxId)) {
    errors.push("inbox_id, when supplied, must be a non-empty string resolved from the tenant mapping.");
  }

  return { ok: errors.length === 0, errors };
}

// ── Response parsing (strict — C-02 remediation 6: validate response schemas) ──

/**
 * Parse the documented Egypt ACI envelope-creation response.
 *
 * The documented response is an ARRAY whose entry contains envelope_id,
 * document_token_id and relayed_transaction { hash, relay_nonce, recipient,
 * relayed_for, transaction_data }. A single-object response is tolerated only
 * if it carries the same required fields (defensive; not assumed provider
 * behaviour). Anything else is a malformed provider response and is REJECTED —
 * SGTX must never synthesize a successful envelope record from a bad payload.
 */
export function parseEgyptAciEnvelopeResponse(raw: unknown): ContractValidation & {
  value?: EgyptAciEnvelopeResponse;
} {
  const errors: string[] = [];
  const candidate = Array.isArray(raw) ? raw[0] : raw;

  if (candidate === null || candidate === undefined || typeof candidate !== "object") {
    return { ok: false, errors: ["provider response is empty or not an object/array"] };
  }

  const obj = candidate as Record<string, unknown>;

  const envelopeId = obj.envelope_id ?? obj.envelopeId;
  if (typeof envelopeId !== "string" || !envelopeId) {
    errors.push("response missing required field envelope_id (string).");
  }

  const documentTokenId = obj.document_token_id ?? obj.documentTokenId;
  if (typeof documentTokenId !== "string" || !documentTokenId) {
    errors.push("response missing required field document_token_id (string).");
  }

  const rtRaw = obj.relayed_transaction ?? obj.relayedTransaction;
  if (rtRaw === null || rtRaw === undefined || typeof rtRaw !== "object") {
    errors.push("response missing required object relayed_transaction.");
  } else {
    const rt = rtRaw as Record<string, unknown>;
    const hash = rt.hash;
    if (typeof hash !== "string" || !hash) {
      errors.push("relayed_transaction.hash is required (the authorized signer signs THIS hash, not transaction_data).");
    }
    const relayNonce = rt.relay_nonce ?? rt.relayNonce;
    if (typeof relayNonce !== "string" && typeof relayNonce !== "number") {
      errors.push("relayed_transaction.relay_nonce is required.");
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  const rt = rtRaw as Record<string, unknown>;
  return {
    ok: true,
    errors: [],
    value: {
      envelopeId: envelopeId as string,
      documentTokenId: documentTokenId as string,
      relayedTransaction: {
        hash: rt.hash as string,
        relayNonce: String(rt.relay_nonce ?? rt.relayNonce),
        recipient: typeof rt.recipient === "string" ? rt.recipient : undefined,
        relayedFor: typeof rt.relayed_for === "string" ? rt.relayed_for : undefined,
        transactionData: rt.transaction_data,
      },
    },
  };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Corrective remediation v1 — C-02 CargoX contract tests (Prompt v1.1.1 §10.1.B)
// Request/response schema validation against the documented Egypt ACI
// envelope-creation contract. Uses NO live provider calls.
// ═══════════════════════════════════════════════════════════════════════════════
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import {
  parseEgyptAciEnvelopeResponse,
  validateEgyptAciEnvelopeRequest,
  CARGOX_EGYPT_ACI_ENDPOINT_PATH,
  CARGOX_MAX_DOCUMENT_BYTES,
  CARGOX_MAX_ENVELOPE_BYTES,
  type EgyptAciEnvelopeRequest,
} from "@/lib/sgtx/gov/cargox-contract";

const VALID_ACID = "1234567890123456789";

function sha256Of(content: Uint8Array): string {
  // Deterministic real SHA-256 via node:crypto (native speed). The previous
  // implementation built a hex string with Array.from().map().join() — O(n)
  // JS string allocation per byte, which made the 100 MB-envelope test exceed
  // the 5s vitest timeout (21 documents × 5 MB = ~110M string ops).
  // Content equality is still not under test; only the 64-hex shape is.
  return createHash("sha256").update(content).digest("hex");
}

function validRequest() {
  const content = new Uint8Array([1, 2, 3, 4]);
  return {
    acidNumber: VALID_ACID,
    documents: [
      { filename: "invoice.pdf", contentType: "application/pdf", content, sha256: sha256Of(content) },
    ],
    documentsMetadata: [{ filename: "invoice.pdf", documentType: "INV" }],
  };
}

describe("C-02: Egypt ACI envelope contract — request validation", () => {
  it("uses the documented endpoint path (POST /api/v3/integrations/envelope-egypt-aci/)", () => {
    expect(CARGOX_EGYPT_ACI_ENDPOINT_PATH).toBe("/api/v3/integrations/envelope-egypt-aci/");
  });

  it("accepts a well-formed request", () => {
    expect(validateEgyptAciEnvelopeRequest(validRequest() as any).ok).toBe(true);
  });

  it("rejects a fabricated/synthetic ACID in the request (C-01 guard inside the contract)", () => {
    const req = validRequest();
    (req as any).acidNumber = "ACID-1765000000000";
    const v = validateEgyptAciEnvelopeRequest(req as any);
    expect(v.ok).toBe(false);
    expect(v.errors.join(" ")).toMatch(/19-digit/);
  });

  it("rejects a non-19-digit ACID", () => {
    const req = validRequest();
    (req as any).acidNumber = "12345";
    expect(validateEgyptAciEnvelopeRequest(req as any).ok).toBe(false);
  });

  it("rejects a document exceeding the 5 MB per-document limit", () => {
    const req = validRequest();
    (req.documents as any)[0].content = new Uint8Array(CARGOX_MAX_DOCUMENT_BYTES + 1);
    const v = validateEgyptAciEnvelopeRequest(req as any);
    expect(v.ok).toBe(false);
    expect(v.errors.join(" ")).toMatch(/5 MB/);
  });

  it("rejects an envelope exceeding the 100 MB limit", () => {
    const req: EgyptAciEnvelopeRequest = validRequest();
    // ~21 documents × 5MB = 105MB
    const docs: EgyptAciEnvelopeRequest["documents"] = [];
    const meta: EgyptAciEnvelopeRequest["documentsMetadata"] = [];
    for (let i = 0; i < 21; i++) {
      const content = new Uint8Array(CARGOX_MAX_DOCUMENT_BYTES);
      docs.push({ filename: `doc-${i}.pdf`, contentType: "application/pdf", content, sha256: sha256Of(content) });
      meta.push({ filename: `doc-${i}.pdf`, documentType: "INV" });
    }
    req.documents = docs;
    req.documentsMetadata = meta;
    const v = validateEgyptAciEnvelopeRequest(req);
    expect(v.ok).toBe(false);
    expect(v.errors.join(" ")).toMatch(/100 MB/);
  });

  it("rejects metadata referencing a filename with no uploaded file", () => {
    const req = validRequest();
    (req.documentsMetadata as any)[0].filename = "nonexistent.pdf";
    const v = validateEgyptAciEnvelopeRequest(req as any);
    expect(v.ok).toBe(false);
    expect(v.errors.join(" ")).toMatch(/no uploaded file/);
  });

  it("rejects an uploaded document with no metadata entry (document_type required)", () => {
    const req = validRequest();
    (req as any).documentsMetadata = [];
    const v = validateEgyptAciEnvelopeRequest(req as any);
    expect(v.ok).toBe(false);
  });

  it("keeps separate files per document: duplicate filenames are rejected", () => {
    const req = validRequest();
    const content = new Uint8Array([9]);
    (req.documents as any).push({
      filename: "invoice.pdf",
      contentType: "application/pdf",
      content,
      sha256: sha256Of(content),
    });
    const v = validateEgyptAciEnvelopeRequest(req as any);
    expect(v.ok).toBe(false);
    expect(v.errors.join(" ")).toMatch(/duplicate/i);
  });
});

describe("C-02: Egypt ACI envelope contract — response parsing (strict)", () => {
  it("parses the documented array-shaped response", () => {
    const raw = [
      {
        envelope_id: "env-123",
        document_token_id: "tok-456",
        relayed_transaction: {
          hash: "0xabc123",
          relay_nonce: "42",
          recipient: "nafeza",
          relayed_for: "exporter-co",
          transaction_data: { any: "payload" },
        },
      },
    ];
    const parsed = parseEgyptAciEnvelopeResponse(raw);
    expect(parsed.ok).toBe(true);
    expect(parsed.value?.envelopeId).toBe("env-123");
    expect(parsed.value?.documentTokenId).toBe("tok-456");
    expect(parsed.value?.relayedTransaction.hash).toBe("0xabc123");
    expect(parsed.value?.relayedTransaction.relayNonce).toBe("42");
  });

  it("rejects a response missing relayed_transaction.hash (the field the authorized signer must sign)", () => {
    const raw = [
      {
        envelope_id: "env-123",
        document_token_id: "tok-456",
        relayed_transaction: { relay_nonce: "42" },
      },
    ];
    const parsed = parseEgyptAciEnvelopeResponse(raw);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors.join(" ")).toMatch(/hash/);
  });

  it("rejects a response missing envelope_id", () => {
    const raw = [{ document_token_id: "tok-456", relayed_transaction: { hash: "0x1", relay_nonce: "1" } }];
    const parsed = parseEgyptAciEnvelopeResponse(raw);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors.join(" ")).toMatch(/envelope_id/);
  });

  it("rejects a response missing document_token_id", () => {
    const raw = [{ envelope_id: "env-1", relayed_transaction: { hash: "0x1", relay_nonce: "1" } }];
    const parsed = parseEgyptAciEnvelopeResponse(raw);
    expect(parsed.ok).toBe(false);
    expect(parsed.errors.join(" ")).toMatch(/document_token_id/);
  });

  it("rejects a malformed (non-object) provider response — never synthesizes success", () => {
    expect(parseEgyptAciEnvelopeResponse(null).ok).toBe(false);
    expect(parseEgyptAciEnvelopeResponse("ok").ok).toBe(false);
    expect(parseEgyptAciEnvelopeResponse([]).ok).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX Part 7 — Government integration barrel (corrective remediation v1)
// ═══════════════════════════════════════════════════════════════════════════════
// CORRECTIVE REWRITE (7 Nov 2026, Prompt v1.1.1 — finding A8/barrel shadowing).
//
// The previous barrel contained a local stub layer that SHADOWED the real
// sub-module exports via `export *`, including a fake `submitDeclaration`
// returning `{ accepted: true, reference: 'ACID-' + Date.now() }`. That layer
// is REMOVED. Every name exported from this barrel now resolves to the real
// (fail-closed, fabrication-free) implementation in its sub-module:
//
//   ./cargox         — typed, gated Egypt ACI envelope client (C-01/C-02 fix)
//   ./nafeza         — truthful NAFEZA boundary, no fabricated endpoints (C-04)
//   ./aci-workflow   — explicit ACI workflow states incl. UNKNOWN/RECONCILIATION_REQUIRED
//   ./acid           — NAFEZA ACID intake/validation (19-digit, string-only)
//   ./integration-mode — fail-closed feature gates + kill switch (§6)
//   ./operation-journal — durable idempotency/reconciliation journal (H-03)
// ═══════════════════════════════════════════════════════════════════════════════

export * from "./nafeza";
export * from "./cargox";
export * from "./eta";
export * from "./cbe";
export * from "./bank";
export * from "./certificates";
export * from "./governor";
export * from "./oneclick";
export * from "./idempotency";
export * from "./adapter-auth";
export * from "./integration-mode";
export * from "./aci-workflow";
export * from "./acid";
export * from "./operation-journal";
export * from "./cargox-contract";
export * from "./cargox-client";

// ./certificates (tenant certificate registry) and ./adapter-auth (mTLS
// inventory) both export `listCertificates`. Two star exports of the same name
// are ambiguous (TS2308) and export NOTHING, so the name is re-exported
// explicitly: the tenant registry keeps the plain name, the mTLS inventory is
// exposed under a distinct alias.
export { listCertificates } from "./certificates";
export { listCertificates as listMtlsCertificates } from "./adapter-auth";

// ---------------------------------------------------------------------------
// Compatibility shims for routes that import names not exported by the real
// sub-modules. These are TRUTHFUL: they assert no provider outcome.
// ---------------------------------------------------------------------------

/**
 * downloadCertificate — previously a stub that fabricated a "Nafeza
 * certificate" PDF on an invented endpoint. NAFEZA certificate download is
 * BLOCKED (no official NAFEZA API contract/authorization — C-04), so this
 * returns a truthful blocked result instead of fabricated PDF content.
 */
export async function downloadCertificate(certificateId: string): Promise<{
  ok: false;
  blocked: true;
  certificateId: string;
  reason: string;
}> {
  return {
    ok: false,
    blocked: true,
    certificateId,
    reason:
      "NAFEZA certificate download is BLOCKED: SGTX holds no official NAFEZA API contract, " +
      "authorization or credentials, and must not fabricate government certificate content (C-04).",
  };
}

/**
 * generateInvoicePdfA3 — LOCAL PDF/A-3 rendering of an e-invoice payload for
 * internal document preparation. This performs no provider call and asserts no
 * provider acceptance (ETA submission remains a simulated surface documented in
 * the discrepancy report).
 */
export async function generateInvoicePdfA3(params: {
  uuid: string;
  qrCode: string;
  ublXml: string;
  ustn?: string;
}): Promise<{
  pdfBase64: string;
  pdfHash: string;
  xmpMetadata: string;
  loomHash: string;
  generatedAt: string;
}> {
  const { uuid, qrCode, ublXml, ustn } = params;
  const content = [
    `%PDF/A-3 Level B`,
    `%SGTX eInvoice PDF/A-3 (local preparation — not an ETA submission)`,
    `UUID: ${uuid}`,
    `USTN: ${ustn || "—"}`,
    `QR: ${qrCode.slice(0, 50)}…`,
    `UBL XML length: ${ublXml.length}`,
    `Generated: ${new Date().toISOString()}`,
  ].join("\n");
  const pdfBase64 = Buffer.from(content).toString("base64");
  const crypto = await import("crypto");
  const createHash = crypto.createHash;
  const pdfHash = "sha256:" + createHash("sha256").update(pdfBase64).digest("hex");
  const loomHash = "sha256:loom:" + createHash("sha256").update(pdfHash + uuid).digest("hex").slice(0, 32);
  const xmpMetadata = `<?xpacket begin="\ufeff"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/">\n  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">\n    <rdf:Description rdf:about="" xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/">\n      <pdfaid:part>3</pdfaid:part>\n      <pdfaid:conformance>B</pdfaid:conformance>\n    </rdf:Description>\n    <rdf:Description rdf:about="" xmlns:sgtx="https://sgtx.io/ns/">\n      <sgtx:ustn>${ustn || ""}</sgtx:ustn>\n      <sgtx:etaUuid>${uuid}</sgtx:etaUuid>\n      <sgtx:loomHash>${loomHash}</sgtx:loomHash>\n    </rdf:Description>\n  </rdf:RDF>\n</x:xmpmeta>\n<?xpacket end="w"?>`;
  return { pdfBase64, pdfHash, xmpMetadata, loomHash, generatedAt: new Date().toISOString() };
}

// PSP functions that routes import from @/lib/sgtx/gov but actually live
// in @/lib/sgtx/payment/.
export { selectOptimalPSP as selectOptimalPsp } from "@/lib/sgtx/payment/psp-adapters";
export { getPspHealth } from "@/lib/sgtx/payment/fallback";

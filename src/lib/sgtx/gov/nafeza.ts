// ═══════════════════════════════════════════════════════════════════════════════
// SGTX — NAFEZA boundary module (Corrective remediation C-04)
// ═══════════════════════════════════════════════════════════════════════════════
// CORRECTIVE REWRITE (7 Nov 2026, Prompt v1.1.1). The previous version of this
// module was a simulation stub that:
//   - fabricated declaration IDs and ACIDs (`NAFEZA-<epoch>`, `ACID-<epoch>`) —
//     NAFEZA issues the ACID after the Egyptian importer registers the shipment;
//     SGTX must never generate one (C-01);
//   - implemented a TIME-BASED state machine that marked declarations CLEARED
//     after 180 minutes — elapsed time must never cause customs clearance
//     (C-04.8);
//   - fabricated certificate IDs and PDF URLs on invented endpoints
//     (`/v1/nafeza/declarations/...`) — no official NAFEZA API contract,
//     authorization or credentials exist (C-04.2/C-04.3).
//
// Boundary truth (Addendum v1.0 §5):
//   - The Egyptian importer operates in NAFEZA (not required by CargoX's
//     published guidance to hold a CargoX account), reviews/co-signs ACI
//     documents and submits the import declaration there.
//   - CargoX relays the exporter's ACI documents to NAFEZA; CargoX envelope
//     success is NOT the NAFEZA declaration or customs-clearance result.
//   - SGTX does not possess a verified NAFEZA API contract and therefore
//     performs NO direct NAFEZA API calls. All direct-NAFEZA capabilities are
//     BLOCKED (see CARGOX_PROVIDER_BLOCKERS.md) and fail closed.
// ═══════════════════════════════════════════════════════════════════════════════

import { assertIntegrationAllowed, getIntegrationMode } from "./integration-mode";
import { logger } from "@/lib/sgtx/logger";

export interface NafezaBlockedResult {
  ok: false;
  blocked: true;
  mode: string;
  reason: string;
}

function nafezaBlocked(operation: string): NafezaBlockedResult {
  return {
    ok: false,
    blocked: true,
    mode: getIntegrationMode("NAFEZA"),
    reason:
      `NAFEZA ${operation} is BLOCKED: SGTX holds no official NAFEZA API contract, ` +
      `authorization or credentials. NAFEZA remains the authoritative government system ` +
      `for its processes (importer registration, ACID issuance, import declaration, customs ` +
      `outcomes). SGTX must not fabricate declarations, certificates or clearance states.`,
  };
}

// ---------------------------------------------------------------------------
// 1. submitDeclaration — DEPRECATED & FAIL-CLOSED (was: fake endpoint
//    POST /v1/nafeza/declarations returning SUBMITTED + fabricated ACID)
// ---------------------------------------------------------------------------

export async function submitDeclaration(
  ustn: string,
  declarationData: unknown,
): Promise<NafezaBlockedResult & { ustn: string }> {
  const gate = assertIntegrationAllowed("NAFEZA", "WRITE", { ustn });
  if (!gate.allowed) {
    return { ...{ ok: false, blocked: true, mode: gate.mode, reason: gate.reason }, ustn };
  }
  // Even in an enabled mode there is no verified contract: fail closed.
  const result = nafezaBlocked("declaration submission");
  logger.warn("[nafeza/submitDeclaration] blocked", { ustn, reason: result.reason });
  return { ...result, ustn };
}

// ---------------------------------------------------------------------------
// 2. requestCertificate — DEPRECATED & FAIL-CLOSED (was: fake CERT- ids +
//    nafeza.gov.eg PDF URLs on an invented endpoint)
// ---------------------------------------------------------------------------

export async function requestCertificate(
  declarationId: string,
  certificateType: string,
): Promise<NafezaBlockedResult & { declarationId: string; certificateType: string }> {
  const result = nafezaBlocked("certificate issuance");
  logger.warn("[nafeza/requestCertificate] blocked", { declarationId, certificateType });
  return { ...result, declarationId, certificateType };
}

// ---------------------------------------------------------------------------
// 3. getDeclarationStatus — TRUTHFUL EXTERNAL-PROCESS VIEW (was: time-based
//    machine that returned CLEARED after 180 minutes)
// ---------------------------------------------------------------------------

/**
 * NAFEZA declaration status view.
 *
 * Elapsed time NEVER changes the reported state (C-04.8). Without a verified,
 * authorized NAFEZA read API, the only truthful answer is that customs outcome
 * is an EXTERNAL process whose state SGTX cannot verify. Callers must surface
 * this as pending-external-confirmation, never as cleared.
 */
export async function getDeclarationStatus(
  declarationId: string,
): Promise<{
  declarationId: string;
  status: "PENDING_EXTERNAL_CONFIRMATION";
  clearanceStatus: null;
  note: string;
}> {
  return {
    declarationId,
    status: "PENDING_EXTERNAL_CONFIRMATION",
    clearanceStatus: null,
    note:
      "NAFEZA declaration status is an external process. SGTX has no authorized NAFEZA " +
      "read API; elapsed time does not advance customs state. Only authenticated, " +
      "authoritative evidence may update the corresponding external state (C-04).",
  };
}

// ---------------------------------------------------------------------------
// 4. generateSadXml — RETAINED (internal document preparation only)
// ---------------------------------------------------------------------------

/** Escape XML special characters. */
function xmlEscape(s: string): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generate a simplified SAD XML payload from SGTX trade data for INTERNAL
 * document preparation. This performs NO provider call and asserts NO provider
 * outcome. It is not a NAFEZA submission and does not include a fabricated ACID
 * (the ACID field is empty until a NAFEZA-issued ACID is received from an
 * authorized source).
 */
export function generateSadXml(tradeData: any): string {
  const t = tradeData ?? {};
  const items: any[] = Array.isArray(t.items) ? t.items : [];

  const itemsXml = items
    .map(
      (it, i) => `    <LineItem>
      <LineNumber>${i + 1}</LineNumber>
      <HsCode>${xmlEscape(it.hsCode ?? "")}</HsCode>
      <Description>${xmlEscape(it.description ?? "")}</Description>
      <Quantity unit="${xmlEscape(it.unit ?? "KGM")}">${Number(it.quantity ?? 0).toString()}</Quantity>
      <GrossWeight>${Number(it.grossWeightKg ?? 0).toString()}</GrossWeight>
      <NetWeight>${Number(it.netWeightKg ?? 0).toString()}</NetWeight>
      <OriginCountry>${xmlEscape(it.originCountry ?? "")}</OriginCountry>
      <Value currency="${xmlEscape(it.currency ?? "USD")}">${Number(it.value ?? 0).toString()}</Value>
    </LineItem>`
    )
    .join("\n");

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<SadDocument xmlns="urn:sgtx:nafeza:sad:1.0">
  <Header>
    <Ustn>${xmlEscape(t.ustn ?? "")}</Ustn>
    <Acid></Acid>
    <AcidStatus>ACID_PENDING</AcidStatus>
    <DeclarationType>${xmlEscape(t.declarationType ?? "IM")}</DeclarationType>
    <OfficeOfDeclaration>${xmlEscape(t.customsOffice ?? "EGDAM")}</OfficeOfDeclaration>
    <GeneratedAt>${new Date().toISOString()}</GeneratedAt>
    <PreparationOnly>true</PreparationOnly>
  </Header>
  <Parties>
    <Exporter>
      <Name>${xmlEscape(t.exporter?.name ?? "")}</Name>
      <Country>${xmlEscape(t.exporter?.country ?? "")}</Country>
      <TaxId>${xmlEscape(t.exporter?.taxId ?? "")}</TaxId>
    </Exporter>
    <Importer>
      <Name>${xmlEscape(t.importer?.name ?? "")}</Name>
      <Country>${xmlEscape(t.importer?.country ?? "")}</Country>
      <TaxId>${xmlEscape(t.importer?.taxId ?? "")}</TaxId>
    </Importer>
  </Parties>
  <Transport>
    <Mode>${xmlEscape(t.transportMode ?? "SEA")}</Mode>
    <ContainerNumbers>${(Array.isArray(t.containers) ? t.containers : []).map((c: string) => xmlEscape(c)).join(",")}</ContainerNumbers>
    <BillOfLading>${xmlEscape(t.billOfLading ?? "")}</BillOfLading>
  </Transport>
  <Financial>
    <TotalValue currency="${xmlEscape(t.currency ?? "USD")}">${Number(t.totalValue ?? 0).toString()}</TotalValue>
    <Incoterm>${xmlEscape(t.incoterm ?? "CIF")}</Incoterm>
    <Currency>${xmlEscape(t.currency ?? "USD")}</Currency>
  </Financial>
  <Items>
${itemsXml}
  </Items>
</SadDocument>`;

  return xml;
}

/** Truthful NAFEZA boundary status for admin surfaces (§6.10 / §11). */
export function getNafezaBoundaryStatus() {
  return {
    mode: getIntegrationMode("NAFEZA"),
    directApiIntegration: "BLOCKED — no official NAFEZA API contract/authorization/credentials",
    acidIssuer: "NAFEZA (after Egyptian importer registers the shipment)",
    timeBasedClearance: "REMOVED — elapsed time never clears a declaration",
    importerProcess:
      "External: importer reviews/co-signs ACI documents and submits the import declaration in NAFEZA",
    fabricatedEndpoints: "REMOVED (POST /v1/nafeza/declarations, certificate paths)",
  };
}

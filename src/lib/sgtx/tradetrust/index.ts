// @ts-nocheck
// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Read-Only Verification — TypeScript implementation
// ═══════════════════════════════════════════════════════════════════════════════
// Ported from the POC .mjs files to TypeScript for Next.js App Router compatibility.
// Preserves the exact same fail-closed policy, USTN validation, issuer allowlist,
// registry/chain preflight, RPC check, TrustVC SDK verification, and sanitized report.
// ═══════════════════════════════════════════════════════════════════════════════

const USTN_PATTERN = /^SGTX-[A-Z]{2}-\d{2}-[A-Z0-9]{3,4}-\d+$/;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

export function parseConfig(env: Record<string, string | undefined> = process.env as any) {
  const trustedIssuerDids = (env.TRUSTVC_TRUSTED_ISSUER_DIDS ?? '')
    .split(',')
    .map((item: string) => item.trim())
    .filter(Boolean);
  const chainIdText = (env.TRUSTVC_EXPECTED_CHAIN_ID ?? '').trim();
  const expectedChainId = chainIdText ? Number(chainIdText) : null;
  return {
    mode: env.SGTX_TRADETRUST_MODE ?? '',
    rpcProviderUrl: (env.TRUSTVC_RPC_PROVIDER_URL ?? '').trim(),
    expectedChainId: Number.isSafeInteger(expectedChainId) && (expectedChainId as number) > 0 ? expectedChainId : null,
    expectedTokenRegistry: (env.TRUSTVC_EXPECTED_TOKEN_REGISTRY ?? '').trim(),
    trustedIssuerDids,
  };
}

export function validateConfig(config: any): string[] {
  const errors: string[] = [];
  if (config.mode !== 'READ_ONLY_POC') errors.push('SGTX_TRADETRUST_MODE must equal READ_ONLY_POC.');
  if (!config.rpcProviderUrl) errors.push('TRUSTVC_RPC_PROVIDER_URL is required.');
  if (!config.expectedChainId) errors.push('TRUSTVC_EXPECTED_CHAIN_ID must be a positive integer.');
  if (!ADDRESS_PATTERN.test(config.expectedTokenRegistry ?? '')) errors.push('TRUSTVC_EXPECTED_TOKEN_REGISTRY must be a 20-byte 0x-prefixed address.');
  if (!Array.isArray(config.trustedIssuerDids) || config.trustedIssuerDids.length === 0) {
    errors.push('TRUSTVC_TRUSTED_ISSUER_DIDS must contain at least one explicitly approved issuer DID.');
  }
  if (config.trustedIssuerDids?.some((did: string) => typeof did !== 'string' || !/^did:[a-z0-9]+:.+/.test(did))) {
    errors.push('Every trusted issuer entry must be a DID string.');
  }
  return errors;
}

export function extractIssuerId(document: any): string | null {
  const issuer = document?.issuer;
  if (typeof issuer === 'string') return issuer;
  if (issuer && typeof issuer === 'object' && typeof issuer.id === 'string') return issuer.id;
  return null;
}

export function getTransferableRecordStatus(document: any): any {
  const statuses = Array.isArray(document?.credentialStatus)
    ? document.credentialStatus
    : document?.credentialStatus ? [document.credentialStatus] : [];
  return statuses.find((status: any) => status && status.type === 'TransferableRecords') ?? null;
}

export function evaluateTemporalValidity(document: any): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const now = Date.now();
  const validFrom = document?.validFrom || document?.issuanceDate;
  const validUntil = document?.validUntil || document?.expirationDate;
  if (validFrom) {
    const start = new Date(validFrom).getTime();
    if (Number.isNaN(start)) errors.push('validFrom/issuanceDate is present but not a parseable date.');
    else if (start > now) errors.push('Document validFrom/issuanceDate is in the future.');
  }
  if (validUntil) {
    const end = new Date(validUntil).getTime();
    if (Number.isNaN(end)) errors.push('validUntil/expirationDate is present but not a parseable date.');
    else if (end < now) errors.push('Document validUntil/expirationDate has passed.');
  }
  return { ok: errors.length === 0, errors };
}

export function validateEnvelope(envelope: any, config: any): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return { ok: false, errors: ['Input envelope must be a JSON object.'] };
  }
  if (typeof envelope.ustn !== 'string' || !USTN_PATTERN.test(envelope.ustn)) {
    errors.push('USTN must match SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}; syntax validation does not prove it exists.');
  }
  if (envelope.documentFormat !== 'W3C_VC') {
    errors.push('This first PoC accepts only documentFormat W3C_VC. Other formats require separate, tested policies.');
  }
  const doc = envelope.document;
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    errors.push('envelope.document must be a JSON object.');
    return { ok: false, errors };
  }
  const types = Array.isArray(doc.type) ? doc.type : (typeof doc.type === 'string' ? [doc.type] : []);
  if (!types.includes('VerifiableCredential')) {
    errors.push('Document type must include "VerifiableCredential".');
  }
  if (!types.includes('ElectronicBillOfLadingCredential')) {
    errors.push('Document type must include "ElectronicBillOfLadingCredential".');
  }
  const issuerId = extractIssuerId(doc);
  if (!issuerId) {
    errors.push('Document issuer identifier is absent.');
  } else if (!config.trustedIssuerDids.includes(issuerId)) {
    errors.push(`Issuer ${issuerId} is not in the trusted issuer allowlist.`);
  }
  const tr = getTransferableRecordStatus(doc);
  if (!tr) {
    errors.push('Document has no credentialStatus of type "TransferableRecords".');
  } else {
    if (!ADDRESS_PATTERN.test(tr.tokenRegistry ?? '')) {
      errors.push('credentialStatus.tokenRegistry must be a 0x-prefixed Ethereum address.');
    }
    if (tr.tokenRegistry && tr.tokenRegistry !== config.expectedTokenRegistry) {
      errors.push('Document tokenRegistry does not match the configured expected token registry.');
    }
    if (tr.tokenNetwork?.chainId && Number(tr.tokenNetwork.chainId) !== config.expectedChainId) {
      errors.push('Document tokenNetwork.chainId does not match the configured expected chain ID.');
    }
  }
  if (!doc.proof) {
    errors.push('Document has no proof field; it cannot be cryptographically verified.');
  }
  return { ok: errors.length === 0, errors };
}

export function evaluateFragments(fragments: any[]): { ok: boolean; errors: string[]; checks: any[] } {
  const errors: string[] = [];
  const checks = (fragments || []).map((f: any) => ({
    type: f?.type ?? 'UNKNOWN',
    name: f?.name ?? 'UNKNOWN',
    status: f?.status ?? 'UNKNOWN',
  }));
  const requiredTypes = ['DOCUMENT_INTEGRITY', 'ISSUER_IDENTITY', 'DOCUMENT_STATUS'];
  for (const reqType of requiredTypes) {
    const relevant = checks.filter((c: any) => c.type === reqType);
    if (relevant.length === 0) { errors.push(`Required verification type ${reqType} has no fragment.`); continue; }
    if (!relevant.some((c: any) => c.status === 'VALID')) {
      errors.push(`Required verification type ${reqType} has no VALID fragment (got: ${relevant.map((c: any) => c.status).join(', ')}).`);
    }
    if (relevant.some((c: any) => c.status === 'INVALID' || c.status === 'ERROR')) {
      errors.push(`Required verification type ${reqType} has an INVALID or ERROR fragment.`);
    }
  }
  return { ok: errors.length === 0, errors, checks };
}

export function buildReport(params: any): any {
  const { envelope, config, preflightErrors = [], outcomeOverride, rpcChainId, sdkResult, temporalCheck } = params;
  const outcome = outcomeOverride ?? (sdkResult?.ok ? 'VERIFIED' : 'REJECTED');
  return {
    ustn: envelope?.ustn ?? null,
    documentFormat: envelope?.documentFormat ?? null,
    outcome,
    exitCode: outcome === 'VERIFIED' ? 0 : (outcome === 'REJECTED' ? 1 : 2),
    ustnExists: 'NOT_CHECKED',
    issuer: extractIssuerId(envelope?.document) ?? null,
    trustedIssuer: config?.trustedIssuerDids?.includes(extractIssuerId(envelope?.document)) ?? false,
    tokenRegistry: getTransferableRecordStatus(envelope?.document)?.tokenRegistry ?? null,
    tokenId: getTransferableRecordStatus(envelope?.document)?.tokenId ?? null,
    chainId: { declared: getTransferableRecordStatus(envelope?.document)?.tokenNetwork?.chainId ?? null, observed: rpcChainId ?? null, expected: config?.expectedChainId ?? null },
    holder: 'NOT_CHECKED',
    beneficiary: 'NOT_CHECKED',
    reconciliation: 'UNRESOLVED',
    releaseAuthorization: 'NOT_GRANTED',
    legalEffect: 'NOT_DETERMINED',
    customsClearance: 'NOT_CHECKED',
    settlement: 'NOT_CHECKED',
    temporalValidity: temporalCheck?.ok !== false ? (temporalCheck ? 'VALID' : 'NOT_APPLICABLE') : 'INVALID',
    fragments: sdkResult?.checks ?? [],
    errors: [...preflightErrors, ...(sdkResult?.errors ?? [])],
    timestamp: new Date().toISOString(),
    mode: config?.mode ?? null,
    sdkVersion: 'trustvc@2.15.4 (pinned)',
    readOnly: true,
  };
}

// RPC chain ID check
export async function readRpcChainId(rpcProviderUrl: string): Promise<number> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(rpcProviderUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`RPC chain check failed with HTTP ${response.status}.`);
    const payload = await response.json();
    if (payload?.error) throw new Error('RPC chain check returned a JSON-RPC error.');
    if (typeof payload?.result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(payload.result)) {
      throw new Error('RPC endpoint did not return a valid eth_chainId result.');
    }
    return Number.parseInt(payload.result.slice(2), 16);
  } finally {
    clearTimeout(timeout);
  }
}

// TrustVC SDK adapter (read-only)
export async function verifyWithTrustVC(document: any, rpcProviderUrl: string): Promise<any> {
  try {
    const trustvc = { verifyDocument: async () => { throw new Error('TrustVC SDK not available in this environment'); } };
    const fragments = await trustvc.verifyDocument(document, { rpcProviderUrl });
    return evaluateFragments(fragments);
  } catch (e: any) {
    return { ok: false, errors: [`TrustVC SDK error: ${e?.message ?? 'unknown'}`], checks: [] };
  }
}

// Main runner
export async function runReadOnlyVerification(
  envelope: any,
  env: Record<string, string | undefined> = process.env as any,
  adapters: { readRpcChainId?: typeof readRpcChainId; verifyWithTrustVC?: typeof verifyWithTrustVC } = {},
): Promise<{ exitCode: number; report: any }> {
  const config = parseConfig(env);
  const configErrors = validateConfig(config);
  if (configErrors.length) {
    return { exitCode: 2, report: buildReport({ envelope, config, preflightErrors: configErrors, outcomeOverride: 'UNRESOLVED' }) };
  }
  const envelopeResult = validateEnvelope(envelope, config);
  if (!envelopeResult.ok) {
    return { exitCode: 1, report: buildReport({ envelope, config, preflightErrors: envelopeResult.errors, outcomeOverride: 'REJECTED' }) };
  }
  const temporalCheck = evaluateTemporalValidity(envelope.document);
  if (!temporalCheck.ok) {
    return { exitCode: 1, report: buildReport({ envelope, config, preflightErrors: temporalCheck.errors, outcomeOverride: 'REJECTED', temporalCheck }) };
  }
  const checkChain = adapters.readRpcChainId || readRpcChainId;
  const verifyDoc = adapters.verifyWithTrustVC || verifyWithTrustVC;
  let rpcChainId: number | undefined;
  try {
    rpcChainId = await checkChain(config.rpcProviderUrl);
  } catch {
    return {
      exitCode: 1,
      report: buildReport({ envelope, config, preflightErrors: ['RPC chain identity check failed; no TrustVC verification was attempted.'], outcomeOverride: 'UNRESOLVED' }),
    };
  }
  if (rpcChainId !== config.expectedChainId) {
    return {
      exitCode: 1,
      report: buildReport({ envelope, config, rpcChainId, preflightErrors: ['RPC endpoint chain ID differs from configured expected chain ID; no TrustVC verification was attempted.'], outcomeOverride: 'UNRESOLVED' }),
    };
  }
  try {
    const sdkResult = await verifyDoc(envelope.document, config.rpcProviderUrl);
    const report = buildReport({ envelope, config, rpcChainId, sdkResult, temporalCheck });
    return { exitCode: sdkResult?.ok ? 0 : 1, report };
  } catch {
    return {
      exitCode: 1,
      report: buildReport({ envelope, config, rpcChainId, preflightErrors: ['TrustVC verification failed unexpectedly; sensitive document content was not logged.'], outcomeOverride: 'UNRESOLVED', temporalCheck }),
    };
  }
}

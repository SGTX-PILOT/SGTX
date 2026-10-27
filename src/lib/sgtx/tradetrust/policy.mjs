const USTN_PATTERN = /^SGTX-[A-Z]{2}-\d{2}-[A-Z0-9]{3,4}-\d+$/;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

export function parseConfig(env = process.env) {
  const trustedIssuerDids = (env.TRUSTVC_TRUSTED_ISSUER_DIDS ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  const chainIdText = (env.TRUSTVC_EXPECTED_CHAIN_ID ?? '').trim();
  const expectedChainId = chainIdText ? Number(chainIdText) : null;
  return {
    mode: env.SGTX_TRADETRUST_MODE ?? '',
    rpcProviderUrl: (env.TRUSTVC_RPC_PROVIDER_URL ?? '').trim(),
    expectedChainId: Number.isSafeInteger(expectedChainId) && expectedChainId > 0 ? expectedChainId : null,
    expectedTokenRegistry: (env.TRUSTVC_EXPECTED_TOKEN_REGISTRY ?? '').trim(),
    trustedIssuerDids,
  };
}

export function validateConfig(config) {
  const errors = [];
  if (config.mode !== 'READ_ONLY_POC') errors.push('SGTX_TRADETRUST_MODE must equal READ_ONLY_POC.');
  if (!config.rpcProviderUrl) errors.push('TRUSTVC_RPC_PROVIDER_URL is required.');
  if (!config.expectedChainId) errors.push('TRUSTVC_EXPECTED_CHAIN_ID must be a positive integer.');
  if (!ADDRESS_PATTERN.test(config.expectedTokenRegistry ?? '')) errors.push('TRUSTVC_EXPECTED_TOKEN_REGISTRY must be a 20-byte 0x-prefixed address.');
  if (!Array.isArray(config.trustedIssuerDids) || config.trustedIssuerDids.length === 0) {
    errors.push('TRUSTVC_TRUSTED_ISSUER_DIDS must contain at least one explicitly approved issuer DID.');
  }
  if (config.trustedIssuerDids?.some((did) => typeof did !== 'string' || !/^did:[a-z0-9]+:.+/.test(did))) {
    errors.push('Every trusted issuer entry must be a DID string.');
  }
  return errors;
}

export function extractIssuerId(document) {
  const issuer = document?.issuer;
  if (typeof issuer === 'string') return issuer;
  if (issuer && typeof issuer === 'object' && typeof issuer.id === 'string') return issuer.id;
  return null;
}

export function getTransferableRecordStatus(document) {
  const statuses = Array.isArray(document?.credentialStatus)
    ? document.credentialStatus
    : document?.credentialStatus
      ? [document.credentialStatus]
      : [];
  return statuses.find((status) => status && status.type === 'TransferableRecords') ?? null;
}

export function validateEnvelope(envelope, config) {
  const errors = [];
  if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) {
    return { ok: false, errors: ['Input envelope must be a JSON object.'] };
  }
  if (typeof envelope.ustn !== 'string' || !USTN_PATTERN.test(envelope.ustn)) {
    errors.push('USTN must match SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}; syntax validation does not prove it exists.');
  }
  if (envelope.documentFormat !== 'W3C_VC') {
    errors.push('This first PoC accepts only documentFormat W3C_VC. Other formats require separate, tested policies.');
  }
  if (!envelope.document || typeof envelope.document !== 'object' || Array.isArray(envelope.document)) {
    errors.push('document must contain the full signed W3C credential object.');
  }
  const document = envelope.document;
  if (document && typeof document === 'object') {
    if (!Array.isArray(document['@context']) || !document['@context'].length) errors.push('W3C VC @context must be a non-empty array.');
    const types = Array.isArray(document.type) ? document.type : [document.type];
    if (!types.includes('VerifiableCredential')) errors.push('document.type must include VerifiableCredential.');
    const issuerId = extractIssuerId(document);
    if (!issuerId) errors.push('document.issuer must be a DID string or an object containing id.');
    else if (!config.trustedIssuerDids.includes(issuerId)) errors.push('Document issuer is not in the configured trusted issuer allowlist.');
    const status = getTransferableRecordStatus(document);
    if (!status) errors.push('credentialStatus.type must include TransferableRecords for this eBL PoC.');
    else {
      if (!ADDRESS_PATTERN.test(status.tokenRegistry ?? '')) errors.push('TransferableRecords.tokenRegistry must be a 20-byte 0x-prefixed address.');
      else if (status.tokenRegistry.toLowerCase() !== config.expectedTokenRegistry.toLowerCase()) errors.push('Document Token Registry address does not match the independently configured expected registry.');
      const chainId = Number(status.tokenNetwork?.chainId);
      if (!Number.isSafeInteger(chainId) || chainId <= 0) errors.push('TransferableRecords.tokenNetwork.chainId must be a positive integer.');
      else if (chainId !== config.expectedChainId) errors.push('Document chain ID does not match the independently configured expected chain ID.');
      if (typeof status.tokenId !== 'string' || !/^(?:0x)?[0-9a-fA-F]+$/.test(status.tokenId)) errors.push('TransferableRecords.tokenId must be a hexadecimal string.');
    }
  }
  return { ok: errors.length === 0, errors };
}

function fragmentStatus(fragments, type, name) {
  return fragments.filter((fragment) => fragment?.type === type && (!name || fragment?.name === name));
}

export function evaluateFragments(fragments) {
  if (!Array.isArray(fragments)) {
    return { ok: false, errors: ['TrustVC did not return a verification-fragment array.'], checks: [] };
  }
  const errors = [];
  const integrity = fragmentStatus(fragments, 'DOCUMENT_INTEGRITY');
  const issuer = fragmentStatus(fragments, 'ISSUER_IDENTITY');
  const transferableRecord = fragmentStatus(fragments, 'DOCUMENT_STATUS', 'TransferableRecords');

  if (!integrity.some((fragment) => fragment.status === 'VALID')) errors.push('No DOCUMENT_INTEGRITY fragment returned VALID.');
  if (integrity.some((fragment) => ['INVALID', 'ERROR'].includes(fragment.status))) errors.push('A DOCUMENT_INTEGRITY fragment returned INVALID or ERROR.');
  if (!issuer.some((fragment) => fragment.status === 'VALID')) errors.push('No ISSUER_IDENTITY fragment returned VALID.');
  if (issuer.some((fragment) => ['INVALID', 'ERROR'].includes(fragment.status))) errors.push('An ISSUER_IDENTITY fragment returned INVALID or ERROR.');
  if (!transferableRecord.some((fragment) => fragment.status === 'VALID')) errors.push('The TransferableRecords DOCUMENT_STATUS fragment did not return VALID.');
  if (transferableRecord.some((fragment) => ['INVALID', 'ERROR'].includes(fragment.status))) errors.push('The TransferableRecords DOCUMENT_STATUS fragment returned INVALID or ERROR.');
  if (fragments.some((fragment) => ['INVALID', 'ERROR'].includes(fragment?.status))) errors.push('At least one TrustVC verification fragment returned INVALID or ERROR.');

  const checks = fragments.map((fragment) => ({
    type: typeof fragment?.type === 'string' ? fragment.type : 'UNKNOWN',
    name: typeof fragment?.name === 'string' ? fragment.name : 'UNKNOWN',
    status: ['VALID', 'INVALID', 'ERROR', 'SKIPPED'].includes(fragment?.status) ? fragment.status : 'UNKNOWN',
    reasonCode: fragment?.reason?.codeString ?? null,
    reason: typeof fragment?.reason?.message === 'string' ? fragment.reason.message : null,
  }));
  return { ok: errors.length === 0, errors: [...new Set(errors)], checks };
}


export function evaluateTemporalValidity(document, now = new Date()) {
  const checks = [];
  const lowerBound = document?.validFrom ?? document?.issuanceDate ?? null;
  const upperBound = document?.validUntil ?? document?.expirationDate ?? null;

  if (lowerBound !== null) {
    const date = new Date(lowerBound);
    if (Number.isNaN(date.getTime())) return { ok: false, checks, errors: ['Document validity start time is not a valid date.'] };
    checks.push({ field: document?.validFrom ? 'validFrom' : 'issuanceDate', result: date > now ? 'NOT_YET_VALID' : 'VALID' });
    if (date > now) return { ok: false, checks, errors: ['Document validity start time is in the future.'] };
  } else {
    checks.push({ field: 'validFrom/issuanceDate', result: 'NOT_PRESENT' });
  }

  if (upperBound !== null) {
    const date = new Date(upperBound);
    if (Number.isNaN(date.getTime())) return { ok: false, checks, errors: ['Document expiry time is not a valid date.'] };
    checks.push({ field: document?.validUntil ? 'validUntil' : 'expirationDate', result: date <= now ? 'EXPIRED' : 'VALID' });
    if (date <= now) return { ok: false, checks, errors: ['Document has expired.'] };
  } else {
    checks.push({ field: 'validUntil/expirationDate', result: 'NOT_PRESENT' });
  }

  return { ok: true, checks, errors: [] };
}

export function buildReport({ envelope, config, rpcChainId = null, sdkResult = null, preflightErrors = [], outcomeOverride = null, temporalCheck = null }) {
  const document = envelope?.document && typeof envelope.document === 'object' ? envelope.document : {};
  const status = getTransferableRecordStatus(document);
  const issuer = extractIssuerId(document);
  const fragments = sdkResult?.checks ?? [];
  const outcome = outcomeOverride ?? (preflightErrors.length
    ? 'REJECTED'
    : sdkResult?.ok
      ? 'VERIFIED'
      : 'REJECTED');
  return {
    schemaVersion: '1.0',
    mode: 'READ_ONLY_POC',
    generatedAt: new Date().toISOString(),
    ustn: typeof envelope?.ustn === 'string' ? envelope.ustn : null,
    document: {
      format: envelope?.documentFormat ?? null,
      externalDocumentId: typeof document.id === 'string' ? document.id : null,
      issuerDid: issuer,
      credentialStatusType: status?.type ?? null,
      tokenId: status?.tokenId ?? null,
      tokenRegistryAddress: status?.tokenRegistry ?? null,
      documentDeclaredChainId: Number.isSafeInteger(Number(status?.tokenNetwork?.chainId)) ? Number(status.tokenNetwork.chainId) : null,
    },
    verification: {
      outcome,
      preflightErrors,
      rpcChainId,
      fragments,
      verificationErrors: sdkResult?.errors ?? [],
      temporalValidity: temporalCheck ?? 'NOT_CHECKED',
    },
    stateBoundaries: {
      sgtxUstnExistence: 'NOT_CHECKED',
      currentHolder: 'NOT_CHECKED',
      currentBeneficiaryOrOwner: 'NOT_CHECKED',
      legalEffect: 'NOT_DETERMINED',
      customsState: 'NOT_CHECKED',
      bankSettlementState: 'NOT_CHECKED',
      cargoReleaseAuthorization: 'NOT_GRANTED',
    },
    reconciliation: {
      status: 'UNRESOLVED',
      reason: 'This PoC is not connected to the authoritative SGTX USTN lookup or reconciliation control plane. A syntax-valid USTN and verified external credential do not establish a MATCHED trade state.',
    },
    execution: {
      transactionsSent: false,
      registryWriteMethodsEnabled: false,
      productionEnabled: false,
      releaseAuthorized: false,
    },
  };
}

export function validateUstnFormat(ustn) {
  return typeof ustn === 'string' && USTN_PATTERN.test(ustn);
}

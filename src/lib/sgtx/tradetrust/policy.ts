// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Read-Only Verification Policy (TypeScript)
// ═══════════════════════════════════════════════════════════════════════════════
// Ported from the POC `policy.mjs`. This is the canonical TypeScript
// implementation used by the live API route. It preserves the exact same
// fail-closed policy, USTN syntax validation, trusted-issuer allowlist,
// token-registry/chain preflight, temporal-validity check, and fragment
// evaluation logic, with explicit TypeScript types and no `@ts-nocheck`.
//
// Architectural rules (SGTX mandate §6):
//   • The report's `stateBoundaries` fields are ALWAYS NOT_CHECKED.
//   • The report's `reconciliation.status` is ALWAYS UNRESOLVED.
//   • The report's `execution.transactionsSent` is ALWAYS false.
//   • The report's `execution.releaseAuthorized` is ALWAYS false.
//   • The report NEVER claims the holder/beneficiary/legal-effect/customs/
//     settlement state has been verified. Those require the SGTX Governor,
//     Loom, OPA, and canonical state model — which this endpoint does
//     NOT invoke for state mutation.
// ═══════════════════════════════════════════════════════════════════════════════

const USTN_PATTERN = /^SGTX-[A-Z]{2}-\d{2}-[A-Z0-9]{3,4}-\d+$/;
const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;
const TOKEN_ID_PATTERN = /^(?:0x)?[0-9a-fA-F]+$/;

export interface TradetrustConfig {
  mode: string;
  rpcProviderUrl: string;
  expectedChainId: number | null;
  expectedTokenRegistry: string;
  trustedIssuerDids: string[];
}

export interface TradetrustEnvelope {
  ustn: string;
  documentFormat: string;
  document: TradetrustDocument;
}

export interface TradetrustDocument {
  "@context"?: unknown;
  id?: string;
  type?: string | string[];
  issuer?: string | { id?: string };
  credentialSubject?: unknown;
  credentialStatus?: TransferableRecordStatus | TransferableRecordStatus[];
  validFrom?: string;
  issuanceDate?: string;
  validUntil?: string;
  expirationDate?: string;
  proof?: unknown;
}

export interface TransferableRecordStatus {
  type: string;
  tokenId: string;
  tokenRegistry: string;
  tokenNetwork?: { chain?: string; chainId?: number | string };
}

export interface VerificationFragmentLike {
  name?: string;
  type?: string;
  status?: string;
  data?: unknown;
  reason?: { codeString?: string; message?: string } | null;
}

export interface TemporalCheck {
  ok: boolean;
  checks: Array<{ field: string; result: string }>;
  errors: string[];
}

export interface FragmentEvaluation {
  ok: boolean;
  errors: string[];
  checks: Array<{
    type: string;
    name: string;
    status: string;
    reasonCode: string | null;
    reason: string | null;
  }>;
}

export interface PreflightResult {
  ok: boolean;
  errors: string[];
}

export interface VerificationReport {
  schemaVersion: "1.0";
  mode: "READ_ONLY_POC";
  generatedAt: string;
  ustn: string | null;
  document: {
    format: string | null;
    externalDocumentId: string | null;
    issuerDid: string | null;
    credentialStatusType: string | null;
    tokenId: string | null;
    tokenRegistryAddress: string | null;
    documentDeclaredChainId: number | null;
  };
  verification: {
    outcome: "VERIFIED" | "REJECTED" | "UNRESOLVED";
    preflightErrors: string[];
    rpcChainId: number | null;
    fragments: FragmentEvaluation["checks"];
    verificationErrors: string[];
    temporalValidity: TemporalCheck | "NOT_CHECKED";
  };
  stateBoundaries: {
    sgtxUstnExistence: "NOT_CHECKED";
    currentHolder: "NOT_CHECKED";
    currentBeneficiaryOrOwner: "NOT_CHECKED";
    legalEffect: "NOT_DETERMINED";
    customsState: "NOT_CHECKED";
    bankSettlementState: "NOT_CHECKED";
    cargoReleaseAuthorization: "NOT_GRANTED";
  };
  reconciliation: {
    status: "UNRESOLVED";
    reason: string;
  };
  execution: {
    transactionsSent: false;
    registryWriteMethodsEnabled: false;
    productionEnabled: false;
    releaseAuthorized: false;
  };
}

const RECONCILIATION_REASON =
  "This PoC is not connected to the authoritative SGTX USTN lookup or reconciliation control plane. A syntax-valid USTN and verified external credential do not establish a MATCHED trade state.";

export function parseConfig(
  env: Record<string, string | undefined> = process.env,
): TradetrustConfig {
  // Canonical defaults — env-overridable. Match the committed verifier config
  // (mini-services/tradetrust-verifier/.env) so the app-side policy pre-check
  // works without a duplicate copy of these public values in .env (which gets
  // wiped by sandbox recycle). See .env.example for override instructions.
  const trustedIssuerDids = (env.TRUSTVC_TRUSTED_ISSUER_DIDS ??
    "did:web:trustvc.github.io:did:1")
    .split(",")
    .map((item: string) => item.trim())
    .filter(Boolean);
  const chainIdText = (env.TRUSTVC_EXPECTED_CHAIN_ID ?? "137").trim();
  const expectedChainId = chainIdText ? Number(chainIdText) : null;
  return {
    mode: env.SGTX_TRADETRUST_MODE ?? "READ_ONLY_POC",
    rpcProviderUrl: (env.TRUSTVC_RPC_PROVIDER_URL ??
      "https://polygon-bor-rpc.publicnode.com").trim(),
    expectedChainId:
      Number.isSafeInteger(expectedChainId) && (expectedChainId as number) > 0
        ? expectedChainId
        : null,
    expectedTokenRegistry: (env.TRUSTVC_EXPECTED_TOKEN_REGISTRY ??
      "0x0961d9C2dA9a7105fDFC9DC4ec45951C024F88B0").trim(),
    trustedIssuerDids,
  };
}

export function validateConfig(config: TradetrustConfig): string[] {
  const errors: string[] = [];
  if (config.mode !== "READ_ONLY_POC")
    errors.push("SGTX_TRADETRUST_MODE must equal READ_ONLY_POC.");
  if (!config.rpcProviderUrl)
    errors.push("TRUSTVC_RPC_PROVIDER_URL is required.");
  if (!config.expectedChainId)
    errors.push("TRUSTVC_EXPECTED_CHAIN_ID must be a positive integer.");
  if (!ADDRESS_PATTERN.test(config.expectedTokenRegistry ?? ""))
    errors.push(
      "TRUSTVC_EXPECTED_TOKEN_REGISTRY must be a 20-byte 0x-prefixed address.",
    );
  if (
    !Array.isArray(config.trustedIssuerDids) ||
    config.trustedIssuerDids.length === 0
  ) {
    errors.push(
      "TRUSTVC_TRUSTED_ISSUER_DIDS must contain at least one explicitly approved issuer DID.",
    );
  }
  if (
    config.trustedIssuerDids.some(
      (did: string) => typeof did !== "string" || !/^did:[a-z0-9]+:.+/.test(did),
    )
  ) {
    errors.push("Every trusted issuer entry must be a DID string.");
  }
  return errors;
}

export function extractIssuerId(document: {
  issuer?: string | { id?: string };
}): string | null {
  const issuer = document?.issuer;
  if (typeof issuer === "string") return issuer;
  if (issuer && typeof issuer === "object" && typeof issuer.id === "string")
    return issuer.id;
  return null;
}

export function getTransferableRecordStatus(
  document: {
    credentialStatus?: TransferableRecordStatus | TransferableRecordStatus[];
  } | null,
): TransferableRecordStatus | null {
  if (!document) return null;
  const statuses = Array.isArray(document.credentialStatus)
    ? document.credentialStatus
    : document.credentialStatus
      ? [document.credentialStatus]
      : [];
  return (
    statuses.find((status) => status && status.type === "TransferableRecords") ??
    null
  );
}

export function validateUstnFormat(ustn: unknown): ustn is string {
  return typeof ustn === "string" && USTN_PATTERN.test(ustn);
}

export function validateEnvelope(
  envelope: unknown,
  config: TradetrustConfig,
): PreflightResult {
  const errors: string[] = [];
  if (!envelope || typeof envelope !== "object" || Array.isArray(envelope)) {
    return {
      ok: false,
      errors: ["Input envelope must be a JSON object."],
    };
  }
  const env = envelope as Partial<TradetrustEnvelope>;
  if (!validateUstnFormat(env.ustn)) {
    errors.push(
      "USTN must match SGTX-{COUNTRY}-{YEAR}-{TRADER}-{SEQ}; syntax validation does not prove it exists.",
    );
  }
  if (env.documentFormat !== "W3C_VC") {
    errors.push(
      "This first PoC accepts only documentFormat W3C_VC. Other formats require separate, tested policies.",
    );
  }
  const document = env.document;
  if (!document || typeof document !== "object" || Array.isArray(document)) {
    errors.push("document must contain the full signed W3C credential object.");
    return { ok: errors.length === 0, errors };
  }
  const ctx = document["@context"];
  if (!Array.isArray(ctx) || ctx.length === 0) {
    errors.push("W3C VC @context must be a non-empty array.");
  }
  const types = Array.isArray(document.type)
    ? document.type
    : document.type
      ? [document.type]
      : [];
  if (!types.includes("VerifiableCredential")) {
    errors.push('document.type must include "VerifiableCredential".');
  }
  const issuerId = extractIssuerId(
    document as { issuer?: string | { id?: string } },
  );
  if (!issuerId) {
    errors.push("document.issuer must be a DID string or an object containing id.");
  } else if (!config.trustedIssuerDids.includes(issuerId)) {
    errors.push(
      "Document issuer is not in the configured trusted issuer allowlist.",
    );
  }
  const status = getTransferableRecordStatus(
    document as {
      credentialStatus?: TransferableRecordStatus | TransferableRecordStatus[];
    },
  );
  if (!status) {
    errors.push(
      'credentialStatus.type must include "TransferableRecords" for this eBL PoC.',
    );
  } else {
    if (!ADDRESS_PATTERN.test(status.tokenRegistry ?? "")) {
      errors.push(
        "TransferableRecords.tokenRegistry must be a 20-byte 0x-prefixed address.",
      );
    } else if (
      status.tokenRegistry.toLowerCase() !==
      config.expectedTokenRegistry.toLowerCase()
    ) {
      errors.push(
        "Document Token Registry address does not match the independently configured expected registry.",
      );
    }
    const chainId = Number(status.tokenNetwork?.chainId);
    if (!Number.isSafeInteger(chainId) || chainId <= 0) {
      errors.push(
        "TransferableRecords.tokenNetwork.chainId must be a positive integer.",
      );
    } else if (chainId !== config.expectedChainId) {
      errors.push(
        "Document chain ID does not match the independently configured expected chain ID.",
      );
    }
    if (
      typeof status.tokenId !== "string" ||
      !TOKEN_ID_PATTERN.test(status.tokenId)
    ) {
      errors.push("TransferableRecords.tokenId must be a hexadecimal string.");
    }
  }
  if (!document.proof) {
    errors.push("Document has no proof field; it cannot be cryptographically verified.");
  }
  return { ok: errors.length === 0, errors };
}

function fragmentStatus(
  fragments: VerificationFragmentLike[],
  type: string,
  name?: string,
): VerificationFragmentLike[] {
  return fragments.filter(
    (fragment) =>
      fragment?.type === type && (!name || fragment?.name === name),
  );
}

/**
 * Evaluate the SDK's verification fragments against the SGTX fail-closed
 * policy. The mandatory checks are:
 *
 *   1. At least one DOCUMENT_INTEGRITY fragment with status VALID, and
 *      none with INVALID/ERROR.
 *   2. At least one ISSUER_IDENTITY fragment with status VALID, and
 *      none with INVALID/ERROR.
 *   3. The specifically-identified TransferableRecords DOCUMENT_STATUS
 *      fragment (name="TransferableRecords") must be VALID, and must
 *      not be INVALID/ERROR. A skipped or absent TransferableRecords
 *      fragment is NOT sufficient — even if a different DOCUMENT_STATUS
 *      fragment (e.g. W3CCredentialStatus) is VALID.
 *   4. No fragment of any type may have status INVALID or ERROR.
 *
 * This implements SGTX mandate §3 ("Tighten verification policy").
 */
export function evaluateFragments(
  fragments: unknown,
): FragmentEvaluation {
  if (!Array.isArray(fragments)) {
    return {
      ok: false,
      errors: ["TrustVC did not return a verification-fragment array."],
      checks: [],
    };
  }
  const errors: string[] = [];
  const typed = fragments as VerificationFragmentLike[];
  const integrity = fragmentStatus(typed, "DOCUMENT_INTEGRITY");
  const issuer = fragmentStatus(typed, "ISSUER_IDENTITY");
  const transferableRecord = fragmentStatus(
    typed,
    "DOCUMENT_STATUS",
    "TransferableRecords",
  );

  if (!integrity.some((f) => f.status === "VALID")) {
    errors.push("No DOCUMENT_INTEGRITY fragment returned VALID.");
  }
  if (integrity.some((f) => ["INVALID", "ERROR"].includes(f.status ?? ""))) {
    errors.push("A DOCUMENT_INTEGRITY fragment returned INVALID or ERROR.");
  }
  if (!issuer.some((f) => f.status === "VALID")) {
    errors.push("No ISSUER_IDENTITY fragment returned VALID.");
  }
  if (issuer.some((f) => ["INVALID", "ERROR"].includes(f.status ?? ""))) {
    errors.push("An ISSUER_IDENTITY fragment returned INVALID or ERROR.");
  }
  if (!transferableRecord.some((f) => f.status === "VALID")) {
    errors.push(
      'The "TransferableRecords" DOCUMENT_STATUS fragment did not return VALID.',
    );
  }
  if (
    transferableRecord.some((f) => ["INVALID", "ERROR"].includes(f.status ?? ""))
  ) {
    errors.push(
      'The "TransferableRecords" DOCUMENT_STATUS fragment returned INVALID or ERROR.',
    );
  }
  if (typed.some((f) => ["INVALID", "ERROR"].includes(f?.status ?? ""))) {
    errors.push(
      "At least one TrustVC verification fragment returned INVALID or ERROR.",
    );
  }

  const checks = typed.map((fragment) => ({
    type: typeof fragment?.type === "string" ? fragment.type : "UNKNOWN",
    name: typeof fragment?.name === "string" ? fragment.name : "UNKNOWN",
    status: ["VALID", "INVALID", "ERROR", "SKIPPED"].includes(fragment?.status ?? "")
      ? (fragment.status as string)
      : "UNKNOWN",
    reasonCode: fragment?.reason?.codeString ?? null,
    reason:
      typeof fragment?.reason?.message === "string"
        ? fragment.reason.message
        : null,
  }));
  return {
    ok: errors.length === 0,
    // Use Array.from() instead of [...set] spread to avoid requiring
    // --downlevelIteration or target >= es2015 (TS2802).
    errors: Array.from(new Set(errors)),
    checks,
  };
}

export function evaluateTemporalValidity(
  document: {
    validFrom?: string;
    issuanceDate?: string;
    validUntil?: string;
    expirationDate?: string;
  },
  now: Date = new Date(),
): TemporalCheck {
  const checks: TemporalCheck["checks"] = [];
  const errors: string[] = [];
  const lowerBound = document?.validFrom ?? document?.issuanceDate ?? null;
  const upperBound = document?.validUntil ?? document?.expirationDate ?? null;

  if (lowerBound !== null && lowerBound !== undefined) {
    const date = new Date(lowerBound);
    if (Number.isNaN(date.getTime())) {
      return {
        ok: false,
        checks,
        errors: ["Document validity start time is not a valid date."],
      };
    }
    checks.push({
      field: document?.validFrom ? "validFrom" : "issuanceDate",
      result: date > now ? "NOT_YET_VALID" : "VALID",
    });
    if (date > now) {
      return {
        ok: false,
        checks,
        errors: ["Document validity start time is in the future."],
      };
    }
  } else {
    checks.push({ field: "validFrom/issuanceDate", result: "NOT_PRESENT" });
  }

  if (upperBound !== null && upperBound !== undefined) {
    const date = new Date(upperBound);
    if (Number.isNaN(date.getTime())) {
      return {
        ok: false,
        checks,
        errors: ["Document expiry time is not a valid date."],
      };
    }
    checks.push({
      field: document?.validUntil ? "validUntil" : "expirationDate",
      result: date <= now ? "EXPIRED" : "VALID",
    });
    if (date <= now) {
      return {
        ok: false,
        checks,
        errors: ["Document has expired."],
      };
    }
  } else {
    checks.push({ field: "validUntil/expirationDate", result: "NOT_PRESENT" });
  }

  return { ok: true, checks, errors };
}

export interface BuildReportParams {
  envelope: Partial<TradetrustEnvelope> | null;
  config: TradetrustConfig | null;
  rpcChainId?: number | null;
  sdkResult?: {
    ok: boolean;
    errors: string[];
    checks: FragmentEvaluation["checks"];
    sdkVersion?: string;
  } | null;
  preflightErrors?: string[];
  outcomeOverride?: "VERIFIED" | "REJECTED" | "UNRESOLVED" | null;
  temporalCheck?: TemporalCheck | null;
}

export function buildReport(params: BuildReportParams): VerificationReport {
  const {
    envelope,
    config,
    rpcChainId = null,
    sdkResult = null,
    preflightErrors = [],
    outcomeOverride = null,
    temporalCheck = null,
  } = params;
  const document =
    envelope?.document && typeof envelope.document === "object"
      ? (envelope.document as TradetrustDocument)
      : ({} as TradetrustDocument);
  const status = getTransferableRecordStatus(document);
  const issuer = extractIssuerId(document as { issuer?: string | { id?: string } });
  const fragments = sdkResult?.checks ?? [];
  const outcome: VerificationReport["verification"]["outcome"] =
    outcomeOverride ??
    (preflightErrors.length
      ? "REJECTED"
      : sdkResult?.ok
        ? "VERIFIED"
        : "REJECTED");
  return {
    schemaVersion: "1.0",
    mode: "READ_ONLY_POC",
    generatedAt: new Date().toISOString(),
    ustn: typeof envelope?.ustn === "string" ? envelope.ustn : null,
    document: {
      format: envelope?.documentFormat ?? null,
      externalDocumentId: typeof document.id === "string" ? document.id : null,
      issuerDid: issuer,
      credentialStatusType: status?.type ?? null,
      tokenId: status?.tokenId ?? null,
      tokenRegistryAddress: status?.tokenRegistry ?? null,
      documentDeclaredChainId: Number.isSafeInteger(
        Number(status?.tokenNetwork?.chainId),
      )
        ? Number(status?.tokenNetwork?.chainId)
        : null,
    },
    verification: {
      outcome,
      preflightErrors,
      rpcChainId,
      fragments,
      verificationErrors: sdkResult?.errors ?? [],
      temporalValidity: temporalCheck ?? "NOT_CHECKED",
    },
    stateBoundaries: {
      sgtxUstnExistence: "NOT_CHECKED",
      currentHolder: "NOT_CHECKED",
      currentBeneficiaryOrOwner: "NOT_CHECKED",
      legalEffect: "NOT_DETERMINED",
      customsState: "NOT_CHECKED",
      bankSettlementState: "NOT_CHECKED",
      cargoReleaseAuthorization: "NOT_GRANTED",
    },
    reconciliation: {
      status: "UNRESOLVED",
      reason: RECONCILIATION_REASON,
    },
    execution: {
      transactionsSent: false,
      registryWriteMethodsEnabled: false,
      productionEnabled: false,
      releaseAuthorized: false,
    },
  };
}

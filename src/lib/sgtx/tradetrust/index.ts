// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Read-Only Verification Runner (TypeScript, canonical entry)
// ═══════════════════════════════════════════════════════════════════════════════
// This is the live TypeScript implementation used by the SGTX API route
// `POST /api/sgtx/tradetrust/verify`. It replaces the prior fabricated
// `verifyWithTrustVC()` stub that always threw "TrustVC SDK not available
// in this environment" (see SGTX P0 remediation mandate §2).
//
// What this runner does:
//   1. Validates the SGTX-side configuration (mode, RPC, chain, registry,
//      trusted-issuer allowlist).
//   2. Validates the envelope's USTN syntax, document format, issuer
//      allowlist membership, TransferableRecords status, token-registry
//      address, chain ID, and tokenId BEFORE any network call.
//   3. Validates the document's temporal validity (validFrom / validUntil).
//   4. Performs a single read-only `eth_chainId` RPC call and compares the
//      observed chain ID with the expected chain ID. Aborts on mismatch.
//   5. Invokes the real `@trustvc/trustvc` SDK's `verifyDocument()`.
//   6. Evaluates the returned fragments against the fail-closed policy:
//      VALID DOCUMENT_INTEGRITY + VALID ISSUER_IDENTITY + VALID
//      TransferableRecords DOCUMENT_STATUS + no INVALID/ERROR fragment.
//   7. Returns a structured report. The report's `stateBoundaries`,
//      `reconciliation`, and `execution` fields are constrained so the
//      endpoint can NEVER claim holder/beneficiary/legal-effect/customs/
//      settlement/release state was verified. Those require the SGTX
//      Governor, Loom, OPA, WasmEdge, and canonical state model — which
//      this endpoint does not invoke for state mutation (SGTX mandate §6).
//
// Adapter injection:
//   The runner accepts optional `adapters` so unit/integration tests can
//   substitute the RPC check and the TrustVC SDK call at the SDK boundary.
//   In production, the route passes no adapters — the runner uses the real
//   `readRpcChainId` (typed fetch wrapper) and the real `verifyWithTrustVC`
//   (which calls `import { verifyDocument } from "@trustvc/trustvc"`).
// ═══════════════════════════════════════════════════════════════════════════════
import {
  buildReport,
  evaluateFragments,
  evaluateTemporalValidity,
  parseConfig,
  validateConfig,
  validateEnvelope,
  type TradetrustConfig,
  type TradetrustEnvelope,
  type VerificationReport,
} from "./policy";
import { readRpcChainId } from "./rpc";
import { verifyWithTrustVC, type VerifyWithTrustVCResult } from "./trustvc-adapter";

export interface VerificationAdapters {
  readRpcChainId?: typeof readRpcChainId;
  verifyWithTrustVC?: typeof verifyWithTrustVC;
}

export interface RunnerResult {
  exitCode: number;
  report: VerificationReport;
  // Audit-safe summary (no full document content). The route records only
  // this summary in the activity log; the full report is returned to the
  // caller but never persisted verbatim.
  auditSummary: {
    ustn: string | null;
    outcome: VerificationReport["verification"]["outcome"];
    issuerDid: string | null;
    tokenRegistryAddress: string | null;
    documentDeclaredChainId: number | null;
    rpcChainId: number | null;
    sdkVersion: string | null;
    fragmentCount: number;
    verificationErrors: string[];
    preflightErrors: string[];
  };
}

export async function runReadOnlyVerification(
  envelope: unknown,
  env: Record<string, string | undefined> = process.env,
  adapters: VerificationAdapters = {},
): Promise<RunnerResult> {
  const config: TradetrustConfig = parseConfig(env);
  const configErrors = validateConfig(config);
  if (configErrors.length) {
    const report = buildReport({
      envelope: envelope as Partial<TradetrustEnvelope> | null,
      config,
      preflightErrors: configErrors,
      outcomeOverride: "UNRESOLVED",
    });
    return { exitCode: 2, report, auditSummary: summarize(envelope, report) };
  }

  const envelopeResult = validateEnvelope(envelope, config);
  if (!envelopeResult.ok) {
    const report = buildReport({
      envelope: envelope as Partial<TradetrustEnvelope> | null,
      config,
      preflightErrors: envelopeResult.errors,
      outcomeOverride: "REJECTED",
    });
    return { exitCode: 1, report, auditSummary: summarize(envelope, report) };
  }

  const typedEnvelope = envelope as TradetrustEnvelope;
  const temporalCheck = evaluateTemporalValidity(typedEnvelope.document);
  if (!temporalCheck.ok) {
    const report = buildReport({
      envelope: typedEnvelope,
      config,
      preflightErrors: temporalCheck.errors,
      outcomeOverride: "REJECTED",
      temporalCheck,
    });
    return { exitCode: 1, report, auditSummary: summarize(envelope, report) };
  }

  const checkChain = adapters.readRpcChainId ?? readRpcChainId;
  const verifyDoc = adapters.verifyWithTrustVC ?? verifyWithTrustVC;

  let rpcChainId: number;
  try {
    rpcChainId = await checkChain(config.rpcProviderUrl);
  } catch {
    const report = buildReport({
      envelope: typedEnvelope,
      config,
      preflightErrors: [
        "RPC chain identity check failed; no TrustVC verification was attempted.",
      ],
      outcomeOverride: "UNRESOLVED",
      temporalCheck,
    });
    return { exitCode: 1, report, auditSummary: summarize(envelope, report) };
  }
  if (rpcChainId !== config.expectedChainId) {
    const report = buildReport({
      envelope: typedEnvelope,
      config,
      rpcChainId,
      preflightErrors: [
        "RPC endpoint chain ID differs from configured expected chain ID; no TrustVC verification was attempted.",
      ],
      outcomeOverride: "UNRESOLVED",
      temporalCheck,
    });
    return {
      exitCode: 1,
      report,
      auditSummary: summarize(envelope, report),
    };
  }

  let sdkResult: VerifyWithTrustVCResult;
  try {
    sdkResult = await verifyDoc(typedEnvelope.document, config.rpcProviderUrl);
  } catch (err: unknown) {
    // The adapter normally catches SDK errors and returns ok:false. This
    // outer catch handles the case where the adapter itself fails to
    // load (e.g. SDK import error — fail-closed by construction). We
    // never claim VERIFIED.
    const message = err instanceof Error ? err.message : String(err);
    const report = buildReport({
      envelope: typedEnvelope,
      config,
      rpcChainId,
      preflightErrors: [
        `TrustVC verification failed unexpectedly: ${message}. Sensitive document content was not logged.`,
      ],
      outcomeOverride: "UNRESOLVED",
      temporalCheck,
    });
    return { exitCode: 1, report, auditSummary: summarize(envelope, report) };
  }

  // Defensive: re-evaluate fragments in case the adapter's own evaluation
  // diverges from the canonical policy. This is a belt-and-braces measure
  // — if the SDK returns a fragment array the adapter evaluated as ok but
  // our re-evaluation disagrees, the stricter result wins.
  const evaluated = sdkResult.checks.length
    ? evaluateFragments(
        sdkResult.checks.map((c) => ({
          name: c.name,
          type: c.type,
          status: c.status,
          reason: c.reasonCode
            ? { codeString: c.reasonCode, message: c.reason ?? undefined }
            : c.reason
              ? { message: c.reason }
              : null,
        })),
      )
    : { ok: false, errors: ["TrustVC SDK returned no fragments."], checks: [] };

  const finalOk = sdkResult.ok && evaluated.ok;
  const finalErrors = [
    ...sdkResult.errors,
    ...evaluated.errors.filter(
      (e) => !sdkResult.errors.includes(e),
    ),
  ];
  const report = buildReport({
    envelope: typedEnvelope,
    config,
    rpcChainId,
    sdkResult: {
      ok: finalOk,
      errors: finalErrors,
      checks: sdkResult.checks,
      sdkVersion: sdkResult.sdkVersion,
    },
    temporalCheck,
  });
  return {
    exitCode: finalOk ? 0 : 1,
    report,
    auditSummary: summarize(envelope, report),
  };
}

function summarize(
  envelope: unknown,
  report: VerificationReport,
): RunnerResult["auditSummary"] {
  // Audit-safe summary — no full document content, no proof, no
  // credentialSubject. Only identity-classifying fields and the outcome.
  return {
    ustn: report.ustn,
    outcome: report.verification.outcome,
    issuerDid: report.document.issuerDid,
    tokenRegistryAddress: report.document.tokenRegistryAddress,
    documentDeclaredChainId: report.document.documentDeclaredChainId,
    rpcChainId: report.verification.rpcChainId,
    sdkVersion:
      (report as VerificationReport & { sdkVersion?: string }).sdkVersion ??
      null,
    fragmentCount: report.verification.fragments.length,
    verificationErrors: report.verification.verificationErrors,
    preflightErrors: report.verification.preflightErrors,
  };
}

// Re-export the policy types and helpers for direct testing.
export {
  buildReport,
  evaluateFragments,
  evaluateTemporalValidity,
  getTransferableRecordStatus,
  parseConfig,
  validateConfig,
  validateEnvelope,
  validateUstnFormat,
  extractIssuerId,
} from "./policy";
export { readRpcChainId } from "./rpc";
export { verifyWithTrustVC } from "./trustvc-adapter";
export type {
  TradetrustConfig,
  TradetrustEnvelope,
  TradetrustDocument,
  TransferableRecordStatus,
  VerificationFragmentLike,
  TemporalCheck,
  FragmentEvaluation,
  PreflightResult,
  VerificationReport,
} from "./policy";
export type { VerifyWithTrustVCResult } from "./trustvc-adapter";

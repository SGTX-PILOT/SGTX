import {
  buildReport,
  parseConfig,
  evaluateTemporalValidity,
  validateConfig,
  validateEnvelope,
} from './policy.mjs';

export async function runReadOnlyVerification(envelope, env = process.env, adapters = {}) {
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

  const checkChain = adapters.readRpcChainId;
  const verifyDoc = adapters.verifyWithTrustVC;
  if (typeof checkChain !== 'function' || typeof verifyDoc !== 'function') {
    return {
      exitCode: 2,
      report: buildReport({ envelope, config, preflightErrors: ['Verification adapters are not configured.'], outcomeOverride: 'UNRESOLVED' }),
    };
  }

  let rpcChainId;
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

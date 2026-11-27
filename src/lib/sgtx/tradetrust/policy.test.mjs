import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildReport,
  evaluateFragments,
  evaluateTemporalValidity,
  getTransferableRecordStatus,
  parseConfig,
  validateConfig,
  validateEnvelope,
} from './policy.mjs';
import { runReadOnlyVerification } from './runner.mjs';
import { readRpcChainId } from './rpc.mjs';

const registry = '0x1234567890abcdef1234567890abcdef12345678';
const issuer = 'did:web:carrier.example:issuer:1';
const env = {
  SGTX_TRADETRUST_MODE: 'READ_ONLY_POC',
  TRUSTVC_RPC_PROVIDER_URL: 'https://rpc.example.test',
  TRUSTVC_EXPECTED_CHAIN_ID: '11155111',
  TRUSTVC_EXPECTED_TOKEN_REGISTRY: registry,
  TRUSTVC_TRUSTED_ISSUER_DIDS: issuer,
};
const document = {
  '@context': ['https://www.w3.org/ns/credentials/v2'],
  id: 'urn:example:ebl:123',
  type: ['VerifiableCredential', 'ElectronicBillOfLadingCredential'],
  issuer,
  credentialSubject: { type: ['ElectronicBillOfLading'] },
  credentialStatus: {
    type: 'TransferableRecords',
    tokenId: 'ab1234',
    tokenRegistry: registry,
    tokenNetwork: { chainId: 11155111 },
  },
  validFrom: '2026-01-01T00:00:00Z',
  validUntil: '2027-01-01T00:00:00Z',
  proof: { type: 'DataIntegrityProof' },
};
const envelope = { ustn: 'SGTX-EG-26-F3A-1', documentFormat: 'W3C_VC', document };
const validFragments = [
  { type: 'DOCUMENT_INTEGRITY', name: 'ECDSAW3CSignatureIntegrity', status: 'VALID' },
  { type: 'DOCUMENT_INTEGRITY', name: 'W3CSignatureIntegrity', status: 'SKIPPED' },
  { type: 'ISSUER_IDENTITY', name: 'W3CIssuerIdentity', status: 'VALID' },
  { type: 'DOCUMENT_STATUS', name: 'TransferableRecords', status: 'VALID' },
  { type: 'DOCUMENT_STATUS', name: 'W3CCredentialStatus', status: 'SKIPPED' },
];

function adapters(overrides = {}) {
  return {
    readRpcChainId: async () => 11155111,
    verifyWithTrustVC: async () => ({ ok: true, errors: [], checks: validFragments.map((f) => ({ ...f })) }),
    ...overrides,
  };
}

test('configuration requires explicit read-only mode, RPC, network, registry and issuer allowlist', () => {
  assert.deepEqual(validateConfig(parseConfig(env)), []);
  assert.ok(validateConfig(parseConfig({})).length >= 5);
});

test('accepts format-valid USTN and configured W3C TransferableRecords envelope', () => {
  assert.equal(validateEnvelope(envelope, parseConfig(env)).ok, true);
  assert.equal(evaluateTemporalValidity(document, new Date('2026-10-27T00:00:00Z')).ok, true);
});

test('rejects an expired or future-dated credential before SDK verification', () => {
  const expired = { ...document, validUntil: '2026-01-01T00:00:00Z' };
  assert.equal(evaluateTemporalValidity(expired, new Date('2026-10-27T00:00:00Z')).ok, false);
  const future = { ...document, validFrom: '2027-01-01T00:00:00Z' };
  assert.equal(evaluateTemporalValidity(future, new Date('2026-10-27T00:00:00Z')).ok, false);
});

test('does not mistake USTN syntax validity for SGTX existence', () => {
  const report = buildReport({ envelope, config: parseConfig(env), sdkResult: { ok: true, checks: validFragments } });
  assert.equal(report.reconciliation.status, 'UNRESOLVED');
  assert.equal(report.stateBoundaries.sgtxUstnExistence, 'NOT_CHECKED');
});

test('rejects wrong document registry before making an SDK call', async () => {
  const badEnvelope = structuredClone(envelope);
  badEnvelope.document.credentialStatus.tokenRegistry = '0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
  let called = false;
  const result = await runReadOnlyVerification(badEnvelope, env, adapters({ verifyWithTrustVC: async () => { called = true; return { ok: true, checks: validFragments }; } }));
  assert.equal(result.exitCode, 1);
  assert.equal(called, false);
  assert.equal(result.report.verification.outcome, 'REJECTED');
});

test('rejects issuer not on explicit allowlist before SDK invocation', async () => {
  const badEnvelope = structuredClone(envelope);
  badEnvelope.document.issuer = 'did:web:unknown.example:issuer';
  let called = false;
  const result = await runReadOnlyVerification(badEnvelope, env, adapters({ verifyWithTrustVC: async () => { called = true; return { ok: true, checks: validFragments }; } }));
  assert.equal(result.exitCode, 1);
  assert.equal(called, false);
});

test('refuses to call SDK when RPC resolves to wrong chain', async () => {
  let called = false;
  const result = await runReadOnlyVerification(envelope, env, adapters({ readRpcChainId: async () => 1, verifyWithTrustVC: async () => { called = true; return { ok: true, checks: validFragments }; } }));
  assert.equal(result.exitCode, 1);
  assert.equal(called, false);
  assert.match(result.report.verification.preflightErrors[0], /chain ID/);
});

test('requires valid integrity, issuer identity and TransferableRecords status', () => {
  const noTransferableStatus = evaluateFragments(validFragments.filter((f) => f.name !== 'TransferableRecords'));
  assert.equal(noTransferableStatus.ok, false);
  assert.ok(noTransferableStatus.errors.some((e) => e.includes('TransferableRecords')));
  const skippedIssuer = evaluateFragments(validFragments.map((f) => f.type === 'ISSUER_IDENTITY' ? { ...f, status: 'SKIPPED' } : f));
  assert.equal(skippedIssuer.ok, false);
});

test('any INVALID or ERROR fragment blocks acceptance', () => {
  const result = evaluateFragments([...validFragments, { type: 'DOCUMENT_STATUS', name: 'W3CCredentialStatus', status: 'ERROR' }]);
  assert.equal(result.ok, false);
});

test('skipped non-applicable checks are recorded but never counted as VALID', () => {
  const result = evaluateFragments(validFragments);
  assert.equal(result.ok, true);
  assert.ok(result.checks.some((f) => f.status === 'SKIPPED'));
  assert.ok(!result.checks.some((f) => f.status === 'SKIPPED' && f.name === 'TransferableRecords'));
});

test('output never authorizes release or claims holder/beneficiary state was checked', () => {
  const report = buildReport({ envelope, config: parseConfig(env), sdkResult: { ok: true, checks: validFragments } });
  assert.equal(report.execution.transactionsSent, false);
  assert.equal(report.execution.releaseAuthorized, false);
  assert.equal(report.stateBoundaries.currentHolder, 'NOT_CHECKED');
  assert.equal(report.stateBoundaries.currentBeneficiaryOrOwner, 'NOT_CHECKED');
  assert.equal(report.stateBoundaries.cargoReleaseAuthorization, 'NOT_GRANTED');
});

test('extracts only explicit TransferableRecords status and preserves token id as its own field', () => {
  assert.equal(getTransferableRecordStatus(document).tokenId, 'ab1234');
  const report = buildReport({ envelope, config: parseConfig(env), sdkResult: { ok: true, checks: validFragments } });
  assert.equal(report.document.tokenId, 'ab1234');
  assert.equal(report.document.externalDocumentId, 'urn:example:ebl:123');
  assert.notEqual(report.document.tokenId, report.document.externalDocumentId);
});

test('a missing configuration is unresolved and causes no network or SDK call', async () => {
  let called = false;
  const result = await runReadOnlyVerification(envelope, {}, adapters({ readRpcChainId: async () => { called = true; return 11155111; } }));
  assert.equal(result.exitCode, 2);
  assert.equal(called, false);
  assert.equal(result.report.reconciliation.status, 'UNRESOLVED');
  assert.equal(result.report.verification.outcome, 'UNRESOLVED');
});


test('read-only RPC chain check parses a valid eth_chainId response', async () => {
  const chainId = await readRpcChainId('https://rpc.example.test', async (url, options) => {
    assert.equal(url, 'https://rpc.example.test');
    assert.equal(options.method, 'POST');
    assert.match(options.body, /eth_chainId/);
    return { ok: true, status: 200, json: async () => ({ jsonrpc: '2.0', id: 1, result: '0xaa36a7' }) };
  });
  assert.equal(chainId, 11155111);
});

test('read-only RPC chain check rejects HTTP, JSON-RPC and malformed responses', async () => {
  await assert.rejects(() => readRpcChainId('https://rpc.example.test', async () => ({ ok: false, status: 503, json: async () => ({}) })), /HTTP 503/);
  await assert.rejects(() => readRpcChainId('https://rpc.example.test', async () => ({ ok: true, status: 200, json: async () => ({ error: { message: 'failure' } }) })), /JSON-RPC error/);
  await assert.rejects(() => readRpcChainId('https://rpc.example.test', async () => ({ ok: true, status: 200, json: async () => ({ result: 'not-a-chain-id' }) })), /valid eth_chainId/);
});

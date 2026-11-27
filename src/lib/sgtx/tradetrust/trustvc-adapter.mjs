import { verifyDocument } from '@trustvc/trustvc';
import { evaluateFragments } from './policy.mjs';

/** Read-only SDK adapter. It does not import registry contract factories or signers. */
export async function verifyWithTrustVC(document, rpcProviderUrl) {
  const fragments = await verifyDocument(document, { rpcProviderUrl });
  return evaluateFragments(fragments);
}

/** Read-only JSON-RPC network identity check; no signer or transaction methods are used. */
export async function readRpcChainId(rpcProviderUrl, fetchImpl = fetch) {
  const response = await fetchImpl(rpcProviderUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`RPC chain check failed with HTTP ${response.status}.`);
  const payload = await response.json();
  if (payload?.error) throw new Error('RPC chain check returned a JSON-RPC error.');
  if (typeof payload?.result !== 'string' || !/^0x[0-9a-fA-F]+$/.test(payload.result)) {
    throw new Error('RPC endpoint did not return a valid eth_chainId result.');
  }
  return Number.parseInt(payload.result.slice(2), 16);
}

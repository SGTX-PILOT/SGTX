// ═══════════════════════════════════════════════════════════════════════════════
// SGTX–TradeTrust Read-Only RPC Chain-Identity Check (TypeScript)
// ═══════════════════════════════════════════════════════════════════════════════
// Issues a single `eth_chainId` JSON-RPC call (read-only — no signer, no
// transaction methods, no account access). The returned chain ID is
// compared against the independently-configured expected chain ID. If
// they differ, verification is aborted before any SDK call is made.
//
// Fail-closed:
//   • HTTP failure → throws
//   • Non-JSON body → throws
//   • JSON-RPC error → throws
//   • Malformed `result` (not a 0x-prefixed hex) → throws
//   • Network timeout (8s) → throws
//
// All throws are caught by the runner and converted to outcome=UNRESOLVED.
// ═══════════════════════════════════════════════════════════════════════════════

export type FetchLike = typeof fetch;

export async function readRpcChainId(
  rpcProviderUrl: string,
  fetchImpl: FetchLike = fetch,
): Promise<number> {
  const response = await fetchImpl(rpcProviderUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "eth_chainId",
      params: [],
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`RPC chain check failed with HTTP ${response.status}.`);
  }
  const payload = (await response.json()) as {
    result?: unknown;
    error?: unknown;
  };
  if (payload?.error) {
    throw new Error("RPC chain check returned a JSON-RPC error.");
  }
  if (
    typeof payload?.result !== "string" ||
    !/^0x[0-9a-fA-F]+$/.test(payload.result)
  ) {
    throw new Error(
      "RPC endpoint did not return a valid eth_chainId result.",
    );
  }
  return Number.parseInt(payload.result.slice(2), 16);
}

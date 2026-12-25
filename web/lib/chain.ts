// Kept import-free so node --test can run it directly; values mirror config.ts.
export const CHAIN_ID = 97;
export const CHAIN_ID_HEX = "0x61";

export type EthProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

export const BSC_TESTNET_PARAMS = {
  chainId: CHAIN_ID_HEX,
  chainName: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "Test BNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: ["https://data-seed-prebsc-1-s1.binance.org:8545"],
  blockExplorerUrls: ["https://testnet.bscscan.com"],
};

export type EnsureChainResult =
  | { ok: true; chainId: number }
  | { ok: false; chainId: number | null; reason: "rejected" | "pending" | "failed"; code?: number };

const codeOf = (e: unknown): number | undefined =>
  typeof e === "object" && e !== null && "code" in e
    ? Number((e as { code: unknown }).code)
    : undefined;

export async function readChainId(eth: EthProvider): Promise<number | null> {
  try {
    const c = await eth.request({ method: "eth_chainId" });
    const n = parseInt(c as string, 16);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

/**
 * Get the wallet onto BSC testnet. Never throws: a rejected switch is a
 * normal user choice, not a failed connection, so callers keep the address
 * and show a Switch network CTA instead of a dead error.
 */
export async function ensureBscTestnet(eth: EthProvider): Promise<EnsureChainResult> {
  const before = await readChainId(eth);
  if (before === CHAIN_ID) return { ok: true, chainId: CHAIN_ID };

  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: CHAIN_ID_HEX }],
    });
  } catch (e) {
    const code = codeOf(e);
    if (code === 4902) {
      // Chain not in the wallet yet: add it (MetaMask switches on add),
      // then verify, and switch explicitly if it did not.
      try {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [BSC_TESTNET_PARAMS],
        });
      } catch (addErr) {
        const addCode = codeOf(addErr);
        return {
          ok: false,
          chainId: await readChainId(eth),
          reason: addCode === 4001 ? "rejected" : addCode === -32002 ? "pending" : "failed",
          code: addCode,
        };
      }
      if ((await readChainId(eth)) !== CHAIN_ID) {
        try {
          await eth.request({
            method: "wallet_switchEthereumChain",
            params: [{ chainId: CHAIN_ID_HEX }],
          });
        } catch (switchErr) {
          const switchCode = codeOf(switchErr);
          return {
            ok: false,
            chainId: await readChainId(eth),
            reason: switchCode === 4001 ? "rejected" : switchCode === -32002 ? "pending" : "failed",
            code: switchCode,
          };
        }
      }
    } else {
      return {
        ok: false,
        chainId: await readChainId(eth),
        reason: code === 4001 ? "rejected" : code === -32002 ? "pending" : "failed",
        code,
      };
    }
  }

  const after = await readChainId(eth);
  return after === CHAIN_ID
    ? { ok: true, chainId: CHAIN_ID }
    : { ok: false, chainId: after, reason: "failed" };
}

export function switchErrorMessage(reason: "rejected" | "pending" | "failed"): string {
  if (reason === "rejected")
    return "Wallet connected, but the network switch was rejected. Tap Switch network and approve it in your wallet.";
  if (reason === "pending")
    return "Wallet connected. A wallet request is already open, approve it there, then tap Switch network if needed.";
  return "Wallet connected, but switching network failed. Tap Switch network to try again.";
}

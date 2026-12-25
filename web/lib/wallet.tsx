"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { CHAIN_ID_HEX, RPC_URL } from "./config";

type Eth = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...a: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...a: unknown[]) => void) => void;
};
export function injected(): Eth | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { ethereum?: Eth }).ethereum;
}

type WalletState = {
  address: string | null;
  chainId: number | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<string | null>;
};
const Ctx = createContext<WalletState>({
  address: null, chainId: null, connecting: false, error: null, connect: async () => null,
});
export const useWallet = () => useContext(Ctx);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const eth = injected();
    if (!eth) return;
    eth.request({ method: "eth_accounts" }).then((a) => {
      const list = a as string[];
      if (list?.[0]) setAddress(list[0]);
    }).catch(() => {});
    eth.request({ method: "eth_chainId" }).then((c) => setChainId(parseInt(c as string, 16))).catch(() => {});
    const onAccounts = (...a: unknown[]) => setAddress(((a[0] as string[])?.[0]) ?? null);
    const onChain = (...a: unknown[]) => setChainId(parseInt(a[0] as string, 16));
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => { eth.removeListener?.("accountsChanged", onAccounts); eth.removeListener?.("chainChanged", onChain); };
  }, []);

  const connect = useCallback(async () => {
    const eth = injected();
    if (!eth) { setError("No browser wallet found. Install MetaMask or another injected wallet."); return null; }
    setConnecting(true); setError(null);
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      const account = accounts?.[0] ?? null;
      setAddress(account);
      try {
        await eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_ID_HEX }] });
      } catch (e) {
        const code = (e as { code?: number })?.code;
        if (code === 4902) {
          await eth.request({ method: "wallet_addEthereumChain", params: [{
            chainId: CHAIN_ID_HEX, chainName: "BNB Smart Chain Testnet",
            nativeCurrency: { name: "Test BNB", symbol: "tBNB", decimals: 18 },
            rpcUrls: [RPC_URL], blockExplorerUrls: ["https://testnet.bscscan.com"],
          }]});
        } else throw e;
      }
      setChainId(97);
      return account;
    } catch {
      setError("Wallet connection was cancelled or failed. Nothing was signed.");
      return null;
    } finally { setConnecting(false); }
  }, []);

  return <Ctx.Provider value={{ address, chainId, connecting, error, connect }}>{children}</Ctx.Provider>;
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

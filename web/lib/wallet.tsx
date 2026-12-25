"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { ensureBscTestnet, readChainId, switchErrorMessage } from "./chain";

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
  switching: boolean;
  error: string | null;
  connect: () => Promise<string | null>;
  switchNetwork: () => Promise<boolean>;
};
const Ctx = createContext<WalletState>({
  address: null, chainId: null, connecting: false, switching: false, error: null,
  connect: async () => null, switchNetwork: async () => false,
});
export const useWallet = () => useContext(Ctx);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const eth = injected();
    if (!eth) return;
    eth.request({ method: "eth_accounts" }).then((a) => {
      const list = a as string[];
      if (list?.[0]) setAddress(list[0]);
    }).catch(() => {});
    readChainId(eth).then(setChainId);
    const onAccounts = (...a: unknown[]) => {
      setAddress(((a[0] as string[])?.[0]) ?? null);
      setError(null);
    };
    const onChain = (...a: unknown[]) => {
      const next = parseInt(a[0] as string, 16);
      setChainId(Number.isFinite(next) ? next : null);
      if (next === 97) setError(null);
    };
    eth.on?.("accountsChanged", onAccounts);
    eth.on?.("chainChanged", onChain);
    return () => { eth.removeListener?.("accountsChanged", onAccounts); eth.removeListener?.("chainChanged", onChain); };
  }, []);

  const switchNetwork = useCallback(async () => {
    const eth = injected();
    if (!eth) { setError("No browser wallet found. Install MetaMask or another injected wallet."); return false; }
    setSwitching(true);
    try {
      const result = await ensureBscTestnet(eth);
      setChainId(result.chainId);
      if (result.ok) { setError(null); return true; }
      setError(switchErrorMessage(result.reason));
      return false;
    } finally { setSwitching(false); }
  }, []);

  const connect = useCallback(async () => {
    const eth = injected();
    if (!eth) { setError("No browser wallet found. Install MetaMask or another injected wallet."); return null; }
    setConnecting(true); setError(null);
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      const account = accounts?.[0] ?? null;
      setAddress(account);
      if (!account) {
        setError("Wallet returned no account. Unlock your wallet and try again.");
        return null;
      }
      // Connected. A wrong network is not a failed connection: keep the
      // address, try the switch, and leave a Switch network CTA if the
      // user rejects it.
      const result = await ensureBscTestnet(eth);
      setChainId(result.chainId);
      if (!result.ok) setError(switchErrorMessage(result.reason));
      return account;
    } catch (e) {
      const code = (e as { code?: number })?.code;
      if (code === 4001) setError("Connection rejected in your wallet. Nothing was signed.");
      else if (code === -32002) setError("A wallet request is already open. Approve it in your wallet, then tap Connect again.");
      else setError("Wallet connection failed. Nothing was signed.");
      return null;
    } finally { setConnecting(false); }
  }, []);

  return (
    <Ctx.Provider value={{ address, chainId, connecting, switching, error, connect, switchNetwork }}>
      {children}
    </Ctx.Provider>
  );
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

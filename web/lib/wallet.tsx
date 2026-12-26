"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import {
  disconnectWallet,
  ensureBscTestnet,
  readChainId,
  shouldAutoSwitch,
  switchErrorMessage,
  unwrapWalletError,
} from "./chain";

type Eth = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
  on?: (event: string, handler: (...a: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...a: unknown[]) => void) => void;
  isMetaMask?: boolean;
};

/**
 * With several wallet extensions installed, window.ethereum is whichever
 * grabbed it last and may not be the wallet the user connected with.
 * EIP-6963 discovery lets us prefer MetaMask explicitly.
 */
let selectedProvider: Eth | undefined;
let providerLocked = false;
const announced = new Map<string, Eth>();
let addressSync: ((a: string | null) => void) | undefined;
/** zama.ts reports the account actually authorized on the signing provider. */
export function syncAddress(a: string | null) { addressSync?.(a); }
/**
 * Discover EIP-6963 providers, prefer MetaMask, then LOCK the choice for
 * the session. Connect, chain switch, viem and the Zama SDK must all sign
 * through this one provider; swapping mid-session is how an account ends
 * up unauthorized (4100) on the provider that actually sends the write.
 */
export async function selectedEth(): Promise<Eth | undefined> {
  if (typeof window === "undefined") return undefined;
  if (providerLocked && selectedProvider) return selectedProvider;
  const onAnnounce = (e: Event) => {
    const d = (e as CustomEvent).detail as { info?: { rdns?: string; uuid?: string }; provider?: Eth } | undefined;
    if (d?.provider) announced.set(d.info?.rdns ?? d.info?.uuid ?? "unknown", d.provider);
  };
  window.addEventListener("eip6963:announceProvider", onAnnounce);
  window.dispatchEvent(new Event("eip6963:requestProvider"));
  await new Promise((r) => setTimeout(r, 300));
  window.removeEventListener("eip6963:announceProvider", onAnnounce);
  selectedProvider =
    announced.get("io.metamask") ??
    [...announced.values()].find((p) => p.isMetaMask) ??
    [...announced.values()][0] ??
    (window as unknown as { ethereum?: Eth }).ethereum;
  if (selectedProvider) providerLocked = true;
  return selectedProvider;
}

const DISCONNECTED_KEY = "quietcover-wallet-disconnected";
const isDisconnected = () => {
  try { return localStorage.getItem(DISCONNECTED_KEY) === "1"; } catch { return false; }
};
const setDisconnectedFlag = (v: boolean) => {
  try {
    if (v) localStorage.setItem(DISCONNECTED_KEY, "1");
    else localStorage.removeItem(DISCONNECTED_KEY);
  } catch { /* private mode */ }
};

type WalletState = {
  address: string | null;
  chainId: number | null;
  connecting: boolean;
  switching: boolean;
  error: string | null;
  connect: () => Promise<string | null>;
  switchNetwork: () => Promise<boolean>;
  disconnect: () => Promise<void>;
};
const Ctx = createContext<WalletState>({
  address: null, chainId: null, connecting: false, switching: false, error: null,
  connect: async () => null, switchNetwork: async () => false, disconnect: async () => {},
});
export const useWallet = () => useContext(Ctx);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const disconnectedRef = useRef(false);
  const autoSwitchAttemptedRef = useRef(false);

  useEffect(() => {
    disconnectedRef.current = isDisconnected();

    let eth: Eth | undefined;
    let cleanup = () => {};
    addressSync = (a) => { if (!disconnectedRef.current) { setAddress(a); setError(null); } };
    selectedEth().then((found) => {
      eth = found;
      if (!eth) return;
      const provider = eth;
      if (!disconnectedRef.current) {
        // Entering /app already authorized on a wrong chain (e.g. Ethereum
        // 1 or BSC mainnet 56): prompt switch/add BSC testnet automatically,
        // once. Rejection leaves a clear error + Switch network button.
        Promise.all([
          provider.request({ method: "eth_accounts" }).catch(() => []),
          readChainId(provider),
        ]).then(async ([a, chain]) => {
          const account = (a as string[])?.[0] ?? null;
          if (disconnectedRef.current) return;
          if (account) setAddress(account);
          setChainId(chain);
          if (!shouldAutoSwitch({
            address: account,
            chainId: chain,
            disconnected: disconnectedRef.current,
            attempted: autoSwitchAttemptedRef.current,
            pathname: window.location.pathname,
          })) return;
          autoSwitchAttemptedRef.current = true;
          setSwitching(true);
          try {
            const result = await ensureBscTestnet(provider);
            setChainId(result.chainId);
            if (result.ok) setError(null);
            else {
              console.error("[QuietCover] auto network switch failed", result);
              setError(switchErrorMessage(result.reason, result.code, result.message));
            }
          } finally { setSwitching(false); }
        }).catch(() => {});
      } else {
        readChainId(eth).then(setChainId);
      }
      const onAccounts = (...a: unknown[]) => {
        if (disconnectedRef.current) return;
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
      cleanup = () => {
        eth?.removeListener?.("accountsChanged", onAccounts);
        eth?.removeListener?.("chainChanged", onChain);
      };
    });
    return () => { addressSync = undefined; cleanup(); };
  }, []);

  const switchNetwork = useCallback(async () => {
    const eth = await selectedEth();
    if (!eth) { setError("No browser wallet found. Install MetaMask or another injected wallet."); return false; }
    setSwitching(true);
    try {
      const result = await ensureBscTestnet(eth);
      setChainId(result.chainId);
      if (result.ok) { setError(null); return true; }
      console.error("[QuietCover] network switch failed", result);
      setError(switchErrorMessage(result.reason, result.code, result.message));
      return false;
    } finally { setSwitching(false); }
  }, []);

  const connect = useCallback(async () => {
    const eth = await selectedEth();
    if (!eth) { setError("No browser wallet found. Install MetaMask or another injected wallet."); return null; }
    disconnectedRef.current = false;
    setDisconnectedFlag(false);
    setConnecting(true); setError(null);
    try {
      const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
      const account = accounts?.[0] ?? null;
      setAddress(account);
      if (!account) {
        setError("Wallet returned no account. Unlock your wallet and try again.");
        return null;
      }
      const result = await ensureBscTestnet(eth);
      setChainId(result.chainId);
      if (!result.ok) {
        console.error("[QuietCover] network switch failed", result);
        setError(switchErrorMessage(result.reason, result.code, result.message));
      }
      return account;
    } catch (e) {
      const { code, message } = unwrapWalletError(e);
      console.error("[QuietCover] connect failed", { code, message });
      if (code === 4001) setError("Connection rejected in your wallet. Nothing was signed.");
      else if (code === -32002) setError("A wallet request is already open. Approve it in your wallet, then tap Connect again.");
      else setError(`Wallet connection failed. Nothing was signed.${code !== undefined || message ? ` (code ${code ?? "?"}: ${message ?? ""})` : ""}`);
      return null;
    } finally { setConnecting(false); }
  }, []);

  const disconnect = useCallback(async () => {
    disconnectedRef.current = true;
    setDisconnectedFlag(true);
    setAddress(null);
    setError(null);
    const eth = await selectedEth();
    if (eth) await disconnectWallet(eth);
  }, []);

  return (
    <Ctx.Provider value={{ address, chainId, connecting, switching, error, connect, switchNetwork, disconnect }}>
      {children}
    </Ctx.Provider>
  );
}

export const shortAddress = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

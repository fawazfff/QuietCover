"use client";
import { useEffect, useState } from "react";
import { EXPLORER } from "@/lib/config";
import { useWallet } from "@/lib/wallet";
import FaucetPanel from "./FaucetPanel";
import { MaskedRow } from "./MarketPanel";

type Row = { key: "coverOf" | "collateralOf" | "payoutOf"; label: string; hint: string };
const rows: Row[] = [
  { key: "coverOf", label: "Your cover", hint: "Pays cover × depeg % if the epoch settles below $0.95." },
  { key: "collateralOf", label: "Your collateral", hint: "Backs the pool. Returns with a premium share if the price holds." },
  { key: "payoutOf", label: "Your payout", hint: "Set after a triggered settlement. Claim it here." },
];

const phaseCopy = [
  "Epoch is open. Buy cover or post collateral. When the epoch locks, the contract publishes SOLVENT, checked on encrypted totals. Settlement then follows the price: below $0.95 buyers claim payouts here, above it underwriters claim collateral plus premiums here.",
  "Epoch is locked. Solvency is being published from encrypted totals. Once settlement runs, claim buttons appear here: payouts if the price triggered, collateral plus premiums if it held.",
  "Epoch settled below the trigger. If you bought cover, claim your payout below. It lands in cUSDCMock, amount encrypted.",
  "Epoch settled safe. If you underwrote, claim your collateral plus premium share below, paid in cUSDCMock with the amount encrypted.",
];

export default function Position() {
  const { address, chainId, connecting, switching, connect, switchNetwork, disconnect } = useWallet();
  const [phase, setPhase] = useState<number | null>(null);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState<string | null>(null);
  const wrongChain = !!address && chainId !== null && chainId !== 97;

  // Account switch: never show the previous account's decrypted amounts.
  useEffect(() => { setRevealed({}); setStatus(""); setError(""); setTxHash(null); }, [address]);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/zama").then(({ readEpochState }) => readEpochState())
      .then((s) => { if (!cancelled) setPhase(s.phase); }).catch(() => {});
    return () => { cancelled = true; };
  }, [txHash]);

  async function decrypt(row: Row) {
    if (!address) return;
    setBusy(row.key); setError("");
    try {
      const { decryptOwn } = await import("@/lib/zama");
      const v = await decryptOwn(row.key, address);
      setRevealed((r) => ({ ...r, [row.key]: `${(Number(v) / 1e6).toLocaleString()} cUSDCMock` }));
    } catch {
      setError("Decryption was denied or failed. Only the wallet that owns a position can decrypt it, and an empty position has nothing to show.");
    } finally { setBusy(""); }
  }

  async function doClaim(kind: "claimPayout" | "claimSafe") {
    if (!address) return;
    setBusy(kind); setError(""); setTxHash(null);
    try {
      const { claim } = await import("@/lib/zama");
      const hash = await claim(kind, address, setStatus);
      setTxHash(hash);
      setStatus(kind === "claimPayout" ? "Payout claimed. Decrypt it above, only you can see the amount." : "Collateral and premium share claimed, amount encrypted.");
    } catch (e) {
      setStatus("");
      setError(e instanceof Error ? e.message : "Claim failed. Nothing was charged, this is testnet.");
    } finally { setBusy(""); }
  }

  if (!address) {
    return (
      <div className="rounded-2xl border border-hairline bg-surface p-6 text-center">
        <h2 className="text-lg font-semibold">My position</h2>
        <p className="mx-auto mt-2 max-w-[420px] text-sm leading-6 text-muted">
          Connect your wallet to see your cover, collateral and payout. Amounts stay masked until you decrypt them with your own wallet.
        </p>
        <button onClick={connect} disabled={connecting}
          className="mt-5 min-h-12 rounded-full bg-accent px-6 text-[15px] font-semibold text-black disabled:opacity-60">
          {connecting ? "Connecting…" : "Connect wallet"}
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">My position</h2>
        <span className="rounded-full bg-muted-surface px-3 py-1 font-mono text-xs text-muted">
          {phase === null ? "Reading epoch…" : ["Epoch open", "Epoch locked", "Settled: triggered", "Settled: safe"][phase]}
        </span>
      </div>
      {wrongChain && (
        <p className="mt-3 rounded-xl bg-trigger/10 px-4 py-3 text-sm text-trigger">
          Wrong network (chain {chainId}). Switch to BNB Chain Testnet (chain 97) to decrypt or claim.{" "}
          <button onClick={switchNetwork} disabled={switching} className="font-semibold underline disabled:opacity-60">{switching ? "Switching…" : "Switch network"}</button>{" · "}
          <button onClick={disconnect} className="font-semibold underline">Disconnect wallet</button>
        </p>
      )}
      <div className="mt-4 grid gap-2">
        {rows.map((row) => (
          <div key={row.key}>
            <MaskedRow label={row.label} value={revealed[row.key]} />
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1">
              <p className="text-[13px] text-muted">{row.hint}</p>
              {!revealed[row.key] && (
                <button onClick={() => decrypt(row)} disabled={!!busy || wrongChain}
                  className="min-h-9 rounded-full border border-hairline px-3 text-[13px] font-medium disabled:opacity-60">
                  {busy === row.key ? "Decrypting…" : "Decrypt"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      <p className="mt-3 text-right"><button onClick={disconnect} className="text-sm font-medium text-muted underline hover:text-trigger">Disconnect wallet</button></p>
      {phase !== null && <p className="mt-4 rounded-xl bg-muted-surface px-4 py-3 text-sm leading-6 text-muted">{phaseCopy[phase]}</p>}

      {phase === 2 && (
        <button onClick={() => doClaim("claimPayout")} disabled={!!busy || wrongChain}
          className="mt-4 min-h-12 w-full rounded-full bg-accent px-5 text-[15px] font-semibold text-black disabled:opacity-60">
          {busy === "claimPayout" ? status || "Claiming…" : "Claim payout"}
        </button>
      )}
      {phase === 3 && (
        <button onClick={() => doClaim("claimSafe")} disabled={!!busy || wrongChain}
          className="mt-4 min-h-12 w-full rounded-full bg-accent px-5 text-[15px] font-semibold text-black disabled:opacity-60">
          {busy === "claimSafe" ? status || "Claiming…" : "Claim collateral + premium share"}
        </button>
      )}
      {status && !busy && <p aria-live="polite" className="mt-3 text-sm text-solvent">{status}</p>}
      {error && (error.includes("NEEDS_FAUCET") || /insufficient/i.test(error)) && address ? <FaucetPanel address={address} reason={error.replace("NEEDS_FAUCET: ", "")} /> : error ? <p role="alert" className="mt-3 text-sm text-trigger">{error}</p> : null}
      {txHash && (
        <p className="mt-2 text-sm">
          <a className="font-mono text-[13px] text-accent" target="_blank" rel="noreferrer" href={`${EXPLORER}/tx/${txHash}`}>
            View claim transaction
          </a>
          <span className="text-muted"> — the amount is not visible there.</span>
        </p>
      )}
    </div>
  );
}

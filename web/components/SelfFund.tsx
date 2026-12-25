"use client";
import { useEffect, useState } from "react";
import { EXPLORER, MAX_AMOUNT } from "@/lib/config";
import { useWallet } from "@/lib/wallet";
import FaucetPanel from "./FaucetPanel";
import { TokenPill } from "./FlowForm";

/** Normal faucet flow: mint free USDCMock, approve, wrap to cUSDCMock. */
export default function SelfFund({ suggested = "10000" }: { suggested?: string }) {
  const { address, chainId, connecting, switching, connect, switchNetwork, disconnect } = useWallet();
  const [amount, setAmount] = useState(suggested);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [hashes, setHashes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [balances, setBalances] = useState<{ tbnb: string; usdcMock: string } | null>(null);

  const numeric = Number(amount.replace(/,/g, ""));
  const valid = Number.isFinite(numeric) && numeric > 0;
  const overCap = Number.isFinite(numeric) && numeric > MAX_AMOUNT;
  const wrongChain = !!address && chainId !== null && chainId !== 97;

  useEffect(() => {
    if (!address || wrongChain) { setBalances(null); return; }
    let cancelled = false;
    import("@/lib/zama").then(({ readWalletBalances }) => readWalletBalances(address))
      .then((b) => { if (!cancelled) setBalances(b); }).catch(() => {});
    return () => { cancelled = true; };
  }, [address, wrongChain, hashes]);

  async function fund() {
    if (!address) { await connect(); return; }
    if (wrongChain) { await switchNetwork(); return; }
    if (!valid) { setError("Enter an amount above zero."); return; }
    if (overCap) { setError("Maximum is 1,000,000 test tokens. Lower the amount to continue."); return; }
    setError(""); setHashes([]); setBusy(true);
    try {
      const { selfFund } = await import("@/lib/zama");
      const units = BigInt(Math.round(numeric * 1e6));
      const done = await selfFund(address, units, setStatus);
      setHashes(done);
      setStatus(`Done. ${numeric.toLocaleString()} cUSDCMock is in your wallet, balance encrypted. Now buy cover or underwrite.`);
    } catch (e) {
      setStatus("");
      setError(e instanceof Error ? e.message : "Funding failed. Nothing was charged, this is testnet.");
    } finally { setBusy(false); }
  }

  const steps = ["Mint USDCMock", "Approve wrapper", "Wrap to cUSDCMock"];
  const activeStep = busy ? Math.min(hashes.length, 2) : hashes.length;

  return (
    <div className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Get test tokens</h2>
      <p className="mt-1 text-sm leading-6 text-muted">
        Free test tokens for this app. Three wallet confirmations, then your balance is encrypted.
        You also need a little tBNB for gas from the BNB Chain faucet. Test tokens only, no real value.
      </p>

      {wrongChain && (
        <p className="mt-4 rounded-xl bg-trigger/10 px-4 py-3 text-sm text-trigger">
          Wrong network (chain {chainId}). QuietCover runs on BNB Chain Testnet (chain 97).{" "}
          <button onClick={switchNetwork} disabled={switching} className="font-semibold underline disabled:opacity-60">{switching ? "Switching…" : "Switch network"}</button>{" · "}
          <button onClick={disconnect} className="font-semibold underline">Disconnect wallet</button>
        </p>
      )}
      {address && (
        <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-muted-surface px-4 py-3">
            <dt className="text-[13px] text-muted">tBNB (gas)</dt>
            <dd className="mt-0.5 font-mono">{balances ? balances.tbnb : "…"}</dd>
          </div>
          <div className="rounded-xl bg-muted-surface px-4 py-3">
            <dt className="text-[13px] text-muted">USDCMock</dt>
            <dd className="mt-0.5 font-mono">{balances ? balances.usdcMock : "…"}</dd>
          </div>
          <div className="col-span-2 rounded-xl bg-muted-surface px-4 py-3">
            <dt className="text-[13px] text-muted">cUSDCMock (spendable here)</dt>
            <dd className="mt-0.5 font-mono text-accent">•••••• encrypted</dd>
          </div>
        </dl>
      )}

      <div className="mt-4 rounded-2xl bg-muted-surface p-4">
        <label htmlFor="fund-amount" className="text-[13px] text-muted">Amount</label>
        <div className="mt-2 flex items-center gap-3">
          <input id="fund-amount" inputMode="decimal" value={amount} aria-invalid={overCap}
            onChange={(e) => setAmount(e.target.value)}
            className="min-h-12 w-full min-w-0 bg-transparent font-mono text-[28px] font-medium outline-none" />
          <TokenPill symbol="cUSDCMock" />
        </div>
        {overCap && (
          <p role="alert" className="mt-2 text-sm text-trigger">
            Maximum is 1,000,000 test tokens. Lower the amount to continue.
          </p>
        )}
      </div>

      <ol className="mt-4 flex flex-wrap gap-2" aria-label="Funding steps">
        {steps.map((s, i) => (
          <li key={s} className={`rounded-full px-3 py-1.5 text-xs ${i < hashes.length ? "bg-solvent/15 text-solvent" : i === activeStep && busy ? "bg-accent font-semibold text-black" : "bg-muted-surface text-muted"}`}>
            {i + 1}. {s}{i < hashes.length ? " ✓" : ""}
          </li>
        ))}
      </ol>

      {address && !wrongChain && balances && parseFloat(balances.tbnb.replace(/,/g, "")) < 0.001 && <FaucetPanel address={address} />}
      <button onClick={fund} disabled={busy || connecting || switching || overCap}
        className="mt-5 min-h-12 w-full rounded-full bg-accent px-5 text-[15px] font-semibold text-black disabled:opacity-60">
        {connecting ? "Connecting…" : switching ? "Switching network…" : busy ? status || "Working…" : !address ? "Connect wallet" : wrongChain ? "Switch to BNB Chain Testnet" : "Mint and wrap test tokens"}
      </button>
      {status && !busy && <p aria-live="polite" className="mt-3 text-sm text-solvent">{status}</p>}
      {error && (error.includes("NEEDS_FAUCET") || /insufficient/i.test(error)) && address ? <FaucetPanel address={address} reason={error.replace("NEEDS_FAUCET: ", "")} /> : error ? <p role="alert" className="mt-3 text-sm text-trigger">{error}</p> : null}
      {hashes.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 text-sm">
          {hashes.map((h, i) => (
            <a key={h} className="font-mono text-[13px] text-accent" target="_blank" rel="noreferrer"
              href={`${EXPLORER}/tx/${h}`}>{["mint", "approve", "wrap"][i]} tx</a>
          ))}
        </p>
      )}
    </div>
  );
}

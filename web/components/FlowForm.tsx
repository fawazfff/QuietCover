"use client";
import { useEffect, useState } from "react";
import { EXPLORER, MAX_AMOUNT, PREMIUM_RATE_BPS } from "@/lib/config";
import { useWallet } from "@/lib/wallet";
import FaucetPanel from "./FaucetPanel";
import { MaskedRow } from "./MarketPanel";

type Kind = "buy" | "underwrite";
type Phase = "idle" | "working" | "done" | "error";

const copy = {
  buy: {
    title: "Buy cover",
    label: "Cover amount",
    cta: "Buy cover",
    doneTitle: "Cover active",
    doneNote: "Active for this epoch. Only this wallet can decrypt the amount. Check it any time under My position.",
  },
  underwrite: {
    title: "Underwrite",
    label: "Collateral amount",
    cta: "Post collateral",
    doneTitle: "Collateral locked",
    doneNote: "Locked for this epoch. Only this wallet can decrypt the amount. Check it any time under My position.",
  },
} as const;

export function TokenPill({ symbol }: { symbol: string }) {
  return (
    <span className="flex shrink-0 items-center gap-2 rounded-full bg-muted-surface py-1.5 pl-1.5 pr-3 text-sm font-semibold">
      <span aria-hidden="true" className="grid h-6 w-6 place-items-center rounded-full bg-accent font-mono text-[11px] font-bold text-black">$</span>
      {symbol}
    </span>
  );
}

export default function FlowForm({ kind, onViewPosition }: { kind: Kind; onViewPosition?: () => void }) {
  const c = copy[kind];
  const { address, chainId, connecting, switching, connect, switchNetwork, disconnect } = useWallet();
  const [amount, setAmount] = useState(kind === "buy" ? "5000" : "10000");
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [decrypting, setDecrypting] = useState(false);
  const [tbnb, setTbnb] = useState<number | null>(null);

  useEffect(() => { setRevealed(null); setTxHash(null); setError(""); setStatus(""); setPhase("idle"); }, [address]);

  const numeric = Number(amount.replace(/,/g, ""));
  const valid = Number.isFinite(numeric) && numeric > 0;
  const overCap = Number.isFinite(numeric) && numeric > MAX_AMOUNT;
  const premium = valid ? (numeric * PREMIUM_RATE_BPS) / 10000 : 0;
  const wrongChain = !!address && chainId !== null && chainId !== 97;
  useEffect(() => {
    if (!address || wrongChain) { setTbnb(null); return; }
    let cancelled = false;
    import("@/lib/zama").then(({ readWalletBalances }) => readWalletBalances(address))
      .then((b) => { if (!cancelled) setTbnb(parseFloat(b.tbnb.replace(/,/g, ""))); }).catch(() => {});
    return () => { cancelled = true; };
  }, [address, wrongChain, txHash]);

  async function submit() {
    if (!address) { await connect(); return; }
    if (wrongChain) { await switchNetwork(); return; }
    if (!valid) { setError("Enter an amount above zero."); return; }
    if (overCap) { setError("Maximum is 1,000,000 test tokens for this epoch. Lower the amount to continue."); return; }
    setError(""); setPhase("working"); setRevealed(null); setTxHash(null);
    try {
      const { submitSealed } = await import("@/lib/zama");
      const units = BigInt(Math.round(numeric * 1e6));
      const hash = await submitSealed(kind === "buy" ? "buyCover" : "underwrite", address, units, setStatus);
      setTxHash(hash);
      setPhase("done");
    } catch (e) {
      setPhase("error");
      setError(e instanceof Error ? e.message : "Something failed. Nothing was charged, this is testnet.");
    }
  }

  async function decrypt() {
    if (!address) return;
    setDecrypting(true);
    try {
      const { decryptOwn } = await import("@/lib/zama");
      const v = await decryptOwn(kind === "buy" ? "coverOf" : "collateralOf", address);
      setRevealed((Number(v) / 1e6).toLocaleString());
    } catch {
      setError("Decryption was denied or failed. Only this wallet can decrypt its own amount.");
    } finally { setDecrypting(false); }
  }

  const cta = connecting ? "Connecting…"
    : switching ? "Switching network…"
    : phase === "working" ? status || "Working…"
    : !address ? "Connect wallet"
    : wrongChain ? "Switch to BNB Chain Testnet"
    : c.cta;

  return (
    <div className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">{c.title}</h2>
        <span className="rounded-full bg-muted-surface px-3 py-1 font-mono text-xs text-muted">Simulated stablecoin / USD · $0.95 trigger</span>
      </div>

      <div className="mt-5 rounded-2xl bg-muted-surface p-4">
        <div className="flex items-center justify-between text-[13px] text-muted">
          <label htmlFor={`amount-${kind}`}>{c.label}</label>
          <span>Balance: encrypted</span>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <input id={`amount-${kind}`} inputMode="decimal" value={amount} aria-invalid={overCap}
            onChange={(e) => setAmount(e.target.value)}
            className="min-h-12 w-full min-w-0 bg-transparent font-mono text-[28px] font-medium outline-none" />
          <TokenPill symbol="cUSDCMock" />
        </div>
        <div className="mt-2 flex gap-2">
          {[1000, 5000, 10000].map((v) => (
            <button key={v} onClick={() => setAmount(String(v))}
              className={`rounded-full px-3 py-1 font-mono text-xs ${numeric === v ? "bg-accent font-semibold text-black" : "bg-surface text-muted hover:text-ink"}`}>
              {v.toLocaleString()}
            </button>
          ))}
        </div>
        {overCap && (
          <p role="alert" className="mt-2 text-sm text-trigger">
            Maximum is 1,000,000 test tokens for this epoch. Lower the amount to continue.
          </p>
        )}
      </div>

      {wrongChain && (
        <p className="mt-4 rounded-xl bg-trigger/10 px-4 py-3 text-sm text-trigger">
          Wrong network (chain {chainId}). QuietCover runs on BNB Chain Testnet (chain 97).{" "}
          <button onClick={switchNetwork} disabled={switching} className="font-semibold underline disabled:opacity-60">{switching ? "Switching…" : "Switch network"}</button>{" · "}
          <button onClick={disconnect} className="font-semibold underline">Disconnect wallet</button>
        </p>
      )}
      <dl className="mt-4 space-y-2.5 text-sm">
        {kind === "buy" ? (
          <>
            <div className="flex justify-between"><dt className="text-muted">Premium (1.0%, paid encrypted)</dt>
              <dd className="font-mono">{valid ? premium.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"} cUSDCMock</dd></div>
            <div className="flex justify-between"><dt className="text-muted">You deposit</dt><dd>Only the premium</dd></div>
            <div className="flex justify-between"><dt className="text-muted">Payout if it falls 8% to $0.92</dt>
              <dd className="font-mono">{valid ? (numeric * 0.08).toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"} cUSDCMock</dd></div>
          </>
        ) : (
          <>
            <div className="flex justify-between"><dt className="text-muted">You earn</dt><dd>Share of the 1.0% premiums</dd></div>
            <div className="flex justify-between"><dt className="text-muted">If price holds above $0.95</dt><dd>Collateral back + premium share</dd></div>
            <div className="flex justify-between"><dt className="text-muted">If it triggers</dt><dd>Collateral pays cover holders</dd></div>
          </>
        )}
        <div className="flex justify-between"><dt className="text-muted">Amount visibility</dt>
          <dd className="text-accent">Encrypted in your browser</dd></div>
      </dl>

      {address && !wrongChain && tbnb !== null && tbnb < 0.001 && <FaucetPanel address={address} />}
      <button onClick={submit} disabled={phase === "working" || connecting || switching || overCap}
        className="mt-5 min-h-12 w-full rounded-full bg-accent px-5 text-[15px] font-semibold text-black disabled:opacity-60">
        {cta}
      </button>
      {phase === "working" && <p aria-live="polite" className="mt-3 text-center text-sm text-muted">{status}</p>}
      {error && (error.includes("NEEDS_FAUCET") || /insufficient/i.test(error)) && address ? <FaucetPanel address={address} reason={error.replace("NEEDS_FAUCET: ", "")} /> : error ? <p role="alert" className="mt-3 text-sm text-trigger">{error}</p> : null}
      {!address && <p className="mt-3 text-center text-[13px] text-muted">New here? Connect, then grab free test tokens in the Get test tokens tab.</p>}

      {phase === "done" && (
        <div className="mt-5 border-t border-hairline pt-5">
          <h3 className="font-semibold text-solvent">{c.doneTitle}</h3>
          <p className="mt-1 text-sm leading-6 text-muted">{c.doneNote}</p>
          <div className="mt-4">
            <MaskedRow label={kind === "buy" ? "Your cover" : "Your collateral"}
              value={revealed ? `${revealed} cUSDCMock` : undefined} />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={decrypt} disabled={decrypting}
              className="min-h-11 rounded-full border border-hairline px-4 text-sm font-medium disabled:opacity-60">
              {decrypting ? "Decrypting…" : "Decrypt my amount"}
            </button>
            {onViewPosition && (
              <button onClick={onViewPosition} className="min-h-11 rounded-full border border-hairline px-4 text-sm font-medium">
                View my position
              </button>
            )}
            {txHash && (
              <a className="flex min-h-11 items-center rounded-full border border-hairline px-4 text-sm font-medium text-accent"
                target="_blank" rel="noreferrer" href={`${EXPLORER}/tx/${txHash}`}>
                View transaction
              </a>
            )}
          </div>
          <p className="mt-3 text-[13px] text-muted">On the explorer the transaction shows no amount. A different wallet cannot decrypt it.</p>
        </div>
      )}
    </div>
  );
}

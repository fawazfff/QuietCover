"use client";
import { useState } from "react";
import { EXPLORER } from "@/lib/config";
import { useWallet } from "@/lib/wallet";

/**
 * Judge self-fund helper: mint free USDCMock, approve, wrap to cUSDCMock.
 * Only rendered when the contract is live. Test tokens, no real value.
 */
export default function SelfFund({ suggested }: { suggested: string }) {
  const { address, chainId, connect } = useWallet();
  const [amount, setAmount] = useState(suggested);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [hashes, setHashes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const numeric = Number(amount.replace(/,/g, ""));
  const valid = Number.isFinite(numeric) && numeric > 0;

  async function fund() {
    if (!valid) { setError("Enter an amount above zero."); return; }
    if (numeric > 1_000_000) { setError("Keep it under 1,000,000 test tokens."); return; }
    setError(""); setHashes([]); setBusy(true);
    try {
      const account = address ?? (await connect());
      if (!account) throw new Error("Connect a wallet on BSC testnet first.");
      if (chainId !== null && chainId !== 97) throw new Error(`Your wallet is on chain ${chainId}. Switch to BSC testnet, chain 97, then try again.`);
      const { selfFund } = await import("@/lib/zama");
      const units = BigInt(Math.round(numeric * 1e6));
      const done = await selfFund(account, units, setStatus);
      setHashes(done);
      setStatus(`Done. ${numeric.toLocaleString()} cUSDCMock is in your wallet, balance encrypted.`);
    } catch (e) {
      setStatus("");
      setError(e instanceof Error ? e.message : "Funding failed. Nothing was charged, this is testnet.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-6 rounded-md border border-hairline bg-surface p-5">
      <h2 className="font-medium">No test tokens yet? Fund yourself free</h2>
      <p className="mt-1 text-sm leading-6 text-muted">
        Three wallet confirmations: mint free USDCMock, approve the wrapper, wrap it into
        cUSDCMock so your balance is encrypted. You also need a little tBNB for gas from the
        BNB Chain faucet. Test tokens only, no real value.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="fund-amount" className="text-sm font-medium">Amount to mint and wrap</label>
          <input id="fund-amount" inputMode="decimal" value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-2 min-h-11 w-44 rounded border border-hairline bg-bg px-4 font-mono text-base" />
        </div>
        <button onClick={fund} disabled={busy}
          className="min-h-11 rounded border border-accent px-5 text-sm font-semibold text-accent disabled:opacity-60">
          {busy ? status || "Working…" : "Mint and wrap test tokens"}
        </button>
      </div>
      {status && !busy && <p aria-live="polite" className="mt-3 text-sm text-solvent">{status}</p>}
      {error && <p role="alert" className="mt-3 text-sm text-trigger">{error}</p>}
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

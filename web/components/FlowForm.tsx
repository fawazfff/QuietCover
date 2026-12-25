"use client";
import { useState } from "react";
import { EXPLORER, IS_LIVE, PREMIUM_RATE_BPS } from "@/lib/config";
import { useWallet } from "@/lib/wallet";
import { MaskedRow } from "./MarketPanel";
import SelfFund from "./SelfFund";

type Kind = "buy" | "underwrite";
type Phase = "idle" | "working" | "done" | "error";

const copy = {
  buy: {
    title: "Buy cover",
    intro: "Cover pays out automatically if the stablecoin trades below $0.95 for the epoch. Your amount is encrypted in your browser before it reaches the chain, so buying cover does not signal panic.",
    label: "Cover amount, in cUSDCMock test tokens",
    cta: "Encrypt and buy cover",
    doneTitle: "Your cover",
    doneNote: "Status: active for this epoch. Only this wallet can decrypt the amount.",
  },
  underwrite: {
    title: "Underwrite",
    intro: "Lock collateral and earn the premiums if the epoch ends above $0.95. If it triggers, your collateral pays cover holders. Your collateral amount stays encrypted.",
    label: "Collateral amount, in cUSDCMock test tokens",
    cta: "Encrypt and post collateral",
    doneTitle: "Your collateral",
    doneNote: "Status: locked for this epoch. Only this wallet can decrypt the amount and your premium share.",
  },
} as const;

export default function FlowForm({ kind }: { kind: Kind }) {
  const c = copy[kind];
  const { address, chainId, connect } = useWallet();
  const [amount, setAmount] = useState(kind === "buy" ? "5000" : "10000");
  const [phase, setPhase] = useState<Phase>("idle");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [txHash, setTxHash] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);

  const numeric = Number(amount.replace(/,/g, ""));
  const valid = Number.isFinite(numeric) && numeric > 0;
  const premium = valid ? (numeric * PREMIUM_RATE_BPS) / 10000 : 0;

  async function submit() {
    if (!valid) { setError("Enter an amount above zero."); return; }
    if (numeric > 1_000_000) { setError("Keep it under 1,000,000 test tokens for this demo epoch."); return; }
    setError(""); setPhase("working"); setRevealed(null); setDenied(false);
    try {
      if (IS_LIVE) {
        const account = address ?? (await connect());
        if (!account) throw new Error("Connect a wallet on BSC testnet first.");
        if (chainId !== null && chainId !== 97) throw new Error(`Your wallet is on chain ${chainId}. Switch to BSC testnet, chain 97, then try again.`);
        const { submitSealed } = await import("@/lib/zama");
        const units = BigInt(Math.round(numeric * 1e6));
        const hash = await submitSealed(kind === "buy" ? "buyCover" : "underwrite", account, units, setStatus);
        setTxHash(hash);
      } else {
        // Demo mode: walk the same steps, labelled as simulation. No onchain call is made.
        for (const step of ["Encrypting amount in your browser (simulated)",
                            "Waiting for wallet signature (simulated)",
                            "Confirming on BSC testnet (simulated)"]) {
          setStatus(step);
          await new Promise((r) => setTimeout(r, 650));
        }
      }
      setPhase("done");
    } catch (e) {
      setPhase("error");
      setError(e instanceof Error ? e.message : "Something failed. Nothing was charged, this is testnet.");
    }
  }

  async function decrypt(asStranger: boolean) {
    if (asStranger) { setDenied(true); return; }
    if (IS_LIVE) {
      const account = address ?? (await connect());
      if (!account) return;
      try {
        const { decryptOwn } = await import("@/lib/zama");
        const v = await decryptOwn(kind === "buy" ? "coverOf" : "collateralOf", account);
        setRevealed((Number(v) / 1e6).toLocaleString());
      } catch {
        setDenied(true);
      }
    } else {
      setRevealed(numeric.toLocaleString());
    }
  }

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-12 md:py-[72px]">
      <div className="grid gap-10 md:grid-cols-[5fr_7fr]">
        <div>
          <h1 className="text-[40px] font-medium leading-[46px] tracking-tight">{c.title}</h1>
          <p className="mt-4 text-base leading-[26px] text-muted">{c.intro}</p>
          <div className="mt-6 rounded-md border border-hairline bg-surface p-5 text-[15px] leading-6">
            <p><span className="text-muted">Asset</span><br />USDT/USD, demo epoch</p>
            <p className="mt-3"><span className="text-muted">Payout trigger</span><br />
              <span className="font-mono">$0.950</span> for the epoch</p>
            <p className="mt-3"><span className="text-muted">Payout rule</span><br />
              Cover amount times the depeg size. An 8% fall on 5,000 of cover pays 400.</p>
          </div>
          {!IS_LIVE && (
            <p className="mt-4 rounded border border-hairline bg-muted-surface px-4 py-3 text-[13px] leading-5 text-locked">
              Demo mode. The contract is not deployed to BSC testnet yet, so this flow is simulated
              and labelled at every step. No transaction is sent and no result here is onchain.
            </p>
          )}
          {IS_LIVE && <SelfFund suggested={kind === "buy" ? "1000" : "10000"} />}
        </div>

        <div className="rounded-md border border-hairline bg-surface p-6">
          <label htmlFor="amount" className="text-sm font-medium">{c.label}</label>
          <input id="amount" inputMode="decimal" value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-2 min-h-11 w-full rounded border border-hairline bg-bg px-4 font-mono text-base" />
          <p className="mt-2 text-[13px] leading-5 text-muted">
            This amount is encrypted in your browser before it reaches the chain.
          </p>
          {kind === "buy" && (
            <p className="mt-4 border-t border-hairline pt-4 text-[15px]">
              Premium for this epoch: <span className="font-mono font-medium">
                {valid ? premium.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}
              </span> cUSDCMock
              <span className="text-muted"> (1.0% of cover, paid encrypted. You do not deposit the cover amount, only the premium.)</span>
            </p>
          )}
          {kind === "underwrite" && (
            <p className="mt-4 border-t border-hairline pt-4 text-[15px] leading-6 text-muted">
              If the epoch ends above $0.95, you claim your collateral back plus your share of the
              1.0% premiums. If it triggers, your collateral pays cover holders instead.
            </p>
          )}
          <button onClick={submit} disabled={phase === "working"}
            className="mt-6 min-h-11 w-full rounded bg-accent px-5 text-sm font-semibold text-black disabled:opacity-60">
            {phase === "working" ? status || "Working…" : c.cta}
          </button>
          {phase === "error" && <p role="alert" className="mt-3 text-sm text-trigger">{error}</p>}
          {error && phase !== "error" && <p className="mt-3 text-sm text-trigger">{error}</p>}

          {phase === "done" && (
            <div className="mt-6 border-t border-hairline pt-6">
              <h2 className="font-medium">{c.doneTitle}</h2>
              <p className="mt-1 text-sm text-muted">{c.doneNote}</p>
              <div className="mt-4">
                <MaskedRow label={kind === "buy" ? "Cover amount" : "Collateral amount"}
                  value={revealed ? `${revealed} cUSDCMock` : undefined} />
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <button onClick={() => decrypt(false)}
                  className="min-h-11 rounded border border-hairline bg-surface px-4 text-sm font-medium">
                  Decrypt with my wallet
                </button>
                {!IS_LIVE && (
                  <button onClick={() => decrypt(true)}
                    className="min-h-11 rounded border border-hairline bg-surface px-4 text-sm font-medium text-muted">
                    Try decrypting as a stranger
                  </button>
                )}
              </div>
              {denied && (
                <p className="mt-3 text-sm font-medium text-trigger">
                  Decryption denied. Only the {kind === "buy" ? "buyer" : "underwriter"} wallet holds the key.
                </p>
              )}
              {txHash && (
                <p className="mt-3 text-sm">
                  <a className="font-mono text-[13px] text-accent" target="_blank" rel="noreferrer"
                    href={`${EXPLORER}/tx/${txHash}`}>View transaction on BscScan testnet</a>
                  <span className="text-muted"> — the amount is not visible there.</span>
                </p>
              )}
              {IS_LIVE && <p className="mt-3 text-[13px] text-muted">A stranger wallet cannot decrypt this amount. That denial was proven against the live contract in the smoke test.</p>}
              {!IS_LIVE && <p className="mt-3 text-[13px] text-muted">Simulated result. Nothing was sent onchain.</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

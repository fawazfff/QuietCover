"use client";
import { useState } from "react";
import Link from "next/link";

const routes = [
  { name: "1. BNB Chain Telegram bot", href: "https://t.me/bnbchain_official_bot", note: "Send it your wallet address. Up to 0.3 tBNB a day, free. This is the route that worked for us." },
  { name: "2. Official BNB Chain testnet faucet", href: "https://www.bnbchain.org/en/testnet-faucet", note: "Free tBNB. It may ask for a small mainnet BNB balance as an anti-bot check, if so use option 1 or 3." },
  { name: "3. QuickNode BSC testnet faucet", href: "https://faucet.quicknode.com/binance-smart-chain/bnb-testnet", note: "Free tBNB drip. It may also ask for a mainnet balance check." },
];

export default function FaucetPanel({ address, reason }: { address: string; reason?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="mt-4 rounded-2xl border border-accent/50 bg-accent/10 p-4 text-left" role="alert">
      <h3 className="font-semibold">You need free testnet gas first</h3>
      <p className="mt-1 text-sm leading-6 text-muted">
        {reason ?? "This wallet has too little tBNB to pay gas on BNB Chain Testnet."}{" "}
        Claim free tBNB from any of these, no payment needed:
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <code className="break-all rounded-lg bg-surface px-2.5 py-1.5 font-mono text-[12px]">{address}</code>
        <button
          onClick={async () => { try { await navigator.clipboard.writeText(address); setCopied(true); } catch { setCopied(false); } }}
          className="min-h-9 rounded-full bg-accent px-3.5 text-[13px] font-semibold text-black">
          {copied ? "Copied" : "Copy address"}
        </button>
      </div>
      <ul className="mt-3 grid gap-2 text-sm">
        {routes.map((r) => (
          <li key={r.href} className="rounded-xl bg-surface p-3">
            <a href={r.href} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{r.name}</a>
            <p className="mt-0.5 leading-6 text-muted">{r.note}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm leading-6 text-muted">
        For the cover tokens themselves, use{" "}
        <Link href="/app?tab=tokens" className="font-semibold text-accent underline">Get test tokens</Link>{" "}
        in this app to mint and wrap free cUSDCMock. Then come back and retry.
      </p>
    </div>
  );
}

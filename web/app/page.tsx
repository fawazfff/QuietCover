"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import MarketPanel, { type Solvency } from "@/components/MarketPanel";

const seed = [1.0, 1.0, 0.999, 1.0, 1.001, 1.0, 0.999, 1.0, 1.0, 0.998, 0.999, 1.0];

export default function Home() {
  const [solvency, setSolvency] = useState<Solvency>("unknown");
  const [epochNote, setEpochNote] = useState<string | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    import("@/lib/zama").then(({ readEpochState }) => readEpochState()).then((s) => {
      if (cancelled) return;
      if (s.phase === 0) {
        setSolvency("open");
        setEpochNote("Epoch is open. The solvency result is published when the epoch locks, checked on encrypted totals.");
      } else if (s.solventKnown) {
        setSolvency(s.solvent ? "solvent" : "under");
        setEpochNote("Epoch locked. Solvency was checked on encrypted totals and published by the contract.");
      } else {
        setSolvency("unknown");
        setEpochNote("Epoch locked. Solvency check is being published.");
      }
    }).catch(() => { if (!cancelled) setEpochNote("Could not read the contract just now. The contract page on BscScan is the source of truth."); });
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="mx-auto max-w-[1120px] px-5">
      <section className="grid items-center gap-10 py-12 md:grid-cols-[5fr_7fr] md:py-[72px]">
        <div>
          <p className="mb-5 font-mono text-[13px] uppercase tracking-[0.14em] text-accent">BNB Chain Testnet · Zama FHE · sealed amounts</p>
          <h1 className="text-[42px] font-medium leading-[46px] tracking-tight md:text-[56px] md:leading-[60px]">
            Buy depeg insurance without starting a panic.
          </h1>
          <p className="mt-5 text-base leading-[26px] text-muted">
            A depeg is when a stablecoin that should be worth $1 falls below $1. In this
            prototype the price is simulated and set for the demo epoch. If the epoch settles
            below $0.95, you claim your payout from My position. Your cover amount, premium and
            payout stay encrypted. The market only sees whether the pool is solvent.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/app" className="flex min-h-12 items-center rounded-full bg-accent px-6 text-[15px] font-semibold text-black">
              Launch app
            </Link>
            <Link href="/app?tab=pool" className="flex min-h-12 items-center rounded-full border border-hairline bg-surface px-6 text-[15px] font-medium">
              View pool
            </Link>
          </div>
          <p className="mt-5 text-sm leading-6 text-muted">
            Live on BNB Chain Testnet with Zama FHE. Connect a wallet, grab free test tokens in
            the app, and buy cover like any other blockchain app. Test tokens only, no real value.
          </p>
        </div>
        <MarketPanel series={seed} price={1.0} solvency={solvency} epochNote={epochNote}
          note="Live contract on BNB Chain Testnet, seeded with encrypted underwriter collateral. The price chart is a simulated feed; pool amounts are encrypted onchain." />
      </section>

      <section className="border-t border-hairline py-12 md:py-[72px]">
        <h2 className="text-2xl font-semibold leading-8">How cover works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["1. You buy cover quietly",
             "Say you hold 10,000 of a stablecoin and worry it could fall to $0.80. In the app you use cUSDCMock, a mock test token. You buy 10,000 of cover and pay a 1.0% premium, 100. Both amounts are encrypted in your browser. Nobody sees them, so nobody panics."],
            ["2. Underwriters lock collateral",
             "Underwriters lock encrypted collateral and earn the premiums if nothing happens. When the owner locks the epoch, the contract checks on encrypted totals that collateral covers every buyer and publishes the solvency result."],
            ["3. Claim if it depegs",
             "The demo price is simulated. The owner settles the epoch, and if it settles below $0.95 you claim your payout in My position. Payouts are worked out on encrypted amounts: an 8% depeg on 5,000 of cover pays 400 cUSDCMock. Only you can decrypt your payout."],
          ].map(([title, body]) => (
            <li key={title} className="rounded-2xl border border-hairline bg-surface p-6">
              <h3 className="font-semibold text-accent">{title}</h3>
              <p className="mt-2 text-[15px] leading-6 text-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="grid gap-10 border-t border-hairline py-12 md:grid-cols-2 md:py-[72px]">
        <div>
          <h2 className="text-2xl font-semibold leading-8">What stays sealed</h2>
          <table className="mt-6 w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-hairline text-muted">
                <th className="py-2 pr-4 font-medium">Public</th>
                <th className="py-2 font-medium">Encrypted</th>
              </tr>
            </thead>
            <tbody className="[&_td]:py-2.5 [&_tr]:border-b [&_tr]:border-hairline">
              <tr><td className="pr-4">Simulated price and $0.95 trigger</td><td>Your cover amount</td></tr>
              <tr><td className="pr-4">Epoch phase</td><td>Your premium</td></tr>
              <tr><td className="pr-4">Solvency result at lock</td><td>Underwriter collateral</td></tr>
              <tr><td className="pr-4">Wallet addresses that transacted</td><td>Your payout amount</td></tr>
            </tbody>
          </table>
        </div>
        <div>
          <h2 className="text-2xl font-semibold leading-8">Honest limits</h2>
          <ul className="mt-6 list-disc space-y-2.5 pl-5 text-[15px] leading-6 text-muted">
            <li>Testnet prototype. Tokens are Zama mocks with no value.</li>
            <li>One asset, one trigger, one epoch at a time.</li>
            <li>The price feed is simulated and labelled, so a depeg can be previewed on demand in the Pool tab. A production version needs a real price oracle.</li>
            <li>The owner sets the simulated demo price and locks and settles the epoch in this prototype. A production version needs time-based phases and a permissionless settle.</li>
            <li>Wallet addresses that buy, underwrite or claim are public, like any blockchain app. The amounts stay sealed.</li>
            <li>Insurance is regulated. This is a hackathon build, not a product you can buy cover from today.</li>
          </ul>
          <Link href="/how-it-works" className="mt-5 inline-block text-sm font-medium text-accent">
            Read how it works, in plain words
          </Link>
        </div>
      </section>

      <section className="mb-16 rounded-2xl bg-accent px-6 py-12 text-black md:px-12">
        <h2 className="max-w-[640px] text-[32px] font-medium leading-[38px] tracking-tight">
          Open the app and try it with free test tokens.
        </h2>
        <p className="mt-3 max-w-[640px] text-[15px] leading-6">
          Connect, get test tokens, buy cover, then decrypt your own amount. Nobody else can.
          Simulate a fall to $0.92 in the Pool tab to see what it pays.
        </p>
        <Link href="/app" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-black px-6 text-[15px] font-semibold text-white">
          Launch app
        </Link>
      </section>
    </div>
  );
}

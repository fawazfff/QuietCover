"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import MarketPanel, { type Solvency } from "@/components/MarketPanel";
import { IS_LIVE } from "@/lib/config";

const seed = [1.0, 1.0, 0.999, 1.0, 1.001, 1.0, 0.999, 1.0, 1.0, 0.998, 0.999, 1.0];

export default function Home() {
  const [series, setSeries] = useState(seed);
  const [solvency, setSolvency] = useState<Solvency>(IS_LIVE ? "unknown" : "solvent");
  const [epochNote, setEpochNote] = useState<string | undefined>(undefined);
  useEffect(() => {
    if (!IS_LIVE) return;
    let cancelled = false;
    import("@/lib/zama").then(({ readEpochState }) => readEpochState()).then((s) => {
      if (cancelled) return;
      if (s.phase === 0) {
        setSolvency("open");
        setEpochNote("Epoch is open on BSC testnet. SOLVENT is published when the epoch locks, checked on encrypted totals.");
      } else if (s.solventKnown) {
        setSolvency(s.solvent ? "solvent" : "under");
        setEpochNote("Epoch locked. Solvency above was checked on encrypted totals and published by the contract.");
      } else {
        setSolvency("unknown");
        setEpochNote("Epoch locked. Solvency check is being published.");
      }
    }).catch(() => { if (!cancelled) setEpochNote("Could not read the contract just now. The epoch state on BscScan is the source of truth."); });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => {
      setSeries((s) => {
        const last = s[s.length - 1];
        const next = Math.min(1.002, Math.max(0.997, last + (Math.random() - 0.5) * 0.0012));
        return [...s.slice(-23), next];
      });
    }, 1600);
    return () => clearInterval(id);
  }, []);
  const price = series[series.length - 1];

  return (
    <div className="mx-auto max-w-[1120px] px-5">
      <section className="grid items-center gap-10 py-12 md:grid-cols-[5fr_7fr] md:py-[72px]">
        <div>
          <p className="mb-5 font-mono text-[13px] uppercase tracking-[0.14em] text-accent">BSC testnet · Zama FHE · sealed amounts</p>
          <h1 className="text-[42px] font-medium leading-[46px] tracking-tight md:text-[56px] md:leading-[60px]">
            Buy depeg insurance without starting a panic.
          </h1>
          <p className="mt-5 text-base leading-[26px] text-muted">
            A depeg is when a stablecoin that should be worth $1 falls below $1. Cover pays out automatically if it trades below $0.95 for the epoch.
            Your cover amount, premium and payout stay encrypted. The market only sees whether
            the pool is solvent.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/buy" className="flex min-h-11 items-center rounded bg-accent px-5 text-sm font-semibold text-black">
              Buy cover
            </Link>
            <Link href="/demo" className="flex min-h-11 items-center rounded border border-hairline bg-surface px-5 text-sm font-medium">
              Run the judge demo
            </Link>
          </div>
          <p className="mt-5 text-sm leading-6 text-muted">
            {IS_LIVE
              ? "Live on BSC testnet with Zama FHE. Test tokens only, no real value."
              : "Demo mode: the panel simulates the epoch until the contract is deployed to BSC testnet. Nothing here is an onchain result yet."}
          </p>
        </div>
        <MarketPanel series={series} price={price} solvency={solvency} epochNote={epochNote}
          demoLabel={IS_LIVE
            ? "Live contract on BSC testnet, seeded with encrypted underwriter collateral. Price chart is a simulated feed; amounts in the pool are encrypted onchain. Test tokens, no real value."
            : "Demo epoch. Simulated price feed. Test tokens, no real value. The trigger rule itself is enforced by the contract."} />
      </section>

      <section className="border-t border-hairline py-12 md:py-[72px]">
        <h2 className="text-2xl font-semibold leading-8">How cover works</h2>
        <ol className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["1. You buy cover quietly",
             "You hold 10,000 USDT and worry it could fall to $0.80. You buy 10,000 of cover and pay a 1.0% premium, 100. Both amounts are encrypted in your browser. Nobody sees them, so nobody panics."],
            ["2. Underwriters lock collateral",
             "Underwriters lock encrypted collateral and earn the premiums if nothing happens. The contract checks on encrypted totals that collateral covers every buyer, and publishes one word: SOLVENT."],
            ["3. The price is the proof",
             "If the stablecoin trades below $0.95 for the epoch, payouts are worked out on encrypted amounts and paid automatically. An 8% depeg on 5,000 of cover pays 400. Only you can decrypt your payout."],
          ].map(([title, body]) => (
            <li key={title} className="rounded-md border border-hairline bg-surface p-6">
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
              <tr><td className="pr-4">Price and $0.95 trigger</td><td>Your cover amount</td></tr>
              <tr><td className="pr-4">Epoch timing</td><td>Your premium</td></tr>
              <tr><td className="pr-4">SOLVENT, yes or no</td><td>Underwriter collateral</td></tr>
              <tr><td className="pr-4">That a payout happened</td><td>Your payout amount</td></tr>
            </tbody>
          </table>
        </div>
        <div>
          <h2 className="text-2xl font-semibold leading-8">Honest limits</h2>
          <ul className="mt-6 list-disc space-y-2.5 pl-5 text-[15px] leading-6 text-muted">
            <li>Testnet prototype. Tokens are Zama mocks with no value.</li>
            <li>One asset, one trigger, one epoch at a time.</li>
            <li>The demo epoch uses a simulated price feed so judges can see a depeg on demand. A production version needs a real price oracle.</li>
            <li>Insurance is regulated. This is a hackathon build, not a product you can buy cover from today.</li>
          </ul>
          <Link href="/how-it-works" className="mt-5 inline-block text-sm font-medium text-accent">
            Read how it works, in plain words
          </Link>
        </div>
      </section>

      <section className="mb-16 bg-accent px-6 py-12 text-black md:px-12">
        <h2 className="max-w-[640px] text-[32px] font-medium leading-[38px] tracking-tight">
          See a depeg pay out without anyone seeing the amount.
        </h2>
        <p className="mt-3 max-w-[640px] text-[15px] leading-6">
          Six steps, sixty seconds. 5,000 of cover, price falls to $0.920, payout decrypts to 400.
          A stranger wallet tries the same payout and gets denied.
        </p>
        <Link href="/demo" className="mt-6 inline-flex min-h-11 items-center rounded bg-black px-5 text-sm font-semibold text-white">
          Run the judge demo
        </Link>
      </section>
    </div>
  );
}

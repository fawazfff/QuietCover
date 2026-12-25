"use client";
import { useEffect, useRef, useState } from "react";
import MarketPanel, { MaskedRow, type Solvency } from "@/components/MarketPanel";
import { IS_LIVE } from "@/lib/config";

const steps = [
  { title: "Buy cover", body: "A treasury buys 5,000 of cover and pays a 50 premium. Both amounts are encrypted, so the market sees no panic signal." },
  { title: "Post collateral", body: "An underwriter locks 10,000 of collateral, also encrypted, to earn the premiums." },
  { title: "Check solvency", body: "The epoch locks. The contract compares total cover with total collateral on encrypted data and publishes one word." },
  { title: "Crash the price", body: "The simulated feed falls from $1.000 to $0.920 and stays below the $0.95 trigger. The trigger fires." },
  { title: "Decrypt the payout", body: "Payout is cover times the 8% depeg: 400. It lands encrypted. Only the buyer wallet can decrypt it." },
  { title: "Try as a stranger", body: "A second wallet tries to decrypt the same payout. It is denied. That denial is the product." },
];

const flat = [1.0, 1.0, 0.999, 1.0, 1.001, 1.0, 0.999, 1.0, 1.0, 0.999, 1.0, 1.0];

export default function DemoPage() {
  const [step, setStep] = useState(0); // steps completed
  const [series, setSeries] = useState(flat);
  const [crashing, setCrashing] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const price = series[series.length - 1];
  const solvency: Solvency = step >= 3 ? "solvent" : "unknown";

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function crash() {
    setCrashing(true);
    const target = [0.995, 0.985, 0.972, 0.958, 0.945, 0.933, 0.925, 0.92, 0.92, 0.921, 0.92];
    let i = 0;
    timer.current = setInterval(() => {
      const value = target[i];
      setSeries((s) => [...s.slice(-23), value]);
      i += 1;
      if (i >= target.length) {
        if (timer.current) clearInterval(timer.current);
        setCrashing(false);
        setStep(4);
      }
    }, 220);
  }

  function advance() {
    if (step === 3) { crash(); return; }
    setStep((s) => Math.min(s + 1, 6));
  }
  function reset() {
    if (timer.current) clearInterval(timer.current);
    setCrashing(false); setSeries(flat); setStep(0);
  }

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-12 md:py-[72px]">
      <h1 className="text-[40px] font-medium leading-[46px] tracking-tight">Judge demo</h1>
      <p className="mt-3 max-w-[640px] text-base leading-[26px] text-muted">
        Sixty seconds, six steps. Buy cover quietly, watch the price crash, decrypt the payout,
        then watch a stranger get denied.
      </p>
      <p className="mt-4 max-w-[640px] rounded border border-hairline bg-muted-surface px-4 py-3 text-[13px] leading-5 text-locked">
        {IS_LIVE
          ? "Simulated walkthrough with the exact contract maths (5,000 cover, 8% depeg, 400 payout). No result on this page is onchain. The Buy cover and Underwrite pages are live against the real contract on BSC testnet."
          : "Demo mode. The contract is not deployed to BSC testnet yet, so this walkthrough is simulated with the exact contract maths (5,000 cover, 8% depeg, 400 payout). No result here is onchain."}
      </p>

      <div className="mt-10 grid gap-10 md:grid-cols-[5fr_7fr]">
        <ol className="space-y-2">
          {steps.map((s, i) => {
            const done = step > i;
            const current = step === i;
            return (
              <li key={s.title}
                className={`rounded-md border p-5 ${current ? "border-accent bg-surface" : "border-hairline bg-surface"}`}>
                <p className="flex items-baseline justify-between font-medium">
                  <span>{i + 1}. {s.title}</span>
                  {done && <span className="font-mono text-[13px] text-solvent">done</span>}
                </p>
                <p className="mt-1.5 text-sm leading-6 text-muted">{s.body}</p>
                {i === 4 && step >= 5 && (
                  <p className="mt-2 font-mono text-sm text-solvent">Payout decrypted by buyer: 400 cUSDCMock</p>
                )}
                {i === 5 && step >= 6 && (
                  <p className="mt-2 text-sm font-medium text-trigger">
                    Decryption denied. Only the buyer wallet holds the key.
                  </p>
                )}
              </li>
            );
          })}
          <div className="flex gap-3 pt-2">
            {step < 6 ? (
              <button onClick={advance} disabled={crashing}
                className="min-h-11 rounded bg-accent px-5 text-sm font-semibold text-black disabled:opacity-60">
                {crashing ? "Price falling…" : `Run step ${step + 1}: ${steps[step].title}`}
              </button>
            ) : (
              <button onClick={reset}
                className="min-h-11 rounded bg-accent px-5 text-sm font-semibold text-black">
                Run it again
              </button>
            )}
            {step > 0 && step < 6 && (
              <button onClick={reset}
                className="min-h-11 rounded border border-hairline bg-surface px-4 text-sm font-medium">
                Reset
              </button>
            )}
          </div>
        </ol>

        <div>
          <MarketPanel series={series} price={price} solvency={solvency}
            epochNote="Simulated epoch. In the live contract, cover cannot be bought after the epoch locks."
            demoLabel="Demo epoch. Simulated price feed. Test tokens, no real value."
            payoutRow={step >= 4 ? (
              <MaskedRow label="Buyer payout"
                value={step >= 5 ? "400 cUSDCMock" : undefined} />
            ) : undefined} />
          <p className="mt-4 text-sm leading-6 text-muted">
            {step < 3 && "Amounts are masked from the first step. The panel never shows cover or collateral, because the contract cannot read them either."}
            {step === 3 && "SOLVENT is the only aggregate the public gets. It is computed by comparing encrypted totals, then publicly decrypting just that boolean."}
            {step >= 4 && price < 0.95 && "Trigger fired at $0.95. On the explorer, the payout transaction shows no amount."}
          </p>
        </div>
      </div>
    </div>
  );
}

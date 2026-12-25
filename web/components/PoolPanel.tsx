"use client";
import { useEffect, useRef, useState } from "react";
import MarketPanel, { MaskedRow, type Solvency } from "./MarketPanel";

const flat = [1.0, 1.0, 0.999, 1.0, 1.001, 1.0, 0.999, 1.0, 1.0, 0.998, 0.999, 1.0];

export default function PoolPanel() {
  const [series, setSeries] = useState(flat);
  const [solvency, setSolvency] = useState<Solvency>("unknown");
  const [epochNote, setEpochNote] = useState("Reading the contract on BNB Chain Testnet…");
  const [simCover, setSimCover] = useState(5000);
  const [simPrice, setSimPrice] = useState(1.0);
  const [simulated, setSimulated] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    let cancelled = false;
    import("@/lib/zama").then(({ readEpochState }) => readEpochState()).then((s) => {
      if (cancelled) return;
      if (s.phase === 0) {
        setSolvency("open");
        setEpochNote("Epoch is open. Buy cover or post collateral in the tabs above. SOLVENT is published when the epoch locks, checked on encrypted totals.");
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

  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  function simulate() {
    if (timer.current) clearInterval(timer.current);
    setSimulated(true);
    const target = [0.995, 0.985, 0.972, 0.958, 0.945, 0.933, 0.925, 0.92, 0.92];
    let i = 0;
    timer.current = setInterval(() => {
      const v = target[i];
      setSeries((s) => [...s.slice(-23), v]);
      setSimPrice(v);
      i += 1;
      if (i >= target.length && timer.current) clearInterval(timer.current);
    }, 240);
  }
  function resetSim() {
    if (timer.current) clearInterval(timer.current);
    setSeries(flat); setSimPrice(1.0); setSimulated(false);
  }

  const price = series[series.length - 1];
  const payout = simPrice < 0.95 ? simCover * (1 - simPrice) : 0;

  return (
    <div className="grid gap-4">
      <MarketPanel series={series} price={price} solvency={solvency} epochNote={epochNote}
        note="Live contract on BNB Chain Testnet, seeded with encrypted underwriter collateral. The price chart is a simulated feed; pool amounts are encrypted onchain. Test tokens, no real value."
        payoutRow={simulated ? (
          <MaskedRow label="Simulated payout" value={`${payout.toLocaleString(undefined, { maximumFractionDigits: 0 })} cUSDCMock`} />
        ) : undefined} />

      <section aria-label="Simulate a depeg" className="rounded-2xl border border-hairline bg-surface p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">Simulate a depeg</h2>
          <span className="rounded-full bg-muted-surface px-3 py-1 font-mono text-xs text-muted">Preview only, nothing onchain</span>
        </div>
        <p className="mt-1 text-sm leading-6 text-muted">
          See what a fall pays before you buy. This preview uses the exact contract rule:
          payout is cover times the size of the fall, and it only pays below $0.95.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sim-cover" className="text-[13px] text-muted">
              Cover amount: <span className="font-mono text-ink">{simCover.toLocaleString()}</span>
            </label>
            <input id="sim-cover" type="range" min={1000} max={50000} step={1000} value={simCover}
              onChange={(e) => setSimCover(Number(e.target.value))} className="mt-2 w-full accent-[#f0b90b]" />
          </div>
          <div>
            <label htmlFor="sim-price" className="text-[13px] text-muted">
              Stablecoin price: <span className="font-mono text-ink">${simPrice.toFixed(3)}</span>
            </label>
            <input id="sim-price" type="range" min={0.8} max={1} step={0.005} value={simPrice}
              onChange={(e) => { setSimPrice(Number(e.target.value)); setSimulated(true); }} className="mt-2 w-full accent-[#f0b90b]" />
          </div>
        </div>
        <dl className="mt-4 space-y-2.5 text-sm">
          <div className="flex justify-between"><dt className="text-muted">Premium at 1.0%</dt>
            <dd className="font-mono">{(simCover * 0.01).toLocaleString()} cUSDCMock</dd></div>
          <div className="flex justify-between"><dt className="text-muted">Payout at ${simPrice.toFixed(3)}</dt>
            <dd className={`font-mono font-semibold ${payout > 0 ? "text-solvent" : ""}`}>
              {payout > 0 ? `${payout.toLocaleString(undefined, { maximumFractionDigits: 0 })} cUSDCMock` : "0, trigger not hit"}
            </dd></div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={simulate} className="min-h-11 rounded-full bg-accent px-5 text-sm font-semibold text-black">
            Simulate fall to $0.92
          </button>
          <button onClick={resetSim} className="min-h-11 rounded-full border border-hairline px-4 text-sm font-medium">
            Reset preview
          </button>
        </div>
        <p className="mt-3 text-[13px] leading-5 text-muted">
          In the real pool the payout lands encrypted and only the buyer wallet can decrypt it.
          A different wallet trying the same payout is denied.
        </p>
      </section>
    </div>
  );
}

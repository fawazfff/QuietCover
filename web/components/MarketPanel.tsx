"use client";
import { useEffect, useState } from "react";
import { TRIGGER_PRICE } from "@/lib/config";

export type Solvency = "solvent" | "under" | "unknown" | "open";

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="4" y="10" width="16" height="10" rx="2" stroke="currentColor" strokeWidth="2" />
      <path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}

export function MaskedRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="flex items-center justify-between rounded bg-muted-surface px-4 py-3">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="flex items-center gap-2 font-mono text-sm text-locked">
        <LockIcon /> {value ?? "••••••"}
      </span>
    </div>
  );
}

function Chart({ series, price }: { series: number[]; price: number }) {
  const W = 520, H = 180, PAD = 8;
  const min = 0.9, max = 1.02;
  const x = (i: number) => PAD + (i / Math.max(series.length - 1, 1)) * (W - PAD * 2);
  const y = (v: number) => PAD + (1 - (v - min) / (max - min)) * (H - PAD * 2);
  const points = series.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const triggered = price < TRIGGER_PRICE;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img"
      aria-label={`Stablecoin price chart, currently ${price.toFixed(3)} dollars, payout trigger at 0.95 dollars`}>
      <line x1={PAD} x2={W - PAD} y1={y(TRIGGER_PRICE)} y2={y(TRIGGER_PRICE)}
        stroke="#f6465d" strokeWidth="1.5" strokeDasharray="6 5" />
      <text x={W - PAD} y={y(TRIGGER_PRICE) - 6} textAnchor="end" fontSize="12" fill="#f6465d" fontFamily="monospace">
        Payout trigger $0.95
      </text>
      <polyline points={points} fill="none" stroke={triggered ? "#f6465d" : "#f0b90b"}
        strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(series.length - 1)} cy={y(price)} r="4" fill={triggered ? "#f6465d" : "#f0b90b"} />
    </svg>
  );
}

function useCountdown() {
  const [left, setLeft] = useState("--:--:--");
  useEffect(() => {
    const end = Date.now() + 6 * 3600e3 + 12 * 60e3 + 44e3;
    const tick = () => {
      const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
      const p = (n: number) => String(n).padStart(2, "0");
      setLeft(`${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return left;
}

export default function MarketPanel({
  series, price, solvency, demoLabel, payoutRow, epochNote,
}: {
  series: number[];
  price: number;
  solvency: Solvency;
  demoLabel?: string;
  payoutRow?: React.ReactNode;
  epochNote?: string;
}) {
  const countdown = useCountdown();
  const triggered = price < TRIGGER_PRICE;
  return (
    <section aria-label="Live market panel"
      className="rounded-md border border-hairline bg-surface p-6">
      <div className="flex items-baseline justify-between gap-4">
        <span className="font-mono text-[13px] text-muted">USDT/USD · demo epoch</span>
        <span className={`font-mono text-2xl font-semibold ${triggered ? "text-trigger" : "text-ink"}`}>
          ${price.toFixed(3)}
        </span>
      </div>
      <div className="mt-3"><Chart series={series} price={price} /></div>

      <div className="mt-4 flex items-center justify-between border-y border-hairline py-4">
        <span className="text-[13px] text-muted">Pool status, the only public aggregate</span>
        {solvency === "solvent" && (
          <span className="font-mono text-xl font-semibold tracking-[0.02em] text-solvent">SOLVENT</span>
        )}
        {solvency === "under" && (
          <span className="font-mono text-xl font-semibold tracking-[0.02em] text-trigger">UNDER-COLLATERALISED</span>
        )}
        {solvency === "open" && (
          <span className="font-mono text-xl font-semibold tracking-[0.02em] text-accent">EPOCH OPEN</span>
        )}
        {solvency === "unknown" && (
          <span className="font-mono text-xl font-semibold tracking-[0.02em] text-muted">CHECKING…</span>
        )}
      </div>

      <div className="mt-4 grid gap-2">
        <MaskedRow label="Total cover bought" />
        <MaskedRow label="Total underwriter collateral" />
        {payoutRow}
      </div>
      <p className="mt-3 text-[13px] leading-5 text-muted">
        Masked because the contract itself cannot read these amounts. It adds and compares them encrypted.
      </p>
      <p className="mt-4 font-mono text-[13px] text-muted">
        {epochNote ?? `Epoch ends in ${countdown}. Cover cannot be bought after the epoch locks.`}
      </p>
      {demoLabel && (
        <p className="mt-4 rounded border border-hairline bg-muted-surface px-4 py-3 text-[13px] leading-5 text-locked">
          {demoLabel}
        </p>
      )}
    </section>
  );
}

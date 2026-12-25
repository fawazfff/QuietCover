"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import FlowForm from "@/components/FlowForm";
import SelfFund from "@/components/SelfFund";
import Position from "@/components/Position";
import PoolPanel from "@/components/PoolPanel";

const tabs = [
  { id: "cover", label: "Cover" },
  { id: "underwrite", label: "Underwrite" },
  { id: "position", label: "My position" },
  { id: "pool", label: "Pool" },
  { id: "tokens", label: "Get test tokens" },
] as const;
type TabId = (typeof tabs)[number]["id"];

function AppShell() {
  const params = useSearchParams();
  const router = useRouter();
  const initial = tabs.some((t) => t.id === params.get("tab")) ? (params.get("tab") as TabId) : "cover";
  const [tab, setTab] = useState<TabId>(initial);

  useEffect(() => {
    const t = params.get("tab");
    if (t && tabs.some((x) => x.id === t)) setTab(t as TabId);
  }, [params]);

  function select(id: TabId) {
    setTab(id);
    router.replace(id === "cover" ? "/app" : `/app?tab=${id}`, { scroll: false });
  }

  return (
    <div className="mx-auto max-w-[760px] px-4 py-8 sm:px-5 md:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[28px] font-semibold leading-9 tracking-tight">Sealed depeg cover</h1>
          <p className="mt-1 text-sm text-muted">
            Simulated stablecoin / USD · payout trigger $0.95 · premium 1.0% · amounts encrypted with Zama FHE
          </p>
        </div>
        <span className="rounded-full border border-hairline bg-surface px-3 py-1.5 font-mono text-xs text-muted">
          Testnet · test tokens
        </span>
      </div>

      <div role="tablist" aria-label="App sections"
        className="mt-6 flex gap-1 overflow-x-auto rounded-full border border-hairline bg-surface p-1">
        {tabs.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => select(t.id)}
            className={`min-h-11 flex-1 whitespace-nowrap rounded-full px-3 text-sm ${tab === t.id ? "bg-accent font-semibold text-black" : "text-muted hover:text-ink"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === "cover" && <FlowForm kind="buy" onViewPosition={() => select("position")} />}
        {tab === "underwrite" && <FlowForm kind="underwrite" onViewPosition={() => select("position")} />}
        {tab === "position" && <Position />}
        {tab === "pool" && <PoolPanel />}
        {tab === "tokens" && <SelfFund />}
      </div>

      {(tab === "cover" || tab === "underwrite") && (
        <p className="mt-4 text-center text-[13px] leading-5 text-muted">
          No test tokens yet?{" "}
          <button onClick={() => select("tokens")} className="font-medium text-accent underline">Get them free</button>
          {" "}· See the pool and simulate a depeg in the{" "}
          <button onClick={() => select("pool")} className="font-medium text-accent underline">Pool tab</button>
        </p>
      )}
    </div>
  );
}

export default function AppPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-[760px] px-5 py-12 text-muted">Loading app…</div>}>
      <AppShell />
    </Suspense>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet, shortAddress } from "@/lib/wallet";

export default function Header() {
  const path = usePathname();
  const { address, chainId, connecting, switching, connect, switchNetwork, error } = useWallet();
  const wrongChain = !!address && chainId !== null && chainId !== 97;
  return (
    <header className="sticky top-0 z-20 border-b border-hairline bg-bg/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-[1200px] items-center gap-3 px-4 py-2 sm:px-5">
        <Link href="/" className="flex items-center gap-2.5 text-[16px] font-bold uppercase tracking-wide">
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-lg bg-accent font-mono text-[14px] font-bold text-black">Q</span>
          <span className="hidden sm:inline">QuietCover</span>
        </Link>
        <nav className="ml-2 hidden items-center gap-1 text-sm md:flex" aria-label="Main">
          <Link href="/app" className={`rounded-full px-3.5 py-2 ${path.startsWith("/app") ? "bg-muted-surface font-semibold text-ink" : "text-muted hover:text-ink"}`}>App</Link>
          <Link href="/app?tab=pool" className="rounded-full px-3.5 py-2 text-muted hover:text-ink">Pool</Link>
          <Link href="/how-it-works" className={`rounded-full px-3.5 py-2 ${path === "/how-it-works" ? "bg-muted-surface font-semibold text-ink" : "text-muted hover:text-ink"}`}>How it works</Link>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <span className={`hidden items-center gap-2 rounded-full border px-3 py-2 font-mono text-xs sm:flex ${wrongChain ? "border-trigger text-trigger" : "border-hairline bg-surface text-muted"}`}>
            <span aria-hidden="true" className={`h-2 w-2 rounded-full ${wrongChain ? "bg-trigger" : "bg-accent"}`} />
            {wrongChain ? `Chain ${chainId}` : "BNB Chain Testnet"}
          </span>
          <button onClick={connect} disabled={connecting}
            className="min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-black disabled:opacity-60">
            {connecting ? "Connecting…" : address ? shortAddress(address) : "Connect wallet"}
          </button>
        </div>
      </div>
      {wrongChain && (
        <p className="border-t border-hairline px-5 py-2 text-center text-sm text-trigger">
          Wrong network. QuietCover runs on BNB Chain Testnet (chain 97).{" "}
          <button onClick={switchNetwork} disabled={switching} className="font-semibold underline disabled:opacity-60">{switching ? "Switching…" : "Switch network"}</button>
        </p>
      )}
      {error && <p role="alert" className="border-t border-hairline px-5 py-2 text-center text-sm text-trigger">{error}</p>}
    </header>
  );
}

"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet, shortAddress } from "@/lib/wallet";
import { IS_LIVE } from "@/lib/config";

const links = [
  { href: "/", label: "Market" },
  { href: "/buy", label: "Buy cover" },
  { href: "/underwrite", label: "Underwrite" },
  { href: "/demo", label: "Judge demo" },
  { href: "/how-it-works", label: "How it works" },
];

export default function Header() {
  const path = usePathname();
  const { address, chainId, connecting, connect, error } = useWallet();
  return (
    <header className="sticky top-0 z-10 border-b border-hairline bg-bg/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 max-w-[1120px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2">
        <Link href="/" className="flex items-center gap-2.5 text-[17px] font-bold uppercase tracking-wide"><span aria-hidden="true" className="grid h-7 w-7 place-items-center bg-accent font-mono text-[13px] font-bold text-black">Q</span>QuietCover</Link>
        <nav className="order-3 flex w-full flex-wrap gap-x-5 gap-y-1 text-sm md:order-none md:w-auto">
          {links.map((l) => (
            <Link key={l.href} href={l.href}
              className={path === l.href ? "font-semibold text-accent" : "text-muted hover:text-ink"}>
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="hidden font-mono text-xs text-muted sm:inline">
            BSC testnet{IS_LIVE ? "" : " · demo mode"}
          </span>
          <button onClick={connect} disabled={connecting}
            className="min-h-11 rounded bg-accent px-4 text-sm font-semibold text-black disabled:opacity-60">
            {connecting ? "Connecting…" : address ? shortAddress(address) : "Connect wallet"}
          </button>
        </div>
      </div>
      {address && chainId !== null && chainId !== 97 && (
        <p className="border-t border-hairline px-5 py-2 text-center text-sm text-trigger">
          Wallet is on chain {chainId}. QuietCover runs on BSC testnet, chain 97. Connect again to switch.
        </p>
      )}
      {error && <p className="border-t border-hairline px-5 py-2 text-center text-sm text-trigger">{error}</p>}
    </header>
  );
}

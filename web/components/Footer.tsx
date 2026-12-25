import { EXPLORER, IS_LIVE, QUIETCOVER_ADDRESS } from "@/lib/config";

export default function Footer() {
  return (
    <footer className="border-t border-hairline">
      <div className="mx-auto flex max-w-[1120px] flex-wrap gap-x-8 gap-y-2 px-5 py-8 text-sm text-muted">
        <span>QuietCover, sealed depeg insurance. Building on BNB Chain, encrypted with Zama FHE. BNB Privacy Hackathon, Zama track.</span>
        {IS_LIVE ? (
          <a className="font-mono text-[13px] hover:text-ink" target="_blank" rel="noreferrer"
            href={`${EXPLORER}/address/${QUIETCOVER_ADDRESS}`}>
            Contract {QUIETCOVER_ADDRESS.slice(0, 10)}… on BSC testnet
          </a>
        ) : (
          <span>Contract deployment to BSC testnet pending. This site is in labelled demo mode.</span>
        )}
        <span>Test tokens only. No real value. Not a regulated insurance product.</span>
      </div>
    </footer>
  );
}

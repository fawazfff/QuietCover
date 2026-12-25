import { EXPLORER, QUIETCOVER_ADDRESS } from "@/lib/config";
import Logo from "./Logo";

export default function Footer() {
  return (
    <footer className="border-t border-hairline">
      <div className="mx-auto flex max-w-[1200px] flex-wrap gap-x-8 gap-y-2 px-5 py-8 text-sm text-muted">
        <span className="flex items-center gap-2.5"><Logo size={28} /><span>QuietCover, sealed depeg insurance. Building on BNB Chain, encrypted with Zama FHE. BNB Privacy Hackathon, Zama track.</span></span>
        <a className="font-mono text-[13px] hover:text-ink" target="_blank" rel="noreferrer"
          href={`${EXPLORER}/address/${QUIETCOVER_ADDRESS}`}>
          Contract {QUIETCOVER_ADDRESS.slice(0, 10)}… on BNB Chain Testnet
        </a>
        <a className="hover:text-ink" target="_blank" rel="noreferrer" href="https://github.com/fawazfff/QuietCover">GitHub</a>
        <a className="hover:text-ink" target="_blank" rel="noreferrer" href="https://x.com/fawaztechyt_/status/2136495800373113335">X thread</a>
        <a className="hover:text-ink" target="_blank" rel="noreferrer" href="https://youtu.be/RpjQA17eJLA">YouTube demo</a>
        <span>Test tokens only. No real value. Not a regulated insurance product.</span>
      </div>
    </footer>
  );
}

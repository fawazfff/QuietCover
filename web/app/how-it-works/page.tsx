import Link from "next/link";

export default function HowItWorks() {
  return (
    <div className="mx-auto max-w-[760px] px-5 py-12 md:py-[72px]">
      <h1 className="text-[40px] font-medium leading-[46px] tracking-tight">How QuietCover works</h1>

      <h2 className="mt-10 text-xl font-semibold">What a depeg is</h2>
      <p className="mt-3 leading-[26px] text-muted">
        A stablecoin is supposed to stay at one dollar. Sometimes it does not. If you hold
        10,000 of a stablecoin and it falls to $0.80, you have lost $2,000. Insurance against that is a
        normal idea. The problem is buying it on a public blockchain: everyone sees a big
        wallet protecting itself, everyone knows how much it holds, and people start selling.
        The insurance can help cause the crash it was bought for.
      </p>

      <h2 className="mt-10 text-xl font-semibold">The two sides</h2>
      <p className="mt-3 leading-[26px] text-muted">
        A holder buys cover for an encrypted amount and pays an encrypted premium, 1.0% of
        cover for the epoch. In the app the token is cUSDCMock, a mock test token with no
        value. Underwriters lock encrypted collateral and earn those premiums if nothing
        happens. In this prototype the price is simulated and set for the demo epoch, and the
        owner locks and settles the epoch. If it settles below $0.95, each buyer claims their
        payout in My position: cover amount times the size of the fall. An 8% fall on 5,000
        of cover pays 400 cUSDCMock.
      </p>

      <h2 className="mt-10 text-xl font-semibold">What the encryption actually does</h2>
      <p className="mt-3 leading-[26px] text-muted">
        QuietCover uses Zama FHE on BNB Smart Chain testnet. FHE lets the contract do maths on
        numbers it cannot see. It adds up encrypted cover, adds up encrypted collateral,
        compares the two to check the pool can pay everyone, and works out each payout from
        encrypted cover. At lock the contract publishes the solvency result. Wallet addresses
        that transacted are public, but amounts are not. A buyer can decrypt only their own
        cover and payout. An underwriter can decrypt only their own collateral and premium
        share. Nobody else can, including us.
      </p>

      <h2 className="mt-10 text-xl font-semibold">Why epochs lock</h2>
      <p className="mt-3 leading-[26px] text-muted">
        Cover cannot be bought after the epoch locks. That stops anyone buying insurance after
        bad news breaks, which would break the pool for everyone who paid honestly.
      </p>

      <h2 className="mt-10 text-xl font-semibold">Honest limits</h2>
      <ul className="mt-3 list-disc space-y-2.5 pl-5 leading-[26px] text-muted">
        <li>Testnet prototype with mock tokens that have no value.</li>
        <li>One asset, one trigger, one epoch at a time.</li>
        <li>The price feed is simulated and clearly labelled, so a depeg can be previewed on demand in the Pool tab. The trigger rule itself is enforced by the contract. Production needs a real price oracle.</li>
        <li>The owner sets the simulated demo price and locks and settles the epoch in this prototype. Production needs time-based phases and a permissionless settle.</li>
        <li>Wallet addresses that buy, underwrite or claim are public. Only the amounts are sealed.</li>
        <li>Insurance is regulated. A real version needs an audit and legal review before it touches real money.</li>
      </ul>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/app" className="flex min-h-11 items-center rounded-full bg-accent px-5 text-sm font-semibold text-black">
          Launch app
        </Link>
        <Link href="/app?tab=cover" className="flex min-h-11 items-center rounded-full border border-hairline bg-surface px-5 text-sm font-medium">
          Buy cover
        </Link>
      </div>
    </div>
  );
}

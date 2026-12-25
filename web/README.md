# QuietCover web

Frontend for QuietCover, sealed depeg insurance. BNB Privacy Hackathon, Zama track.
Next.js + Tailwind, BNB/Zama yellow-on-black system, v3 dApp shell modelled on familiar swap-app layouts (Uniswap/PancakeSwap/Aave).

## Run

```bash
npm install
npm run dev    # http://localhost:3000
npm run build
```

## Live contract

Live instance on BNB Chain Testnet (chain 97), deployed 25 Dec 2026, epoch Open and
seeded with 10,000 cUSDCMock encrypted underwriter collateral:

- Contract: `0x48A63AFDeBf90853735BE92a9D42634Fa181de99`
  https://testnet.bscscan.com/address/0x48A63AFDeBf90853735BE92a9D42634Fa181de99
- This address is the built-in default in `lib/config.ts`.
  `NEXT_PUBLIC_QUIETCOVER_ADDRESS` overrides it (see `.env.example`).

## Using the app

1. Connect an injected wallet; the site switches it to BSC testnet (chain 97).
   A little tBNB for gas comes from the BNB Chain faucet.
2. No test tokens? The Get test tokens tab mints free USDCMock, approves the
   wrapper, and wraps it into cUSDCMock (encrypted balance).
3. Buy cover or underwrite: the amount is encrypted in the browser with
   `@zama-fhe/sdk` (bscTestnet preset, explicit Sepolia keyVerification because
   chain 97 has no KMSGeneration contract), the contract gets a time-bounded
   cUSDCMock operator grant if needed, then the real transaction is sent.
4. In My position, decrypt your own cover/collateral/payout with your wallet.
   Nobody else can. Claim buttons appear there after settlement.

The Pool tab reads epoch phase/solvency live from the contract (EPOCH OPEN
until the owner locks; SOLVENT only after the onchain check publishes).
The price chart is a labelled simulated feed. Simulate a depeg in the Pool
tab is a preview with the exact contract maths; no result there is onchain.

Logo: umbrella-padlock mark. Faucet help panel guides low-gas wallets to free tBNB.

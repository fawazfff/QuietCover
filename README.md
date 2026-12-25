# QuietCover

**Buy insurance against a stablecoin depeg without telling the market you are scared.**

Built for the BNB Chain Privacy Hackathon, Zama track (Confidential Onchain Finance).
Live on BNB Smart Chain testnet (chain 97) with Zama Protocol FHE. Test tokens only, no real value.

**Try it:** [Live app](https://quietcover.vercel.app) ·
[X thread](https://x.com/fawaztechyt_/status/2136495800373113335) ·
[YouTube demo](https://youtu.be/RpjQA17eJLA) ·
[HackQuest project](https://www.hackquest.io/projects/QuietCover)

![QuietCover home: live market panel, masked amounts, epoch status](docs/images/home-desktop.png)

## The problem, in plain words

A stablecoin is supposed to stay at one dollar. Sometimes it does not. If you hold a lot of
one and it drops to eighty cents, you lose real money fast. Insurance against that is a good
idea, but buying it on a public blockchain is a panic signal: everyone sees a big wallet
protecting itself, everyone learns how much it holds, and people start selling. The insurance
can help cause the crash it was bought for. Underwriters have the mirror problem: nobody wants
to broadcast how much capital they have committed.

QuietCover is depeg insurance where every amount stays sealed. When the epoch locks, the
contract publishes the solvency result (**SOLVENT** or not), checked on encrypted totals.

## Live on BSC testnet

| What | Address / link |
|---|---|
| Live instance (epoch Open, seeded with 10,000 encrypted collateral) | [`0x48A63AFDeBf90853735BE92a9D42634Fa181de99`](https://testnet.bscscan.com/address/0x48A63AFDeBf90853735BE92a9D42634Fa181de99) |
| Live instance deploy tx | [`0xe2502cbd…bf595`](https://testnet.bscscan.com/tx/0xe2502cbd5a21e4d15f1440f5cfe6e56d4bdc6b1b4047716709a2e986c46bf595) |
| Seed underwrite tx (10,000 collateral, encrypted) | [`0xcdeb8ae6…bb75`](https://testnet.bscscan.com/tx/0xcdeb8ae6cace83f444adaae36289587fce1da78e6668b66aa92f3b07a9acbb75) |
| Smoke-test instance (epoch settled, full lifecycle proven) | [`0x3b07b23321a79F9A52E6F885Dfcca3195ba765d5`](https://testnet.bscscan.com/address/0x3b07b23321a79F9A52E6F885Dfcca3195ba765d5) |
| cUSDCMock (ERC-7984 confidential token, 6 decimals) | [`0xbD875FBC6048461f703691793049Da082CeF9e78`](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| USDCMock (public mock, free mint) | [`0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`](https://testnet.bscscan.com/address/0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC) |

Parameters: premium 1% of cover, payout trigger $0.95, payout = cover × depeg %.

### Proof it works: live smoke test, 25 Dec 2026

One wallet played owner + underwriter + buyer against the real Zama relayer/KMS on chain 97.
Full record with gas and notes in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

| Step | Tx | Result |
|---|---|---|
| Underwrite 10,000 (encrypted) | [`0x6f844cb7…98128a`](https://testnet.bscscan.com/tx/0x6f844cb7d9386e189610253a07e7e8e4b87f003d9d4359417cff33926b98128a) | collateral decrypts to exactly 10,000 for the owner only |
| Buy cover 5,000 (encrypted, premium pulled encrypted) | [`0x406a7548…20fd`](https://testnet.bscscan.com/tx/0x406a75485d1663314068cadfc6a367a4e88c4a7df86117563dba17ee91bb20fd) | cover decrypts to exactly 5,000 |
| Lock epoch | [`0x8212f9bd…9977d`](https://testnet.bscscan.com/tx/0x8212f9bd77fef16dc9c1dab85b6f61f5f3d985a4db7e40410fbe3c152839977d) | solvency boolean made publicly decryptable |
| Finalize solvency (KMS proof verified onchain) | [`0x8b0b56df…b928`](https://testnet.bscscan.com/tx/0x8b0b56df151c94a641ac76fef1f7fa57a154b0e9e087fa85043f304c1d43b928) | **SOLVENT = true**, computed on ciphertext (5,000 ≤ 10,000) |
| Settle at demo price $0.92 | [`0x1be1cea4…80ef`](https://testnet.bscscan.com/tx/0x1be1cea49c17a79105d6f7396b90f8927013e923796dd2d669fd1f43501b80ef) | SettledTriggered, depeg 800 bps |
| Claim payout | [`0x150e5042…f87`](https://testnet.bscscan.com/tx/0x150e5042590f6cda49eaa076ec330ae756246ea40f3a88647ad3a0835083af87) | payout decrypts to **exactly 400** (8% of 5,000) |

A fresh stranger wallet then tried to decrypt the buyer's payout handle with its own permit
and was denied by the KMS ("not authorized to decrypt handle"). Nobody else can read your
amounts, including us.

## How it works

1. **Underwriters** post encrypted collateral in cUSDCMock (`underwrite`). It is pulled
   confidentially; the contract credits only what actually arrived.
2. **Buyers** buy encrypted cover (`buyCover`). The premium (1% of cover) is computed on the
   encrypted amount and pulled encrypted. Cover is credited only if the full premium arrived
   (`FHE.eq` + `FHE.select`), because ERC-7984 transfers cap silently at balance.
3. **Lock** (`lockEpoch`) closes the epoch and computes `totalCover <= totalCollateral` on
   ciphertext. Only that one boolean is made publicly decryptable.
4. **Finalize** (`finalizeSolvency`) verifies the KMS decryption proof onchain
   (`FHE.checkSignatures`) and publishes SOLVENT true/false. Amounts are never revealed.
5. **Settle**: if the price is below the $0.95 trigger, buyers `claimPayout` and receive
   cover × depeg %, computed encrypted and paid in cUSDCMock. If the price held, underwriters
   `claimSafe` and get collateral back plus a pro-rata share of premiums.

Why FHE is the product, not a feature: the contract adds encrypted cover, adds encrypted
collateral, compares the totals, computes payouts from encrypted cover, and splits premiums,
all without seeing a single number. Remove FHE and you are back to public insurance that
starts panics.

![Pool tab: simulate a depeg, price falls through the trigger, simulated payout shows 400](docs/images/demo-desktop.png)

## Confidentiality: what is encrypted, who can decrypt, what is public

| Data | Encrypted? | Who can decrypt |
|---|---|---|
| Cover amount per buyer | Yes | That buyer only |
| Premium paid | Yes | Implied by cover; never published |
| Collateral per underwriter | Yes | That underwriter only |
| Total cover / total collateral | Yes | Nobody (compared on ciphertext) |
| Payout per buyer | Yes | That buyer only |
| Premium share per underwriter | Yes | That underwriter only |
| SOLVENT boolean | No, by design | Everyone, after lock + KMS proof |
| Epoch phase, trigger, premium rate, demo price | No | Everyone |
| Wallet addresses that transacted | No | Everyone (amounts stay sealed) |
| Aggregate totals on the safe path only | Revealed at safe settlement | Everyone (needed for pro-rata split; FHE has no encrypted division) |

## Try it

1. Open the [live app](https://quietcover.vercel.app) and connect an injected wallet. It switches to BSC testnet (chain 97).
   A little tBNB for gas comes from the BNB Chain faucet.
2. No test tokens? The self-fund helper mints free USDCMock, approves, and wraps it into
   cUSDCMock (encrypted balance).
3. Buy cover or underwrite. The amount is encrypted in your browser, the contract gets a
   time-bounded cUSDCMock operator grant if needed, then the real transaction is sent.
4. Decrypt your own cover/collateral with your wallet. Try it from a second wallet: denied.

The app at `/app` works like a normal blockchain app: Cover, Underwrite, My position,
Pool and Get test tokens tabs, wallet and network in the top bar. The Pool tab reads epoch
phase and solvency live from the contract. The price chart is a clearly labelled simulated
feed, and Simulate a depeg in the Pool tab is a preview running the exact contract maths so
the crash moment can be seen on demand. No simulated result is presented as onchain.

![Buy cover flow](docs/images/buy-desktop.png)

## Run it yourself

Contracts (Hardhat 3, Zama FHEVM template, Node >= 22.23.4):

```bash
cd contracts
npm install
npm run compile
npm test          # 6/6 local FHE mock tests: triggered, insolvent, safe epochs
```

Deploy your own instance to BSC testnet (needs a funded testnet wallet, free tBNB):

```bash
cp .env.example .env   # set BSC_TESTNET_PRIVATE_KEY, testnet-only wallet
npx hardhat ignition deploy --network bscTestnet ignition/modules/QuietCover.ts
```

Live smoke test against the real relayer (resumable, see docs/DEPLOYMENT.md for gotchas):

```bash
QC_ADDRESS=0x... BSC_TESTNET_PRIVATE_KEY=0x... node scripts/smoke-bsc-testnet.mjs
```

Web (Next.js 15 + Tailwind 4):

```bash
cd web
npm install
npm run dev       # http://localhost:3000
npm run build
```

The live instance address is the built-in default in `web/lib/config.ts`;
`NEXT_PUBLIC_QUIETCOVER_ADDRESS` overrides it.

## Stack

- Solidity 0.8.27, `@fhevm/solidity` encrypted types, `ZamaMultiChainConfig` (chain 97 + local)
- Zama Protocol on BSC testnet: relayer `https://relayer.testnet.zama.org`, `@zama-fhe/sdk`
  bscTestnet preset in the browser, `@fhevm/sdk` in scripts
- cUSDCMock ERC-7984 confidential token (minimal interface defined in-contract; the
  OpenZeppelin confidential contracts package pins an older `@fhevm/solidity`)
- Hardhat 3 + Ignition + viem for contracts and tests
- Next.js 15, React 19, Tailwind 4, viem for the frontend
- UI: v3 dApp shell (Cover / Underwrite / My position / Pool / Get test tokens tabs,
  modelled on familiar swap-app layouts) in BNB Chain yellow `#F0B90B` on black with
  Zama black-on-yellow buttons. No template code or assets used.

Two chain-97 gotchas worth knowing (details in docs/DEPLOYMENT.md): Hardhat plugin helpers are
dev-network only, so scripts use `@fhevm/sdk` directly; and chain 97 has no KMSGeneration
contract, so clients need an explicit Sepolia `keyVerification` against the same testnet
relayer. Both are handled in this codebase.

## Honest limits

- Testnet prototype. Tokens are mocks with no value. Nothing here is audited.
- One market, one epoch per contract instance. A fresh instance is one Ignition deploy.
- The price feed is simulated and owner-set (`setDemoPrice`) so a depeg can be previewed on
  demand. The trigger rule itself is enforced by the contract. Production needs a real oracle
  with a sustained-below-trigger rule.
- The owner locks and settles the epoch. Production needs time-based phases and a
  permissionless settle.
- Safe-path settlement reveals aggregate totals (not individual amounts) because FHE has no
  encrypted division. The triggered path reveals nothing but the SOLVENT boolean.
- Insurance is regulated. A real version needs legal review before it touches real money.

## Repo layout

```text
contracts/   QuietCover.sol, tests, Ignition deploy module, smoke/seed scripts
web/         Next.js frontend (landing, /app with Cover/Underwrite/My position/Pool/Get test tokens tabs, how it works)
docs/        DEPLOYMENT.md (full tx record + gotchas), screenshots
```

## License

MIT. The contracts folder is based on Zama's FHEVM Hardhat template; its license file is kept
in `contracts/LICENSE`.

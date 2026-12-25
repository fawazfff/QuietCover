# QuietCover BSC testnet deployment

Date: 25 Dec 2026. Zero spend, testnet only (chain 97). **Deployed and live smoke test passed end to end.**

## Deployer wallet

- Public address: `0x82F3AcB582f53e720a61A034e1C8e535739B04ca`
- Fresh testnet-only wallet generated locally 25 Dec 2026. Private key stored only in `contracts/.env` (gitignored via `*.env`, chmod 600). Never reuse this wallet on mainnet.
- Funded 25 Dec 2026 with **0.1 tBNB** via the BNB Chain Telegram faucet bot (Fawaz scanned the Telegram Web QR and the bot message was sent for him). Faucet tx: [`5503b37e6d82a192c8dc812ccc5c82095a7753be6c32472499f51a87bf11f3ba`](https://testnet.bscscan.com/tx/0x5503b37e6d82a192c8dc812ccc5c82095a7753be6c32472499f51a87bf11f3ba)
- Balance after deployment + full smoke test: **0.0994388075 tBNB**. Total gas spend for deploy + 12 smoke txs: ~0.00056 tBNB at 0.1 gwei. Gas is a non-issue at testnet prices; no more faucet claims needed for a long while.

## Contract deployment

- **QuietCover: `0x3b07b23321a79F9A52E6F885Dfcca3195ba765d5`**
  https://testnet.bscscan.com/address/0x3b07b23321a79F9A52E6F885Dfcca3195ba765d5
- Deploy tx: [`0xdaada0beb19f960e7d84806938a5965d750555cc68459321def36c66f233989d`](https://testnet.bscscan.com/tx/0xdaada0beb19f960e7d84806938a5965d750555cc68459321def36c66f233989d) (block 150524408, gasUsed 2,207,749)
- Via Hardhat Ignition module `contracts/ignition/modules/QuietCover.ts`; deployment journal in `contracts/ignition/deployments/chain-97/`.
- Constructor args: token cUSDCMock `0xbD875FBC6048461f703691793049Da082CeF9e78`, premium 100 bps (1%), trigger 9500 bps ($0.95). Verified onchain: owner = deployer, token/premium/trigger as above.
- Note: this instance's epoch is now **SettledTriggered and claimed** (smoke test consumed it). The contract is one-epoch by design, so deploy a fresh instance for the judge demo/frontend. A redeploy costs ~0.00022 tBNB.

## Live smoke test (real Zama relayer/KMS, chain 97) — PASSED

Script: `contracts/scripts/smoke-bsc-testnet.mjs` (standalone viem + `@fhevm/sdk`, resumable with `SKIP_SETUP=1`). One wallet played owner + underwriter + buyer. Amounts in cUSDCMock (6 decimals): collateral 10,000, cover 5,000, premium 1% = 50, demo price $0.92, expected payout 8% of cover = 400.

| Step | Tx | Gas | Result |
|---|---|---|---|
| mint 20,000 USDCMock | [0x745f85ca…95ec0a4](https://testnet.bscscan.com/tx/0x745f85ca115b27e7c1bac08062e4aa08418cca026b1942b0b0db5bb9595ec0a4) | 52,587 | balance 20,000 |
| approve wrapper | [0xbe614f2b…d7a7c](https://testnet.bscscan.com/tx/0xbe614f2b5e94e2c628744786d955f40c65b484d5f36fd3f17d35ab46ea1d7a7c) | 46,904 | ok |
| wrap 10,100 → cUSDCMock | [0x872455f5…60dd8](https://testnet.bscscan.com/tx/0x872455f534a8154eac303fabd16b5f16a47687d18b74458f9725ddcad1a60dd8) | 379,773 | confidential balance user-decrypts to exactly 10,100 |
| setOperator(QuietCover) | [0x4ca06312…1761c](https://testnet.bscscan.com/tx/0x4ca06312742b1596e71ea39d582f8ae2ca266b86efa4d200469953d50ea1761c) | 51,210 | isOperator = true |
| underwrite 10,000 (encrypted) | [0x6f844cb7…98128a](https://testnet.bscscan.com/tx/0x6f844cb7d9386e189610253a07e7e8e4b87f003d9d4359417cff33926b98128a) | 772,125 | collateral user-decrypts to exactly 10,000 |
| buyCover 5,000 (encrypted, premium pulled encrypted) | [0x406a7548…20fd](https://testnet.bscscan.com/tx/0x406a75485d1663314068cadfc6a367a4e88c4a7df86117563dba17ee91bb20fd) | 926,159 | cover user-decrypts to exactly 5,000 |
| lockEpoch | [0x8212f9bd…9977d](https://testnet.bscscan.com/tx/0x8212f9bd77fef16dc9c1dab85b6f61f5f3d985a4db7e40410fbe3c152839977d) | 170,418 | solvency boolean made publicly decryptable |
| public-decrypt SOLVENT via relayer | (offchain) | — | **true** (5,000 cover ≤ 10,000 collateral, compared on ciphertext) |
| finalizeSolvency (KMS proof) | [0x8b0b56df…b928](https://testnet.bscscan.com/tx/0x8b0b56df151c94a641ac76fef1f7fa57a154b0e9e087fa85043f304c1d43b928) | 397,116 | onchain solventKnown = true, solvent = true; `FHE.checkSignatures` verified |
| setDemoPrice $0.92 | [0xa389747e…435f](https://testnet.bscscan.com/tx/0xa389747e268c202437b84efc43a1cc6070473f85a6904435a22551e9e2ff435f) | 26,654 | below $0.95 trigger |
| settle | [0x1be1cea4…80ef](https://testnet.bscscan.com/tx/0x1be1cea49c17a79105d6f7396b90f8927013e923796dd2d669fd1f43501b80ef) | 30,462 | phase SettledTriggered, depegBps 800 |
| claimPayout | [0x150e5042…f87](https://testnet.bscscan.com/tx/0x150e5042590f6cda49eaa076ec330ae756246ea40f3a88647ad3a0835083af87) | 550,768 | payout user-decrypts to **exactly 400**; final cUSDCMock balance decrypts to 450 (= 10,100 − 10,000 − 50 + 400) |

Second-wallet denial test (offchain, no gas): a fresh stranger wallet (`0x32547a0214a956E2E21E394301AC4EB2539Cb204`, generated locally, key discarded) tried to user-decrypt the buyer's payout handle with its own permit and was **denied**: "is not authorized to decrypt handle". ACL works against the real KMS.

## ABI confirmations (SPIKE.md flags, now resolved)

BscScan page fetch was blocked (403), so the cUSDCMock ABI was confirmed onchain instead: the token is a proxy (impl `0xc2200ccdb8900a7678f0223528536332c2496795`); selector probe on the implementation confirms `wrap(address,uint256)`, `setOperator(address,uint48)`, `isOperator(address,address)`, `confidentialBalanceOf(address)`, `confidentialTransfer(address,bytes32)`, `confidentialTransferFrom(address,address,bytes32)`, `underlying()` = USDCMock `0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC`, `rate()` = 1. USDCMock has free `mint(address,uint256)`. The smoke test then exercised wrap/setOperator for real.

## Gotchas hit and workarounds (for the frontend)

1. **Hardhat plugin helpers are dev-network only.** `fhevm.helpers.*` throws on chain 97: "fhevm.client is not available on 'bscTestnet' (chainId 97): only development networks are supported yet." Use `@fhevm/sdk` directly (viem entry `@fhevm/sdk/viem`, chain preset `bscTestnet` from `@fhevm/sdk/chains`).
2. **Chain-97 key-verification quirk is real.** `createFhevmClient` throws: "Chain 97 has no KMSGeneration contract to verify the FHE public key and CRS against: set 'options.keyVerification' to { chain, client } with an Ethereum chain definition and a client connected to Ethereum." Workaround that worked: `options: { keyVerification: { chain: sepolia, client: sepoliaPublicClient } }` with the SDK's `sepolia` chain def and a Sepolia RPC client (same testnet relayer). Also call `setFhevmRuntimeConfig({})` before `initFhevmRuntime()`.
3. **Permit duration must be whole days.** `signLegacyDecryptionPermit` rejects `durationSeconds` that is not a multiple of 86400.
4. Ignition deploy prompts for network confirmation on non-local networks and the CLI process hung on exit after completing (deployment journal + `deployed_addresses.json` were already written; process killed safely). Budget a few minutes for Ignition against the public RPC.

## Free tBNB routes tried earlier (history)

1. QuickNode faucet — BLOCKED (requires small mainnet balance).
2. Terra Wallet faucet — BLOCKED for automated claim (Cloudflare Turnstile).
3. Official BNB Chain web faucet — not tried (requires 0.002 mainnet BNB; zero-spend rule).
4. **BNB Chain Telegram bot `@bnbchain_official_bot` — WORKED.** 0.1 tBNB received 25 Dec 2026. This is the route to reuse if more tBNB is ever needed (up to 0.3/day per official docs).

## Remaining / next

- Deploy a **fresh QuietCover instance** for the judge demo + frontend (this one is settled/claimed). Same Ignition module; record the new address here and in frontend config.
- Wire frontend to the fresh address with `@zama-fhe/sdk`/`@fhevm/sdk` bscTestnet preset **plus the Sepolia keyVerification workaround above** — without it, encryption throws in the browser too.
- Safe-settlement path (claimSafe + aggregate reveal) is proven in local mock tests only; live-prove it on the fresh demo instance only if the demo script needs it (triggered path is the demo moment and is now live-proven).
- HackQuest registration, X thread, 3-minute video per HACKQUEST.md. Internal submit target 13 Jan 2027.

## Judge / frontend instance (fresh, epoch Open) — 25 Dec 2026

- **QuietCover (judge): `0x48A63AFDeBf90853735BE92a9D42634Fa181de99`**
  https://testnet.bscscan.com/address/0x48A63AFDeBf90853735BE92a9D42634Fa181de99
- Deploy tx: [`0xe2502cbd5a21e4d15f1440f5cfe6e56d4bdc6b1b4047716709a2e986c46bf595`](https://testnet.bscscan.com/tx/0xe2502cbd5a21e4d15f1440f5cfe6e56d4bdc6b1b4047716709a2e986c46bf595) (block 150525531, gasUsed 2,207,749). Ignition deployment id `chain-97-judge`, same module/params (cUSDCMock, 100 bps premium, 9500 trigger).
- Seeded so judges buy against a backed pool (script `contracts/scripts/seed-judge.mjs`): deployer minted/wrapped 10,000 and posted **10,000 cUSDCMock encrypted collateral** (underwrite tx [`0xcdeb8ae6…bb75`](https://testnet.bscscan.com/tx/0xcdeb8ae6cace83f444adaae36289587fce1da78e6668b66aa92f3b07a9acbb75); collateral user-decrypted to exactly 10,000). Mint/approve/wrap/setOperator txs: `0xa28cb003…12b`, `0x9d84330b…c72`, `0x30c1598f…a65a7c`, `0xbfe6adf9…2303`.
- State judges see: phase **Open (0)**, demoPriceBps 10000 ($1.00), solventKnown false (SOLVENT publishes only when owner locks the epoch). Frontend home reads this live and shows EPOCH OPEN, not a fake SOLVENT.
- Deployer balance after deploy + seed: **0.0990920204 tBNB**.
- Frontend (`web/`) defaults to this address in `lib/config.ts` (env var overrides). Judge flow: connect wallet (chain 97) → self-fund helper mints USDCMock, approves, wraps to cUSDCMock → buy cover / underwrite (amounts encrypted in browser, operator grant handled) → decrypt own amount. Demo page stays a labelled simulation.
- Frontend SDK fixes applied: explicit Sepolia `keyVerification` in the bscTestnet chain config, whole-day decryption permits (SDK `durationDays`), RPC fallbacks for epoch-state reads.

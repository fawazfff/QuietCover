export const CHAIN_ID = 97;
export const CHAIN_ID_HEX = "0x61";
export const RPC_URL = "https://bsc-testnet-dataseed.bnbchain.org";
/** Public BSC testnet RPCs, tried in order when one rate-limits or drops. */
export const RPC_URLS = [
  RPC_URL,
  "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
  "https://data-seed-prebsc-2-s1.bnbchain.org:8545",
  "https://bsc-testnet.bnbchain.org",
  "https://bsc-testnet-rpc.publicnode.com",
];
/** Per-action cap for this testnet epoch, in whole test tokens. */
export const MAX_AMOUNT = 1_000_000;
export const EXPLORER = "https://testnet.bscscan.com";

/**
 * Live instance on BSC testnet, deployed 25 Dec 2026, epoch Open and seeded
 * with encrypted underwriter collateral (see docs/DEPLOYMENT.md in the repo root). Env var overrides.
 */
export const QUIETCOVER_ADDRESS = (
  process.env.NEXT_PUBLIC_QUIETCOVER_ADDRESS ??
  "0x48A63AFDeBf90853735BE92a9D42634Fa181de99"
).trim();

/** Zama mock tokens on BSC testnet, 6 decimals. Test tokens, no real value. */
export const USDC_MOCK = "0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC";
export const CUSDC_MOCK = "0xbD875FBC6048461f703691793049Da082CeF9e78";

export const TRIGGER_PRICE = 0.95;
export const PREMIUM_RATE_BPS = 100; // 1.0% of cover
export const IS_LIVE = /^0x[0-9a-fA-F]{40}$/.test(QUIETCOVER_ADDRESS);

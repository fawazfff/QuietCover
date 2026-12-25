"use client";
/**
 * Live wiring for the deployed QuietCover contract on BSC testnet.
 * Only used when NEXT_PUBLIC_QUIETCOVER_ADDRESS is set. Everything here is
 * dynamically imported so the landing page never loads the FHE WASM bundle.
 */
import { CUSDC_MOCK, QUIETCOVER_ADDRESS, RPC_URL, USDC_MOCK } from "./config";
import { erc7984Abi, quietCoverAbi, usdcMockAbi } from "./abi";
import { injected } from "./wallet";

const bscTestnetChain = {
  id: 97,
  name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "Test BNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: { default: { http: [RPC_URL] } },
  blockExplorers: { default: { name: "BscScan Testnet", url: "https://testnet.bscscan.com" } },
  testnet: true,
} as const;

async function clients(account: string) {
  const eth = injected();
  if (!eth) throw new Error("No browser wallet found.");
  const { createPublicClient, createWalletClient, custom, http } = await import("viem");
  const publicClient = createPublicClient({ chain: bscTestnetChain, transport: http(RPC_URL, { retryCount: 1, timeout: 15_000 }) });
  const walletClient = createWalletClient({
    account: account as `0x${string}`,
    chain: bscTestnetChain,
    transport: custom(eth as never),
  });
  return { publicClient, walletClient };
}

async function sdk(account: string) {
  const { publicClient, walletClient } = await clients(account);
  const { ZamaSDK } = await import("@zama-fhe/sdk");
  const { web } = await import("@zama-fhe/sdk/web");
  const { createConfig } = await import("@zama-fhe/sdk/viem");
  const { bscTestnet, sepolia } = await import("@zama-fhe/sdk/chains");
  const config = createConfig({
    // Chain 97 has no KMSGeneration contract, so FHE public key / CRS
    // verification reads Sepolia's (same testnet relayer). Without this
    // explicit keyVerification, encryption throws in the browser.
    // Decryption permits: the SDK issues them in whole days (durationDays),
    // which is what the relayer requires; never pass sub-day durations.
    chains: [{ ...bscTestnet, keyVerification: { chain: sepolia } }],
    publicClient: publicClient as never,
    walletClient: walletClient as never,
    relayers: { [bscTestnet.id]: web() },
  });
  return new ZamaSDK(config as never);
}

/** Encrypt an amount (6-decimal units) in the browser, then call buyCover/underwrite. */
export async function submitSealed(
  kind: "buyCover" | "underwrite",
  account: string,
  amountUnits: bigint,
  onStatus: (s: string) => void,
): Promise<string> {
  const contract = QUIETCOVER_ADDRESS as `0x${string}`;
  const { publicClient, walletClient } = await clients(account);

  // The contract pulls cUSDCMock, so it needs a time-bounded operator grant first.
  const isOp = await publicClient.readContract({
    address: CUSDC_MOCK as `0x${string}`, abi: erc7984Abi, functionName: "isOperator",
    args: [account as `0x${string}`, contract],
  });
  if (!isOp) {
    onStatus("Approving QuietCover to pull your test tokens");
    const until = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
    const opHash = await walletClient.writeContract({
      address: CUSDC_MOCK as `0x${string}`, abi: erc7984Abi, functionName: "setOperator",
      args: [contract, until],
    });
    await publicClient.waitForTransactionReceipt({ hash: opHash });
  }

  onStatus("Encrypting amount in your browser");
  const zama = await sdk(account);
  const { encryptedValues, inputProof } = await zama.encrypt({
    values: [{ value: amountUnits, type: "euint64" }],
    contractAddress: contract,
    userAddress: account as `0x${string}`,
  });

  onStatus("Waiting for wallet signature");
  const hash = await walletClient.writeContract({
    address: contract, abi: quietCoverAbi, functionName: kind,
    args: [encryptedValues[0] as `0x${string}`, inputProof as `0x${string}`],
  });
  onStatus("Transaction sent, waiting for confirmation");
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

/** Read own encrypted handle from the contract and decrypt it with the buyer/underwriter wallet. */
export async function decryptOwn(
  kind: "coverOf" | "collateralOf" | "payoutOf",
  account: string,
): Promise<bigint> {
  const contract = QUIETCOVER_ADDRESS as `0x${string}`;
  const { publicClient } = await clients(account);
  const handle = await publicClient.readContract({
    address: contract, abi: quietCoverAbi, functionName: kind,
    args: [account as `0x${string}`],
  });
  const zama = await sdk(account);
  const values = await zama.decryption.decryptValues([
    { encryptedValue: handle as `0x${string}`, contractAddress: contract },
  ]);
  const v = values[handle as `0x${string}`];
  return typeof v === "bigint" ? v : BigInt(String(v ?? 0));
}

/**
 * Self-fund a fresh wallet with confidential test tokens:
 * mint free USDCMock, approve the wrapper, wrap into cUSDCMock.
 * Three plain transactions, no encryption needed for funding itself.
 */
export async function selfFund(
  account: string,
  amountUnits: bigint,
  onStatus: (s: string) => void,
): Promise<string[]> {
  const { publicClient, walletClient } = await clients(account);
  const me = account as `0x${string}`;
  const hashes: string[] = [];
  const send = async (label: string, hash: `0x${string}`) => {
    onStatus(label);
    await publicClient.waitForTransactionReceipt({ hash });
    hashes.push(hash);
  };
  await send("Minting free USDCMock test tokens", await walletClient.writeContract({
    address: USDC_MOCK as `0x${string}`, abi: usdcMockAbi, functionName: "mint",
    args: [me, amountUnits],
  }));
  await send("Approving the confidential wrapper", await walletClient.writeContract({
    address: USDC_MOCK as `0x${string}`, abi: usdcMockAbi, functionName: "approve",
    args: [CUSDC_MOCK as `0x${string}`, amountUnits],
  }));
  await send("Wrapping into cUSDCMock, your balance becomes encrypted", await walletClient.writeContract({
    address: CUSDC_MOCK as `0x${string}`, abi: erc7984Abi, functionName: "wrap",
    args: [me, amountUnits],
  }));
  return hashes;
}

export type EpochState = {
  phase: number; // 0 Open, 1 Locked, 2 SettledTriggered, 3 SettledSafe
  solventKnown: boolean;
  solvent: boolean;
  demoPriceBps: bigint;
};

/** Read-only epoch state straight from the contract, no wallet needed. */
export async function readEpochState(): Promise<EpochState> {
  const { createPublicClient, http } = await import("viem");
  const contract = QUIETCOVER_ADDRESS as `0x${string}`;
  // Public RPCs rate-limit and occasionally drop; try fallbacks before giving up.
  const rpcs = [RPC_URL, "https://data-seed-prebsc-1-s1.bnbchain.org:8545", "https://bsc-testnet.bnbchain.org"];
  let lastError: unknown;
  for (const rpc of rpcs) {
    try {
      const publicClient = createPublicClient({ chain: bscTestnetChain, transport: http(rpc, { retryCount: 0, timeout: 8_000 }) });
      const read = (functionName: "phase" | "solventKnown" | "solvent" | "demoPriceBps") =>
        publicClient.readContract({ address: contract, abi: quietCoverAbi, functionName });
      const [phase, solventKnown, solvent, demoPriceBps] = await Promise.all([
        read("phase"), read("solventKnown"), read("solvent"), read("demoPriceBps"),
      ]);
      return {
        phase: Number(phase),
        solventKnown: Boolean(solventKnown),
        solvent: Boolean(solvent),
        demoPriceBps: BigInt(demoPriceBps as bigint),
      };
    } catch (e) { lastError = e; }
  }
  throw lastError;
}

/** Claim payout (triggered epoch) or collateral + premium share (safe epoch). */
export async function claim(
  kind: "claimPayout" | "claimSafe",
  account: string,
  onStatus: (s: string) => void,
): Promise<string> {
  const { publicClient, walletClient } = await clients(account);
  onStatus("Waiting for wallet signature");
  const hash = await walletClient.writeContract({
    address: QUIETCOVER_ADDRESS as `0x${string}`, abi: quietCoverAbi, functionName: kind, args: [],
  });
  onStatus("Transaction sent, waiting for confirmation");
  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

/** Public balances a normal app shows in the wallet row. cUSDCMock stays encrypted. */
export async function readWalletBalances(account: string): Promise<{ tbnb: string; usdcMock: string }> {
  const { createPublicClient, http, formatEther } = await import("viem");
  const publicClient = createPublicClient({ chain: bscTestnetChain, transport: http(RPC_URL, { retryCount: 1, timeout: 10_000 }) });
  const me = account as `0x${string}`;
  const [wei, usdc] = await Promise.all([
    publicClient.getBalance({ address: me }),
    publicClient.readContract({ address: USDC_MOCK as `0x${string}`, abi: usdcMockAbi, functionName: "balanceOf", args: [me] }),
  ]);
  return {
    tbnb: Number(formatEther(wei)).toLocaleString(undefined, { maximumFractionDigits: 4 }),
    usdcMock: (Number(usdc as bigint) / 1e6).toLocaleString(),
  };
}

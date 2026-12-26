// Kept import-free so node --test can run it directly; values mirror config.ts.
export const CHAIN_ID = 97;
export const CHAIN_ID_HEX = "0x61";

export type EthProvider = {
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
};

/** All verified live returning eth_chainId 0x61 on 2026-12-25. */
export const BSC_TESTNET_RPCS = [
  "https://bsc-testnet-dataseed.bnbchain.org",
  "https://data-seed-prebsc-1-s1.bnbchain.org:8545",
  "https://data-seed-prebsc-2-s1.bnbchain.org:8545",
  "https://bsc-testnet-rpc.publicnode.com",
];

export const BSC_TESTNET_PARAMS = {
  chainId: CHAIN_ID_HEX,
  chainName: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "Test BNB", symbol: "tBNB", decimals: 18 },
  rpcUrls: BSC_TESTNET_RPCS,
  blockExplorerUrls: ["https://testnet.bscscan.com"],
};

export type EnsureChainResult =
  | { ok: true; chainId: number }
  | {
      ok: false;
      chainId: number | null;
      reason: "rejected" | "pending" | "failed";
      code?: number;
      message?: string;
    };

/** Wallets nest the real error (data.originalError) or stringify the code. */
export function unwrapWalletError(e: unknown): { code?: number; message?: string } {
  let cur: unknown = e;
  for (let depth = 0; depth < 4 && typeof cur === "object" && cur !== null; depth++) {
    const o = cur as Record<string, unknown>;
    const code = o.code !== undefined ? Number(o.code) : NaN;
    const message = typeof o.message === "string" ? o.message : undefined;
    if (Number.isFinite(code) || message) {
      return { code: Number.isFinite(code) ? code : undefined, message };
    }
    const data = o.data as Record<string, unknown> | undefined;
    cur = data?.originalError ?? o.cause;
  }
  return { message: e instanceof Error ? e.message : String(e) };
}

const reasonOf = (code?: number): "rejected" | "pending" | "failed" =>
  code === 4001 ? "rejected" : code === -32002 ? "pending" : "failed";

export async function readChainId(eth: EthProvider): Promise<number | null> {
  try {
    const c = await eth.request({ method: "eth_chainId" });
    const n = parseInt(c as string, 16);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

const trySwitch = (eth: EthProvider) =>
  eth.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_ID_HEX }] });

const tryAdd = (eth: EthProvider) =>
  eth.request({ method: "wallet_addEthereumChain", params: [BSC_TESTNET_PARAMS] });

/**
 * Get the wallet onto BSC testnet. Never throws.
 * Sequence: switch -> (any non-rejection failure, incl. 4902 and the
 * -32603 some wallets throw for an unknown chain) add with several RPCs ->
 * switch again. If add fails because the chain already exists with
 * different params, retry switch only. Exact wallet code/message is
 * returned so the UI can show it instead of a generic failure.
 */
export async function ensureBscTestnet(eth: EthProvider): Promise<EnsureChainResult> {
  if ((await readChainId(eth)) === CHAIN_ID) return { ok: true, chainId: CHAIN_ID };

  let last: { code?: number; message?: string } = {};
  try {
    await trySwitch(eth);
    if ((await readChainId(eth)) === CHAIN_ID) return { ok: true, chainId: CHAIN_ID };
    last = { message: "Switch request resolved but wallet stayed on the old network." };
  } catch (e) {
    last = unwrapWalletError(e);
    if (last.code === 4001 || last.code === -32002) {
      return { ok: false, chainId: await readChainId(eth), reason: reasonOf(last.code), ...last };
    }
  }

  try {
    await tryAdd(eth);
  } catch (addErr) {
    const add = unwrapWalletError(addErr);
    if (add.code === 4001 || add.code === -32002) {
      return { ok: false, chainId: await readChainId(eth), reason: reasonOf(add.code), ...add };
    }
    try {
      await trySwitch(eth);
    } catch (switchErr) {
      const sw = unwrapWalletError(switchErr);
      return {
        ok: false,
        chainId: await readChainId(eth),
        reason: reasonOf(sw.code),
        code: sw.code ?? add.code ?? last.code,
        message: [last.message, add.message, sw.message].filter(Boolean).join(" | "),
      };
    }
    const afterRetry = await readChainId(eth);
    return afterRetry === CHAIN_ID
      ? { ok: true, chainId: CHAIN_ID }
      : { ok: false, chainId: afterRetry, reason: "failed", code: add.code, message: add.message };
  }

  if ((await readChainId(eth)) !== CHAIN_ID) {
    try {
      await trySwitch(eth);
    } catch (switchErr) {
      const sw = unwrapWalletError(switchErr);
      return { ok: false, chainId: await readChainId(eth), reason: reasonOf(sw.code), ...sw };
    }
  }
  const after = await readChainId(eth);
  return after === CHAIN_ID
    ? { ok: true, chainId: CHAIN_ID }
    : { ok: false, chainId: after, reason: "failed", ...last };
}

/**
 * Auto-prompt the switch once when entering /app already authorized on a
 * wrong chain. Manual Connect always prompts via connect(); a rejected
 * auto-prompt must not loop, so callers mark the attempt and leave the
 * Switch network button + clear error for the retry.
 */
export function shouldAutoSwitch(o: {
  address: string | null;
  chainId: number | null;
  disconnected: boolean;
  attempted: boolean;
  pathname: string;
}): boolean {
  return (
    !!o.address &&
    o.chainId !== null &&
    o.chainId !== CHAIN_ID &&
    !o.disconnected &&
    !o.attempted &&
    o.pathname.startsWith("/app")
  );
}

/** Best-effort permission revoke; many wallets don't support it. */
export async function disconnectWallet(eth: EthProvider): Promise<boolean> {
  try {
    await eth.request({
      method: "wallet_revokePermissions",
      params: [{ eth_accounts: {} }],
    });
    return true;
  } catch {
    return false;
  }
}

export function switchErrorMessage(
  reason: "rejected" | "pending" | "failed",
  code?: number,
  message?: string,
): string {
  const base =
    reason === "rejected"
      ? "Wallet connected, but the network switch was rejected. Tap Switch network and approve it in your wallet."
      : reason === "pending"
        ? "Wallet connected. A wallet request is already open, approve it there, then tap Switch network if needed."
        : "Wallet connected, but switching network failed. Tap Switch network to try again, or disconnect and reconnect.";
  const detail = [code !== undefined ? `code ${code}` : "", message ?? ""]
    .filter(Boolean)
    .join(": ");
  return detail ? `${base} (${detail})` : base;
}

/** 4100 = account/method not authorized on THIS provider. */
export function isUnauthorized(e: unknown): boolean {
  const { code, message } = unwrapWalletError(e);
  return code === 4100 || /not been authorized|not authorized/i.test(message ?? "");
}

/**
 * Authorize on the exact provider that will sign. eth_requestAccounts on a
 * different extension than the one that connected is how writes end up
 * "not authorized" with a sender the UI never showed.
 */
export async function authorizeAccount(
  eth: EthProvider,
  expected?: string | null,
): Promise<{ account: string; changed: boolean }> {
  const accounts = (await eth.request({ method: "eth_requestAccounts" })) as string[];
  const account = accounts?.[0];
  if (!account) throw new Error("Wallet returned no account. Unlock your wallet and try again.");
  return { account, changed: !!expected && account.toLowerCase() !== expected.toLowerCase() };
}

/**
 * Run a write with an account authorized on the signing provider, on
 * chain 97. On 4100, re-request accounts once and retry once with the
 * freshly authorized account (write callback rebuilds args for it).
 */
export async function writeWithAuthorization<T>(
  eth: EthProvider,
  expected: string | null,
  write: (account: string) => Promise<T>,
  onAccount?: (account: string) => void,
): Promise<T> {
  const prepare = async () => {
    const { account } = await authorizeAccount(eth, expected);
    onAccount?.(account);
    const chain = await ensureBscTestnet(eth);
    if (!chain.ok) throw new Error(switchErrorMessage(chain.reason, chain.code, chain.message));
    return account;
  };
  try {
    return await write(await prepare());
  } catch (e) {
    if (!isUnauthorized(e)) throw e;
    try {
      return await write(await prepare());
    } catch (e2) {
      if (isUnauthorized(e2)) {
        throw new Error(
          "This wallet account is not authorized for QuietCover on the selected wallet. Disconnect, reconnect, and approve the account in your wallet, then try again.",
        );
      }
      throw e2;
    }
  }
}

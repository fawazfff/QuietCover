import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureBscTestnet, BSC_TESTNET_PARAMS, disconnectWallet, shouldAutoSwitch, switchErrorMessage, unwrapWalletError } from "./chain.ts";

const err = (code) => Object.assign(new Error(`code ${code}`), { code });

function mockEth({ chain = "0x1", onSwitch, onAdd } = {}) {
  const calls = [];
  let current = chain;
  return {
    calls,
    setChain: (c) => { current = c; },
    request: async ({ method, params }) => {
      calls.push({ method, params });
      if (method === "eth_chainId") return current;
      if (method === "wallet_switchEthereumChain") {
        if (onSwitch) return onSwitch({ setChain: (c) => { current = c; }, params });
        current = "0x61";
        return null;
      }
      if (method === "wallet_addEthereumChain") {
        if (onAdd) return onAdd({ setChain: (c) => { current = c; }, params });
        current = "0x61";
        return null;
      }
      throw new Error(`unexpected ${method}`);
    },
  };
}

test("already on chain 97: no switch requested", async () => {
  const eth = mockEth({ chain: "0x61" });
  const r = await ensureBscTestnet(eth);
  assert.deepEqual(r, { ok: true, chainId: 97 });
  assert.equal(eth.calls.filter((c) => c.method.includes("switch")).length, 0);
});

test("chain 1: switch 0x61 succeeds and is re-checked", async () => {
  const eth = mockEth({ chain: "0x1" });
  const r = await ensureBscTestnet(eth);
  assert.deepEqual(r, { ok: true, chainId: 97 });
  const sw = eth.calls.find((c) => c.method === "wallet_switchEthereumChain");
  assert.deepEqual(sw.params, [{ chainId: "0x61" }]);
  assert.equal(eth.calls.at(-1).method, "eth_chainId");
});

test("4902: adds BSC testnet with correct params, then verifies", async () => {
  let first = true;
  const eth = mockEth({
    onSwitch: () => { if (first) { first = false; throw err(4902); } },
    onAdd: () => null, // add does not auto-switch in this wallet
  });
  // second switch (after add) uses default behaviour via onSwitch returning undefined:
  // emulate wallet switching on that call
  const orig = eth.request;
  let switches = 0;
  eth.request = async (args) => {
    if (args.method === "wallet_switchEthereumChain" && ++switches === 2) eth.setChain("0x61");
    return orig(args);
  };
  const r = await ensureBscTestnet(eth);
  assert.deepEqual(r, { ok: true, chainId: 97 });
  const add = eth.calls.find((c) => c.method === "wallet_addEthereumChain");
  assert.deepEqual(add.params, [BSC_TESTNET_PARAMS]);
  assert.equal(add.params[0].nativeCurrency.symbol, "tBNB");
  assert.ok(add.params[0].rpcUrls.length >= 3, "multiple RPCs offered");
  assert.match(add.params[0].rpcUrls[0], /bnbchain\.org/);
  assert.equal(add.params[0].blockExplorerUrls[0], "https://testnet.bscscan.com");
});

test("4001 rejection: reported as rejected, chain stays 1, no throw", async () => {
  const eth = mockEth({ onSwitch: () => { throw err(4001); } });
  const r = await ensureBscTestnet(eth);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "rejected");
  assert.equal(r.chainId, 1);
});

test("-32002 pending request distinguished", async () => {
  const eth = mockEth({ onSwitch: () => { throw err(-32002); } });
  const r = await ensureBscTestnet(eth);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "pending");
});

test("-32603 unknown chain: falls back to add, then switch", async () => {
  let switches = 0;
  const eth = mockEth({
    onSwitch: ({ setChain }) => { if (++switches === 1) throw err(-32603); setChain("0x61"); },
    onAdd: () => null,
  });
  const r = await ensureBscTestnet(eth);
  assert.deepEqual(r, { ok: true, chainId: 97 });
  assert.ok(eth.calls.some((c) => c.method === "wallet_addEthereumChain"));
});

test("add fails (chain exists, different params): retry switch only succeeds", async () => {
  let switches = 0;
  const eth = mockEth({
    onSwitch: ({ setChain }) => { if (++switches === 1) throw err(4902); setChain("0x61"); },
    onAdd: () => { throw Object.assign(new Error("RPC mismatch"), { code: -32602 }); },
  });
  const r = await ensureBscTestnet(eth);
  assert.deepEqual(r, { ok: true, chainId: 97 });
});

test("failure surfaces exact code and nested message", async () => {
  const nested = { data: { originalError: { code: -32603, message: "Internal JSON-RPC error" } } };
  assert.deepEqual(unwrapWalletError(nested), { code: -32603, message: "Internal JSON-RPC error" });
  const eth = mockEth({
    onSwitch: () => { throw nested; },
    onAdd: () => { throw nested; },
  });
  const r = await ensureBscTestnet(eth);
  assert.equal(r.ok, false);
  assert.equal(r.code, -32603);
  assert.match(r.message, /Internal JSON-RPC error/);
  assert.match(switchErrorMessage(r.reason, r.code, r.message), /code -32603/);
});

test("disconnect revokes eth_accounts; unsupported wallet ignored", async () => {
  const calls = [];
  const ok = { request: async (a) => { calls.push(a); return null; } };
  assert.equal(await disconnectWallet(ok), true);
  assert.deepEqual(calls, [{ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }]);
  const no = { request: async () => { throw err(-32601); } };
  assert.equal(await disconnectWallet(no), false);
});

import { authorizeAccount, writeWithAuthorization, isUnauthorized } from "./chain.ts";

function accountEth({ accounts = ["0xAAA"], chain = "0x61", failFirstWrite = false } = {}) {
  const calls = [];
  let writes = 0;
  return {
    calls,
    request: async ({ method }) => {
      calls.push(method);
      if (method === "eth_requestAccounts") return accounts;
      if (method === "eth_chainId") return chain;
      if (method === "wallet_switchEthereumChain") { chain = "0x61"; return null; }
      throw new Error(`unexpected ${method}`);
    },
    write: async (sender) => {
      writes++;
      if (failFirstWrite && writes === 1) throw err(4100);
      return `hash-from-${sender}`;
    },
    writes: () => writes,
  };
}

test("authorize returns provider account and flags UI mismatch", async () => {
  const eth = accountEth({ accounts: ["0x4604"] });
  const r = await authorizeAccount(eth, "0x6d16");
  assert.equal(r.account, "0x4604");
  assert.equal(r.changed, true);
});

test("write uses account authorized on selected provider, syncs UI", async () => {
  const eth = accountEth({ accounts: ["0x4604"] });
  let synced = null;
  const hash = await writeWithAuthorization(eth, "0x6d16", eth.write, (a) => { synced = a; });
  assert.equal(hash, "hash-from-0x4604");
  assert.equal(synced, "0x4604");
});

test("4100 re-requests accounts and retries write once", async () => {
  const eth = accountEth({ failFirstWrite: true });
  const hash = await writeWithAuthorization(eth, "0xAAA", eth.write);
  assert.equal(hash, "hash-from-0xAAA");
  assert.equal(eth.writes(), 2);
  assert.equal(eth.calls.filter((m) => m === "eth_requestAccounts").length, 2);
});

test("persistent 4100 gives clear reconnect message", async () => {
  const eth = accountEth();
  await assert.rejects(
    writeWithAuthorization(eth, "0xAAA", async () => { throw err(4100); }),
    /Disconnect, reconnect/,
  );
  assert.equal(isUnauthorized(Object.assign(new Error("The requested method and/or account has not been authorized by the user."), {})), true);
});

test("chain 56 (BSC mainnet): switch to 0x61 succeeds", async () => {
  const eth = mockEth({ chain: "0x38" });
  const r = await ensureBscTestnet(eth);
  assert.deepEqual(r, { ok: true, chainId: 97 });
});

test("chain 56 rejection: clear rejected message, no add attempt", async () => {
  const eth = mockEth({ chain: "0x38", onSwitch: () => { throw err(4001); } });
  const r = await ensureBscTestnet(eth);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "rejected");
  assert.equal(r.chainId, 56);
  assert.equal(eth.calls.some((c) => c.method === "wallet_addEthereumChain"), false);
  assert.match(switchErrorMessage(r.reason, r.code, r.message), /switch was rejected.*Switch network/);
});

test("shouldAutoSwitch: only /app entry, authorized, wrong chain, once", () => {
  const base = { address: "0xAAA", chainId: 1, disconnected: false, attempted: false, pathname: "/app" };
  assert.equal(shouldAutoSwitch(base), true);
  assert.equal(shouldAutoSwitch({ ...base, chainId: 56 }), true);
  assert.equal(shouldAutoSwitch({ ...base, chainId: 97 }), false);
  assert.equal(shouldAutoSwitch({ ...base, address: null }), false);
  assert.equal(shouldAutoSwitch({ ...base, disconnected: true }), false);
  assert.equal(shouldAutoSwitch({ ...base, attempted: true }), false);
  assert.equal(shouldAutoSwitch({ ...base, pathname: "/" }), false);
});

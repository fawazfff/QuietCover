import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureBscTestnet, BSC_TESTNET_PARAMS } from "./chain.ts";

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
  assert.match(add.params[0].rpcUrls[0], /binance\.org/);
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

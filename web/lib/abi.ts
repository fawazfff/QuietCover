export const quietCoverAbi = [
  { type: "function", name: "buyCover", stateMutability: "nonpayable",
    inputs: [{ name: "encryptedCover", type: "bytes32" }, { name: "inputProof", type: "bytes" }], outputs: [] },
  { type: "function", name: "underwrite", stateMutability: "nonpayable",
    inputs: [{ name: "encryptedAmount", type: "bytes32" }, { name: "inputProof", type: "bytes" }], outputs: [] },
  { type: "function", name: "claimPayout", stateMutability: "nonpayable", inputs: [], outputs: [] },
  { type: "function", name: "claimSafe", stateMutability: "nonpayable", inputs: [], outputs: [] },
  { type: "function", name: "phase", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "demoPriceBps", stateMutability: "view", inputs: [], outputs: [{ type: "uint64" }] },
  { type: "function", name: "solventKnown", stateMutability: "view", inputs: [], outputs: [{ type: "bool" }] },
  { type: "function", name: "solvent", stateMutability: "view", inputs: [], outputs: [{ type: "bool" }] },
  { type: "function", name: "coverOf", stateMutability: "view",
    inputs: [{ name: "account", type: "address" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "collateralOf", stateMutability: "view",
    inputs: [{ name: "account", type: "address" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "payoutOf", stateMutability: "view",
    inputs: [{ name: "account", type: "address" }], outputs: [{ type: "bytes32" }] },
] as const;

export const usdcMockAbi = [
  { type: "function", name: "mint", stateMutability: "nonpayable",
    inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [] },
  { type: "function", name: "approve", stateMutability: "nonpayable",
    inputs: [{ name: "spender", type: "address" }, { name: "amount", type: "uint256" }],
    outputs: [{ type: "bool" }] },
  { type: "function", name: "balanceOf", stateMutability: "view",
    inputs: [{ name: "account", type: "address" }], outputs: [{ type: "uint256" }] },
] as const;

export const erc7984Abi = [
  { type: "function", name: "wrap", stateMutability: "nonpayable",
    inputs: [{ name: "to", type: "address" }, { name: "amount", type: "uint256" }], outputs: [] },
  { type: "function", name: "confidentialBalanceOf", stateMutability: "view",
    inputs: [{ name: "account", type: "address" }], outputs: [{ type: "bytes32" }] },
  { type: "function", name: "setOperator", stateMutability: "nonpayable",
    inputs: [{ name: "operator", type: "address" }, { name: "until", type: "uint48" }], outputs: [] },
  { type: "function", name: "isOperator", stateMutability: "view",
    inputs: [{ name: "holder", type: "address" }, { name: "spender", type: "address" }],
    outputs: [{ type: "bool" }] },
] as const;

// Live smoke test: QuietCover on BSC testnet (chain 97) against the real Zama relayer/KMS.
// Uses @fhevm/sdk directly (the Hardhat plugin helpers only support development networks).
// Run: set -a; . ./.env; set +a; QC_ADDRESS=0x... node scripts/smoke-bsc-testnet.mjs
// SKIP_SETUP=1 skips mint/approve/wrap/setOperator (already done in a previous partial run).
// One wallet plays owner + underwriter + buyer. Collateral 10,000 cUSDCMock, cover 5,000,
// premium 1% = 50, demo price $0.92 -> payout 400.
import { readFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, formatEther, getAddress, http, parseAbi, parseUnits } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet as viemBscTestnet, sepolia as viemSepolia } from 'viem/chains';
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { bscTestnet, sepolia } from '@fhevm/sdk/chains';

const USDCMOCK = getAddress('0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC');
const CUSDCMOCK = getAddress('0xbD875FBC6048461f703691793049Da082CeF9e78');
if (!process.env.QC_ADDRESS) throw new Error('QC_ADDRESS env required');
if (!process.env.BSC_TESTNET_PRIVATE_KEY) throw new Error('BSC_TESTNET_PRIVATE_KEY env required');
const qcAddress = getAddress(process.env.QC_ADDRESS);
const account = privateKeyToAccount(process.env.BSC_TESTNET_PRIVATE_KEY);
const me = account.address;

const rpc = process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-dataseed.bnbchain.org';
const publicClient = createPublicClient({ chain: viemBscTestnet, transport: http(rpc) });
const wallet = createWalletClient({ account, chain: viemBscTestnet, transport: http(rpc) });

const qcAbi = JSON.parse(readFileSync(new URL('../artifacts/contracts/QuietCover.sol/QuietCover.json', import.meta.url))).abi;
const usdcAbi = parseAbi([
  'function mint(address to, uint256 amount)',
  'function approve(address spender, uint256 amount) returns (bool)',
  'function balanceOf(address) view returns (uint256)',
]);
const cusdcAbi = parseAbi([
  'function wrap(address to, uint256 amount)',
  'function setOperator(address operator, uint48 until)',
  'function isOperator(address holder, address spender) view returns (bool)',
  'function confidentialBalanceOf(address account) view returns (bytes32)',
]);

console.log('wallet', me);
console.log('quietCover', qcAddress);
console.log('balance tBNB', formatEther(await publicClient.getBalance({ address: me })));

setFhevmRuntimeConfig({});
await initFhevmRuntime();
// Chain 97 has no KMSGeneration contract, so FHE key/CRS verification reads Sepolia's
// (same testnet relayer). Documented SDK workaround; see SPIKE.md.
const sepoliaClient = createPublicClient({
  chain: viemSepolia,
  transport: http(process.env.SEPOLIA_RPC_URL ?? 'https://ethereum-sepolia-rpc.publicnode.com'),
});
const fhevm = createFhevmClient({
  publicClient,
  chain: bscTestnet,
  options: { keyVerification: { chain: sepolia, client: sepoliaClient } },
});

async function send(label, hashPromise) {
  const hash = await hashPromise;
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  console.log(label, hash, 'status', receipt.status, 'gasUsed', receipt.gasUsed.toString());
  if (receipt.status !== 'success') throw new Error(`${label} reverted: ${hash}`);
  return hash;
}
const read = (functionName, args = []) => publicClient.readContract({ address: qcAddress, abi: qcAbi, functionName, args });
const write = (functionName, args = []) => wallet.writeContract({ address: qcAddress, abi: qcAbi, functionName, args });

async function encrypt64(value) {
  const { encryptedValues, inputProof } = await fhevm.encryptValues({
    values: [{ type: 'euint64', value }],
    contractAddress: qcAddress,
    userAddress: me,
  });
  return { handle: encryptedValues[0], inputProof };
}

async function userDecrypt64(handle, contractAddress) {
  const transportKeyPair = await fhevm.generateTransportKeyPair();
  const signedPermit = await fhevm.signLegacyDecryptionPermit({
    contractAddresses: [contractAddress],
    startTimestamp: Math.floor(Date.now() / 1000) - 60,
    durationSeconds: 24 * 3600,
    signerAddress: me,
    signer: account,
    transportKeyPair,
  });
  const values = await fhevm.decryptValues({
    encryptedValues: [handle],
    contractAddress,
    transportKeyPair,
    signedPermit,
  });
  return values[0].value;
}

console.log('phase', await read('phase'), 'owner', await read('owner'), 'token', await read('token'));

if (!process.env.SKIP_SETUP) {
  await send('mint', wallet.writeContract({ address: USDCMOCK, abi: usdcAbi, functionName: 'mint', args: [me, parseUnits('20000', 6)] }));
  await send('approve', wallet.writeContract({ address: USDCMOCK, abi: usdcAbi, functionName: 'approve', args: [CUSDCMOCK, parseUnits('10100', 6)] }));
  await send('wrap', wallet.writeContract({ address: CUSDCMOCK, abi: cusdcAbi, functionName: 'wrap', args: [me, parseUnits('10100', 6)] }));
  const until = Math.floor(Date.now() / 1000) + 7 * 24 * 3600;
  await send('setOperator', wallet.writeContract({ address: CUSDCMOCK, abi: cusdcAbi, functionName: 'setOperator', args: [qcAddress, until] }));
}
console.log('isOperator', await publicClient.readContract({ address: CUSDCMOCK, abi: cusdcAbi, functionName: 'isOperator', args: [me, qcAddress] }));

const balHandle = await publicClient.readContract({ address: CUSDCMOCK, abi: cusdcAbi, functionName: 'confidentialBalanceOf', args: [me] });
console.log('cUSDCMock balance handle', balHandle);
console.log('cUSDCMock balance decrypted (micro)', (await userDecrypt64(balHandle, CUSDCMOCK)).toString());

const encColl = await encrypt64(parseUnits('10000', 6));
await send('underwrite', write('underwrite', [encColl.handle, encColl.inputProof]));
console.log('collateral decrypted (micro)', (await userDecrypt64(await read('collateralOf', [me]), qcAddress)).toString());

const encCover = await encrypt64(parseUnits('5000', 6));
await send('buyCover', write('buyCover', [encCover.handle, encCover.inputProof]));
console.log('cover decrypted (micro)', (await userDecrypt64(await read('coverOf', [me]), qcAddress)).toString());

await send('lockEpoch', write('lockEpoch'));
const solv = await fhevm.decryptPublicValuesWithSignatures({ encryptedValues: [await read('solventHandle')] });
console.log('SOLVENT public decrypt', solv.clearValues[0].value);
await send('finalizeSolvency', write('finalizeSolvency', [
  solv.checkSignaturesArgs.abiEncodedCleartexts,
  solv.checkSignaturesArgs.decryptionProof,
]));
console.log('onchain solventKnown', await read('solventKnown'), 'solvent', await read('solvent'));

await send('setDemoPrice 9200', write('setDemoPrice', [9200n]));
await send('settle', write('settle'));
console.log('phase after settle', await read('phase'), 'depegBps', (await read('depegBps')).toString());

await send('claimPayout', write('claimPayout'));
const payout = await userDecrypt64(await read('payoutOf', [me]), qcAddress);
console.log('payout decrypted (micro)', payout.toString(), '= tokens', Number(payout) / 1e6);

const balHandle2 = await publicClient.readContract({ address: CUSDCMOCK, abi: cusdcAbi, functionName: 'confidentialBalanceOf', args: [me] });
console.log('cUSDCMock balance after payout decrypted (micro)', (await userDecrypt64(balHandle2, CUSDCMOCK)).toString());
console.log('final balance tBNB', formatEther(await publicClient.getBalance({ address: me })));
console.log('SMOKE DONE');

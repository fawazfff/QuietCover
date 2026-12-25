// Seed the fresh judge instance with encrypted underwriter collateral so judges
// buy cover against a backed pool. Epoch stays Open; nothing is locked/settled.
// Run: set -a; . ./.env; set +a; QC_ADDRESS=0x... node scripts/seed-judge.mjs
import { readFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, formatEther, getAddress, http, parseAbi, parseUnits } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet as viemBscTestnet, sepolia as viemSepolia } from 'viem/chains';
import { createFhevmClient, initFhevmRuntime, setFhevmRuntimeConfig } from '@fhevm/sdk/viem';
import { bscTestnet, sepolia } from '@fhevm/sdk/chains';

const USDCMOCK = getAddress('0xF468c93b4F9c5Fc72698d0674B7C5c61ceD124DC');
const CUSDCMOCK = getAddress('0xbD875FBC6048461f703691793049Da082CeF9e78');
const COLLATERAL = parseUnits('10000', 6);
if (!process.env.QC_ADDRESS || !process.env.BSC_TESTNET_PRIVATE_KEY) throw new Error('QC_ADDRESS + BSC_TESTNET_PRIVATE_KEY env required');
const qcAddress = getAddress(process.env.QC_ADDRESS);
const account = privateKeyToAccount(process.env.BSC_TESTNET_PRIVATE_KEY);
const me = account.address;
const rpc = process.env.BSC_TESTNET_RPC_URL ?? 'https://bsc-testnet-dataseed.bnbchain.org';
const publicClient = createPublicClient({ chain: viemBscTestnet, transport: http(rpc) });
const wallet = createWalletClient({ account, chain: viemBscTestnet, transport: http(rpc) });
const qcAbi = JSON.parse(readFileSync(new URL('../artifacts/contracts/QuietCover.sol/QuietCover.json', import.meta.url))).abi;
const usdcAbi = parseAbi(['function mint(address to, uint256 amount)', 'function approve(address spender, uint256 amount) returns (bool)']);
const cusdcAbi = parseAbi(['function wrap(address to, uint256 amount)', 'function setOperator(address operator, uint48 until)', 'function isOperator(address holder, address spender) view returns (bool)']);

async function send(label, hashPromise) {
  const hash = await hashPromise;
  const receipt = await publicClient.waitForTransactionReceipt({ hash });
  console.log(label, hash, receipt.status, 'gasUsed', receipt.gasUsed.toString());
  if (receipt.status !== 'success') throw new Error(`${label} reverted`);
  return hash;
}

const phase = await publicClient.readContract({ address: qcAddress, abi: qcAbi, functionName: 'phase' });
console.log('quietCover', qcAddress, 'phase', phase, 'wallet', me);
if (phase !== 0) throw new Error('epoch not Open, refusing to seed');

await send('mint', wallet.writeContract({ address: USDCMOCK, abi: usdcAbi, functionName: 'mint', args: [me, COLLATERAL] }));
await send('approve', wallet.writeContract({ address: USDCMOCK, abi: usdcAbi, functionName: 'approve', args: [CUSDCMOCK, COLLATERAL] }));
await send('wrap', wallet.writeContract({ address: CUSDCMOCK, abi: cusdcAbi, functionName: 'wrap', args: [me, COLLATERAL] }));
const until = Math.floor(Date.now() / 1000) + 30 * 24 * 3600;
await send('setOperator', wallet.writeContract({ address: CUSDCMOCK, abi: cusdcAbi, functionName: 'setOperator', args: [qcAddress, until] }));

setFhevmRuntimeConfig({});
await initFhevmRuntime();
const sepoliaClient = createPublicClient({ chain: viemSepolia, transport: http('https://ethereum-sepolia-rpc.publicnode.com') });
const fhevm = createFhevmClient({ publicClient, chain: bscTestnet, options: { keyVerification: { chain: sepolia, client: sepoliaClient } } });
const { encryptedValues, inputProof } = await fhevm.encryptValues({
  values: [{ type: 'euint64', value: COLLATERAL }], contractAddress: qcAddress, userAddress: me,
});
await send('underwrite 10000', wallet.writeContract({ address: qcAddress, abi: qcAbi, functionName: 'underwrite', args: [encryptedValues[0], inputProof] }));

const handle = await publicClient.readContract({ address: qcAddress, abi: qcAbi, functionName: 'collateralOf', args: [me] });
const transportKeyPair = await fhevm.generateTransportKeyPair();
const signedPermit = await fhevm.signLegacyDecryptionPermit({
  contractAddresses: [qcAddress], startTimestamp: Math.floor(Date.now() / 1000) - 60,
  durationSeconds: 24 * 3600, signerAddress: me, signer: account, transportKeyPair,
});
const values = await fhevm.decryptValues({ encryptedValues: [handle], contractAddress: qcAddress, transportKeyPair, signedPermit });
console.log('seeded collateral decrypted (micro)', values[0].value.toString());
console.log('phase after seed', await publicClient.readContract({ address: qcAddress, abi: qcAbi, functionName: 'phase' }));
console.log('balance tBNB', formatEther(await publicClient.getBalance({ address: me })));
console.log('SEED DONE');

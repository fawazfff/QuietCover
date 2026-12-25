import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { network } from 'hardhat';
import { zeroAddress } from 'viem';

// Local FHE mock tests. Token address(0) = encrypted-ledger mode (no ERC-7984 leg).
// Amounts are plain units here (on BSC testnet they would be cUSDCMock micro-units).
void describe('QuietCover', async function () {
  const connection = await network.create();
  const { fhevm, viem } = connection;
  const [owner, alice, bob, carol] = await viem.getWalletClients();

  async function deploy() {
    // premium 1% (100 bps), trigger $0.95 (9500 bps)
    return viem.deployContract('QuietCover', [zeroAddress, 100n, 9500n]);
  }

  async function enc(contract: { address: string }, user: string, value: number) {
    return fhevm.helpers.encryptUint64({ value, contractAddress: contract.address, userAddress: user });
  }

  void it('triggered epoch: solvency boolean public, buyer payout encrypted and exact', async function () {
    const qc = await deploy();

    // Alice underwrites 10,000. Bob buys 5,000 cover (premium 50 at 1%).
    const coll = await enc(qc, alice.account.address, 10000);
    await qc.write.underwrite([coll.externalEuint64, coll.inputProof], { account: alice.account });
    const cover = await enc(qc, bob.account.address, 5000);
    await qc.write.buyCover([cover.externalEuint64, cover.inputProof], { account: bob.account });

    // Bob can decrypt his own cover; Alice cannot be checked here (ACL enforced by relayer in prod).
    const bobCover = await fhevm.helpers.decryptUint64({
      euint64: await qc.read.coverOf([bob.account.address]),
      contractAddress: qc.address,
      userAddress: bob.account.address,
    });
    assert.equal(bobCover, 5000n);

    await qc.write.lockEpoch({ account: owner.account });
    const solv = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: await qc.read.solventHandle() });
    assert.equal(solv.clearValue, true); // 5,000 cover <= 10,000 collateral
    await qc.write.finalizeSolvency([
      solv.checkSignaturesArgs.abiEncodedCleartexts,
      solv.checkSignaturesArgs.decryptionProof,
    ]);
    assert.equal(await qc.read.solvent(), true);

    // Price falls to $0.92, below $0.95 trigger. Depeg = 8%, payout = 5,000 * 8% = 400.
    await qc.write.setDemoPrice([9200n], { account: owner.account });
    await qc.write.settle({ account: owner.account });
    await qc.write.claimPayout({ account: bob.account });
    const payout = await fhevm.helpers.decryptUint64({
      euint64: await qc.read.payoutOf([bob.account.address]),
      contractAddress: qc.address,
      userAddress: bob.account.address,
    });
    assert.equal(payout, 400n);
  });

  void it('insolvent epoch: cover above collateral publishes SOLVENT = false', async function () {
    const qc = await deploy();
    const coll = await enc(qc, alice.account.address, 1000);
    await qc.write.underwrite([coll.externalEuint64, coll.inputProof], { account: alice.account });
    const cover = await enc(qc, bob.account.address, 5000);
    await qc.write.buyCover([cover.externalEuint64, cover.inputProof], { account: bob.account });
    await qc.write.lockEpoch({ account: owner.account });
    const solv = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: await qc.read.solventHandle() });
    assert.equal(solv.clearValue, false);
  });

  void it('safe epoch: underwriters reclaim collateral plus pro-rata premium share', async function () {
    const qc = await deploy();
    // Alice 6,000 + Carol 4,000 collateral. Bob buys 5,000 cover, premium 50.
    const a = await enc(qc, alice.account.address, 6000);
    await qc.write.underwrite([a.externalEuint64, a.inputProof], { account: alice.account });
    const c = await enc(qc, carol.account.address, 4000);
    await qc.write.underwrite([c.externalEuint64, c.inputProof], { account: carol.account });
    const cover = await enc(qc, bob.account.address, 5000);
    await qc.write.buyCover([cover.externalEuint64, cover.inputProof], { account: bob.account });

    await qc.write.lockEpoch({ account: owner.account });
    const solv = await fhevm.helpers.decryptPublicBoolWithSignatures({ ebool: await qc.read.solventHandle() });
    await qc.write.finalizeSolvency([
      solv.checkSignaturesArgs.abiEncodedCleartexts,
      solv.checkSignaturesArgs.decryptionProof,
    ]);
    // Price stays at $1.00: safe settlement.
    await qc.write.settle({ account: owner.account });

    const totColl = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await qc.read.totalCollateralHandle(),
    });
    const totPrem = await fhevm.helpers.decryptPublicUint64WithSignatures({
      euint64: await qc.read.totalPremiumsHandle(),
    });
    assert.equal(totColl.clearValue, 10000n);
    assert.equal(totPrem.clearValue, 50n);
    await qc.write.finalizeAggregates([
      totColl.checkSignaturesArgs.abiEncodedCleartexts,
      totColl.checkSignaturesArgs.decryptionProof,
      totPrem.checkSignaturesArgs.abiEncodedCleartexts,
      totPrem.checkSignaturesArgs.decryptionProof,
    ]);

    // Alice share = 50 * 6000/10000 = 30, total back 6,030. Carol: 20, total 4,020.
    await qc.write.claimSafe({ account: alice.account });
    const aliceBack = await fhevm.helpers.decryptUint64({
      euint64: await qc.read.payoutOf([alice.account.address]),
      contractAddress: qc.address,
      userAddress: alice.account.address,
    });
    assert.equal(aliceBack, 6030n);
    await qc.write.claimSafe({ account: carol.account });
    const carolBack = await fhevm.helpers.decryptUint64({
      euint64: await qc.read.payoutOf([carol.account.address]),
      contractAddress: qc.address,
      userAddress: carol.account.address,
    });
    assert.equal(carolBack, 4020n);
  });
});

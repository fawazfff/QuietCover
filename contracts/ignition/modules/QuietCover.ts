import { buildModule } from '@nomicfoundation/hardhat-ignition/modules';

// BSC testnet (chain 97) deployment: cUSDCMock, 1% premium, $0.95 trigger.
// cUSDCMock: 0xbD875FBC6048461f703691793049Da082CeF9e78 (Zama mock, 6 decimals)
export default buildModule('QuietCoverModule', (m) => {
  const quietCover = m.contract('QuietCover', ['0xbD875FBC6048461f703691793049Da082CeF9e78', 100n, 9500n]);

  return { quietCover };
});

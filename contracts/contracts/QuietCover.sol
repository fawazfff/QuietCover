// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint64, euint128, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaMultiChainConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @notice Minimal ERC-7984 surface used by QuietCover (cUSDCMock on BSC testnet).
interface IERC7984Minimal {
    function confidentialTransfer(address to, euint64 amount) external returns (euint64 transferred);
    function confidentialTransferFrom(address from, address to, euint64 amount) external returns (euint64 transferred);
    function confidentialBalanceOf(address account) external view returns (euint64);
    function isOperator(address holder, address spender) external view returns (bool);
}

/// @title QuietCover — sealed depeg insurance (one market, one epoch, spike draft)
/// @notice Buy depeg cover without telling the market you are scared.
///         Cover amounts, premiums and underwriter collateral are FHE-encrypted.
///         The only public outputs are the SOLVENT boolean and, at safe settlement,
///         the aggregate totals needed to split premiums pro-rata.
/// @dev Testnet prototype. Not audited. Mock tokens only, no real value.
///      Amounts are euint64 in the confidential token's smallest unit (6 decimals for cUSDCMock).
///      If `token` is address(0) the contract runs as an encrypted ledger only (local tests);
///      on BSC testnet pass the cUSDCMock address and users must setOperator(this) on the token first.
contract QuietCover is ZamaMultiChainConfig {
    enum Phase {
        Open, // underwriters post collateral, buyers buy cover
        Locked, // epoch closed, solvency boolean published for public decryption
        SettledTriggered, // depeg happened, buyers claim payouts
        SettledSafe // no depeg, underwriters reclaim collateral + premium share
    }

    address public immutable owner;
    IERC7984Minimal public immutable token;
    /// @notice Premium rate in basis points of cover amount (e.g. 100 = 1%).
    uint64 public immutable premiumRateBps;
    /// @notice Trigger: settle as triggered when the demo price feed reports below this (bps of $1, e.g. 9500 = $0.95).
    uint64 public immutable triggerPriceBps;

    Phase public phase;
    /// @notice Demo price feed value in bps of $1, set by owner for the judge epoch. Labelled honestly in the UI.
    uint64 public demoPriceBps;
    /// @notice Depeg size at settlement in bps (10000 - price), capped at 10000.
    uint64 public depegBps;

    euint64 private _totalCollateral;
    euint64 private _totalCover;
    euint64 private _totalPremiums;

    mapping(address => euint64) private _collateralOf;
    mapping(address => euint64) private _coverOf;
    mapping(address => euint64) private _payoutOf;
    mapping(address => bool) public claimed;

    ebool private _solventHandle;
    bool public solventKnown;
    bool public solvent;

    // Aggregates revealed only at safe settlement, for pro-rata premium split.
    bool public aggregatesKnown;
    uint64 public revealedTotalCollateral;
    uint64 public revealedTotalPremiums;

    event Underwritten(address indexed underwriter);
    event CoverBought(address indexed buyer);
    event EpochLocked();
    event SolvencyPublished(bool solvent);
    event Settled(bool triggered, uint64 depegBps);
    event PayoutClaimed(address indexed buyer);
    event SafeClaimed(address indexed underwriter);

    error WrongPhase();
    error NotOwner();
    error AlreadyClaimed();
    error SolvencyNotKnown();
    error AggregatesNotKnown();

    constructor(address token_, uint64 premiumRateBps_, uint64 triggerPriceBps_) {
        owner = msg.sender;
        token = IERC7984Minimal(token_);
        premiumRateBps = premiumRateBps_;
        triggerPriceBps = triggerPriceBps_;
        demoPriceBps = 10000;
        phase = Phase.Open;
        _totalCollateral = FHE.asEuint64(0);
        _totalCover = FHE.asEuint64(0);
        _totalPremiums = FHE.asEuint64(0);
        FHE.allowThis(_totalCollateral);
        FHE.allowThis(_totalCover);
        FHE.allowThis(_totalPremiums);
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    // ---------- Open phase ----------

    /// @notice Post encrypted collateral as an underwriter. Pulls cUSDCMock if a token is set
    ///         (caller must have setOperator(address(this)) on the token first).
    ///         Only the amount actually transferred is credited (ERC-7984 caps silently).
    function underwrite(externalEuint64 encryptedAmount, bytes calldata inputProof) external {
        if (phase != Phase.Open) revert WrongPhase();
        euint64 amount = FHE.fromExternal(encryptedAmount, inputProof);
        euint64 credited = _pull(amount);

        _collateralOf[msg.sender] = FHE.add(_collateralOf[msg.sender], credited);
        _totalCollateral = FHE.add(_totalCollateral, credited);
        FHE.allowThis(_collateralOf[msg.sender]);
        FHE.allow(_collateralOf[msg.sender], msg.sender);
        FHE.allowThis(_totalCollateral);
        emit Underwritten(msg.sender);
    }

    /// @notice Buy encrypted cover. Premium = cover * premiumRateBps / 10000, computed encrypted
    ///         and pulled in cUSDCMock. Cover is only credited if the full premium arrived.
    function buyCover(externalEuint64 encryptedCover, bytes calldata inputProof) external {
        if (phase != Phase.Open) revert WrongPhase();
        euint64 cover = FHE.fromExternal(encryptedCover, inputProof);
        euint64 premiumDue = FHE.div(FHE.mul(cover, premiumRateBps), 10000);
        FHE.allowThis(premiumDue);
        euint64 premiumPaid = _pull(premiumDue);

        ebool paidInFull = FHE.eq(premiumPaid, premiumDue);
        euint64 creditedCover = FHE.select(paidInFull, cover, FHE.asEuint64(0));

        _coverOf[msg.sender] = FHE.add(_coverOf[msg.sender], creditedCover);
        _totalCover = FHE.add(_totalCover, creditedCover);
        _totalPremiums = FHE.add(_totalPremiums, premiumPaid);
        FHE.allowThis(_coverOf[msg.sender]);
        FHE.allow(_coverOf[msg.sender], msg.sender);
        FHE.allowThis(_totalCover);
        FHE.allowThis(_totalPremiums);
        emit CoverBought(msg.sender);
    }

    // ---------- Lock + solvency ----------

    /// @notice Close the epoch and publish the solvency boolean for public decryption.
    ///         Solvent means total cover <= total collateral, compared on ciphertext.
    function lockEpoch() external onlyOwner {
        if (phase != Phase.Open) revert WrongPhase();
        phase = Phase.Locked;
        _solventHandle = FHE.makePubliclyDecryptable(FHE.le(_totalCover, _totalCollateral));
        FHE.allowThis(_solventHandle);
        emit EpochLocked();
    }

    /// @notice Anyone can finalize the public solvency boolean with the KMS decryption proof
    ///         obtained from the Zama relayer. Only the boolean becomes public.
    function finalizeSolvency(bytes calldata abiEncodedCleartexts, bytes calldata decryptionProof) external {
        if (phase != Phase.Locked) revert WrongPhase();
        bytes32[] memory handles = new bytes32[](1);
        handles[0] = ebool.unwrap(_solventHandle);
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);
        solvent = abi.decode(abiEncodedCleartexts, (bool));
        solventKnown = true;
        emit SolvencyPublished(solvent);
    }

    // ---------- Settlement ----------

    /// @notice Demo price feed. Owner sets the price (bps of $1) for the judge epoch.
    function setDemoPrice(uint64 priceBps) external onlyOwner {
        demoPriceBps = priceBps;
    }

    /// @notice Settle after lock. Triggered if demo price is below the trigger.
    ///         Payout per buyer = cover * depegBps / 10000, computed encrypted at claim time.
    function settle() external onlyOwner {
        if (phase != Phase.Locked) revert WrongPhase();
        if (!solventKnown) revert SolvencyNotKnown();
        if (demoPriceBps < triggerPriceBps) {
            depegBps = 10000 - demoPriceBps;
            phase = Phase.SettledTriggered;
            emit Settled(true, depegBps);
        } else {
            phase = Phase.SettledSafe;
            // Reveal only aggregates so premiums can be split pro-rata.
            FHE.makePubliclyDecryptable(_totalCollateral);
            FHE.makePubliclyDecryptable(_totalPremiums);
            emit Settled(false, 0);
        }
    }

    /// @notice Finalize the two aggregate totals, each with its own KMS proof.
    function finalizeAggregates(
        bytes calldata collateralCleartexts,
        bytes calldata collateralProof,
        bytes calldata premiumsCleartexts,
        bytes calldata premiumsProof
    ) external {
        if (phase != Phase.SettledSafe) revert WrongPhase();
        bytes32[] memory h1 = new bytes32[](1);
        h1[0] = euint64.unwrap(_totalCollateral);
        FHE.checkSignatures(h1, collateralCleartexts, collateralProof);
        bytes32[] memory h2 = new bytes32[](1);
        h2[0] = euint64.unwrap(_totalPremiums);
        FHE.checkSignatures(h2, premiumsCleartexts, premiumsProof);
        revealedTotalCollateral = abi.decode(collateralCleartexts, (uint64));
        revealedTotalPremiums = abi.decode(premiumsCleartexts, (uint64));
        aggregatesKnown = true;
    }

    /// @notice Buyer claims encrypted payout after a triggered settlement.
    function claimPayout() external {
        if (phase != Phase.SettledTriggered) revert WrongPhase();
        if (claimed[msg.sender]) revert AlreadyClaimed();
        claimed[msg.sender] = true;
        euint64 payout = FHE.div(FHE.mul(_coverOf[msg.sender], depegBps), 10000);
        _payoutOf[msg.sender] = payout;
        FHE.allowThis(payout);
        FHE.allow(payout, msg.sender);
        _push(msg.sender, payout);
        emit PayoutClaimed(msg.sender);
    }

    /// @notice Underwriter reclaims collateral plus pro-rata premium share after a safe settlement.
    function claimSafe() external {
        if (phase != Phase.SettledSafe) revert WrongPhase();
        if (!aggregatesKnown) revert AggregatesNotKnown();
        if (claimed[msg.sender]) revert AlreadyClaimed();
        claimed[msg.sender] = true;
        euint64 own = _collateralOf[msg.sender];
        euint64 share = FHE.asEuint64(0);
        if (revealedTotalCollateral > 0) {
            euint128 numerator = FHE.mul(FHE.asEuint128(own), uint128(revealedTotalPremiums));
            share = FHE.asEuint64(FHE.div(numerator, uint128(revealedTotalCollateral)));
        }
        euint64 total = FHE.add(own, share);
        _payoutOf[msg.sender] = total;
        FHE.allowThis(total);
        FHE.allow(total, msg.sender);
        _push(msg.sender, total);
        emit SafeClaimed(msg.sender);
    }

    // ---------- Views (handles only; decryption is ACL-gated offchain) ----------

    function collateralOf(address account) external view returns (euint64) {
        return _collateralOf[account];
    }

    function coverOf(address account) external view returns (euint64) {
        return _coverOf[account];
    }

    function payoutOf(address account) external view returns (euint64) {
        return _payoutOf[account];
    }

    function solventHandle() external view returns (ebool) {
        return _solventHandle;
    }

    function totalCollateralHandle() external view returns (euint64) {
        return _totalCollateral;
    }

    function totalPremiumsHandle() external view returns (euint64) {
        return _totalPremiums;
    }

    // ---------- Token legs ----------

    function _pull(euint64 amount) private returns (euint64) {
        if (address(token) == address(0)) return amount;
        FHE.allow(amount, address(token));
        euint64 transferred = token.confidentialTransferFrom(msg.sender, address(this), amount);
        FHE.allowThis(transferred);
        return transferred;
    }

    function _push(address to, euint64 amount) private {
        if (address(token) == address(0)) return;
        FHE.allow(amount, address(token));
        token.confidentialTransfer(to, amount);
    }
}

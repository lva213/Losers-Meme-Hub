// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @dev Minimal slice of the Sablier Flow interface this contract relies on.
///      Full interface: https://github.com/sablier-labs/flow
///
///      This slice is intentionally compatible across Flow versions:
///        - Monad testnet runs Flow v1.1.0 (no native withdraw fee; withdrawMax
///          returns (withdrawnAmount, protocolFeeAmount)).
///        - Newer fee-bearing versions (v2.0+/v3.0) add `calculateMinFeeWei` and
///          require `msg.value` to cover a per-stream native withdraw fee.
///      `withdrawMax` is declared returning a single `uint128`: the ABI decoder
///      reads only the first return word (`withdrawnAmount`) and ignores any
///      extra words, so this works on both arities. The native fee is resolved
///      defensively via a low-level staticcall (see `_minFeeWei`) so a Flow that
///      lacks `calculateMinFeeWei` is treated as fee-free instead of reverting.
interface ISablierFlow {
    /// @notice Withdraws the entire withdrawable amount of `streamId` to `to`.
    /// @dev Payable: on fee-bearing Flow versions `msg.value` must cover the
    ///      per-stream minimum withdraw fee (wei); on v1.1.0 no fee is required.
    function withdrawMax(uint256 streamId, address to) external payable returns (uint128 withdrawnAmount);

    /// @notice Amount the recipient can currently withdraw, in token decimals.
    function withdrawableAmountOf(uint256 streamId) external view returns (uint128 withdrawableAmount);

    /// @notice Minimum native fee (wei) required to withdraw from `streamId`.
    /// @dev Absent on Flow v1.1.0 — resolved via low-level staticcall so its
    ///      absence is treated as a zero fee rather than reverting poke().
    function calculateMinFeeWei(uint256 streamId) external view returns (uint256 minFeeWei);
}

/// @dev The owner-only funding entry point of LosersStaking, plus the Ownable
///      surface this contract must keep usable after it becomes the owner.
interface ILosersStaking {
    function notifyRewardAmount(uint256 amount) external;
    function owner() external view returns (address);
    function transferOwnership(address newOwner) external;
}

/// @title $LOSERS Reward Streamer
/// @notice Trustless, permissionless top-up forwarder for the live LosersStaking
///         reward pool. This contract is made the OWNER of LosersStaking and is
///         the RECIPIENT of a public Sablier Flow stream funded by the team.
///
///         Anyone can call `poke()`: it pulls whatever has streamed out of the
///         Sablier stream into this contract, then forwards the full balance into
///         the staking reward pool via the owner-only `notifyRewardAmount`. No one
///         can divert the funds — they can only ever flow stream -> staking pool.
///
///         The team keeps full administrative control of the staking contract
///         through `execOnStaking` (a generic owner-call forwarder) and can hand
///         ownership back to a normal wallet at any time via
///         `transferStakingOwnership` — this is the escape hatch that keeps the
///         whole arrangement reversible.
contract LosersRewardStreamer is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice The $LOSERS token (reward + stream asset).
    IERC20 public immutable token;

    /// @notice The live LosersStaking contract this forwarder funds and owns.
    ILosersStaking public immutable staking;

    /// @notice The Sablier Flow contract holding the reward stream.
    ISablierFlow public immutable flow;

    /// @notice Id of the Sablier Flow stream whose recipient is THIS contract.
    ///         0 means "not configured yet" — poke() then just forwards any
    ///         balance already sitting here (e.g. a manual transfer).
    uint256 public streamId;

    /// @notice Minimum balance (in $LOSERS wei) required before poke() will call
    ///         notifyRewardAmount. Guards against dust top-ups needlessly
    ///         resetting the staking distribution window.
    uint256 public minTopUp;

    event StreamIdUpdated(uint256 newStreamId);
    event MinTopUpUpdated(uint256 newMinTopUp);
    event ToppedUp(uint256 pulledFromStream, uint256 forwardedToStaking);
    event StreamPullSkipped(string reason);
    event StakingOwnershipTransferred(address indexed newOwner);

    /// @param _token    $LOSERS token address.
    /// @param _staking  LosersStaking contract address.
    /// @param _flow     Sablier Flow contract address.
    /// @param _streamId Sablier stream id (recipient = this contract). May be 0 if
    ///                  the stream is created after deployment — set later.
    /// @param _minTopUp Dust threshold (wei) below which poke() won't fund.
    /// @param _admin    Owner/admin of this forwarder (the team multisig/wallet).
    constructor(
        address _token,
        address _staking,
        address _flow,
        uint256 _streamId,
        uint256 _minTopUp,
        address _admin
    ) Ownable(_admin) {
        require(_token != address(0), "Zero token");
        require(_staking != address(0), "Zero staking");
        require(_flow != address(0), "Zero flow");
        token = IERC20(_token);
        staking = ILosersStaking(_staking);
        flow = ISablierFlow(_flow);
        streamId = _streamId;
        minTopUp = _minTopUp;
    }

    // ---------------------------------------------------------------------
    // Permissionless top-up
    // ---------------------------------------------------------------------

    /// @notice Pull everything available from the Sablier stream and forward this
    ///         contract's full $LOSERS balance into the staking reward pool.
    /// @dev Permissionless by design — the funds can only ever move from the
    ///      stream into the reward pool, so letting anyone trigger it is safe and
    ///      removes any reliance on a trusted operator. `msg.value` (if any) helps
    ///      cover the Sablier minimum withdraw fee; this contract may also hold a
    ///      pre-funded native balance for that purpose. Tolerates an empty/paused
    ///      stream without reverting so a keeper call never fails spuriously.
    /// @return forwarded Amount of $LOSERS pushed into the staking reward pool.
    function poke() external payable nonReentrant returns (uint256 forwarded) {
        uint256 pulled = _pullFromStream();

        uint256 bal = token.balanceOf(address(this));
        if (bal == 0 || bal < minTopUp) {
            emit ToppedUp(pulled, 0);
            return 0;
        }

        // notifyRewardAmount pulls via transferFrom(msg.sender=this, ...).
        token.forceApprove(address(staking), bal);
        staking.notifyRewardAmount(bal);

        emit ToppedUp(pulled, bal);
        return bal;
    }

    /// @dev Best-effort withdraw of the streamed amount into this contract.
    ///      Never reverts the enclosing poke() if the stream is unset, empty, or
    ///      paused — it just returns 0 and lets poke() forward any existing balance.
    function _pullFromStream() internal returns (uint256 pulled) {
        if (streamId == 0) {
            emit StreamPullSkipped("no stream set");
            return 0;
        }

        uint128 available = flow.withdrawableAmountOf(streamId);
        if (available == 0) {
            emit StreamPullSkipped("nothing withdrawable");
            return 0;
        }

        uint256 fee = _minFeeWei();
        if (address(this).balance < fee) {
            // Not enough native to pay the withdraw fee — skip rather than revert,
            // so existing balance can still be forwarded by poke().
            emit StreamPullSkipped("insufficient native for fee");
            return 0;
        }

        try flow.withdrawMax{value: fee}(streamId, address(this)) returns (uint128 amt) {
            return uint256(amt);
        } catch {
            emit StreamPullSkipped("withdraw reverted");
            return 0;
        }
    }

    /// @dev Resolve the native withdraw fee for `streamId` defensively.
    ///      Flow v1.1.0 (Monad testnet) has no `calculateMinFeeWei`; calling a
    ///      missing selector would return empty data and revert on decode. Using
    ///      a low-level staticcall lets us treat an absent/failed lookup as a
    ///      zero fee instead of bricking the permissionless poke().
    function _minFeeWei() internal view returns (uint256) {
        (bool ok, bytes memory ret) = address(flow).staticcall(
            abi.encodeWithSelector(ISablierFlow.calculateMinFeeWei.selector, streamId)
        );
        if (ok && ret.length >= 32) {
            return abi.decode(ret, (uint256));
        }
        return 0;
    }

    // ---------------------------------------------------------------------
    // Admin: forwarder configuration
    // ---------------------------------------------------------------------

    function setStreamId(uint256 _streamId) external onlyOwner {
        streamId = _streamId;
        emit StreamIdUpdated(_streamId);
    }

    function setMinTopUp(uint256 _minTopUp) external onlyOwner {
        minTopUp = _minTopUp;
        emit MinTopUpUpdated(_minTopUp);
    }

    // ---------------------------------------------------------------------
    // Admin: control of the owned staking contract
    // ---------------------------------------------------------------------

    /// @notice Forward an arbitrary owner-only call to the staking contract.
    /// @dev Lets the team keep using every onlyOwner staking function (fees,
    ///      durations, recoverERC20, etc.) even though this contract is the owner.
    ///      Restricted to the forwarder's own admin.
    /// @param data ABI-encoded calldata for the staking function to invoke.
    /// @return ret Raw return data from the staking call.
    function execOnStaking(bytes calldata data)
        external
        payable
        onlyOwner
        returns (bytes memory ret)
    {
        (bool ok, bytes memory result) = address(staking).call{value: msg.value}(data);
        if (!ok) {
            // Bubble up the revert reason from the staking contract.
            assembly {
                revert(add(result, 32), mload(result))
            }
        }
        return result;
    }

    /// @notice Escape hatch: hand ownership of the staking contract back to a
    ///         normal wallet, fully unwinding this arrangement. Admin-only.
    function transferStakingOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Zero owner");
        staking.transferOwnership(newOwner);
        emit StakingOwnershipTransferred(newOwner);
    }

    // ---------------------------------------------------------------------
    // Admin: rescue
    // ---------------------------------------------------------------------

    /// @notice Rescue ERC-20 tokens accidentally sent to this forwarder.
    /// @dev The $LOSERS reward/stream asset is explicitly NOT rescuable: any
    ///      $LOSERS balance here (streamed or manually sent) can ONLY leave via
    ///      poke() -> notifyRewardAmount. This preserves the core trustless
    ///      invariant that funds flow stream -> staking pool and can never be
    ///      diverted by the admin. Other (stray) tokens can be recovered.
    function rescueERC20(address _token, address to, uint256 amount) external onlyOwner {
        require(to != address(0), "Zero to");
        require(_token != address(token), "Cannot rescue reward token");
        IERC20(_token).safeTransfer(to, amount);
    }

    /// @notice Rescue native MON held for stream withdraw fees.
    function rescueNative(address payable to, uint256 amount) external onlyOwner {
        require(to != address(0), "Zero to");
        (bool ok, ) = to.call{value: amount}("");
        require(ok, "Native transfer failed");
    }

    /// @notice Accept native MON used to pay Sablier withdraw fees.
    receive() external payable {}
}

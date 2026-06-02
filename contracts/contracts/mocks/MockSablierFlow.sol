// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/// @notice Minimal Sablier Flow stand-in for unit tests. Models a per-stream
///         withdrawable balance and a configurable native withdraw fee, matching
///         the slice of the real interface LosersRewardStreamer depends on.
contract MockSablierFlow {
    IERC20 public immutable token;

    mapping(uint256 => uint128) public withdrawable;
    uint256 public minFeeWei;

    /// @dev Reverts on withdrawMax when true, to exercise paused/error tolerance.
    bool public revertOnWithdraw;

    constructor(IERC20 _token) {
        token = _token;
    }

    function setWithdrawable(uint256 streamId, uint128 amount) external {
        withdrawable[streamId] = amount;
    }

    function setMinFeeWei(uint256 fee) external {
        minFeeWei = fee;
    }

    function setRevertOnWithdraw(bool v) external {
        revertOnWithdraw = v;
    }

    /// @dev Fund the mock with tokens it can stream out (caller must approve).
    function fund(uint256 amount) external {
        token.transferFrom(msg.sender, address(this), amount);
    }

    function withdrawableAmountOf(uint256 streamId) external view returns (uint128) {
        return withdrawable[streamId];
    }

    function calculateMinFeeWei(uint256) external view returns (uint256) {
        return minFeeWei;
    }

    function withdrawMax(uint256 streamId, address to) external payable returns (uint128) {
        require(!revertOnWithdraw, "MockFlow: forced revert");
        require(msg.value >= minFeeWei, "MockFlow: fee too low");
        uint128 amt = withdrawable[streamId];
        withdrawable[streamId] = 0;
        if (amt > 0) {
            token.transfer(to, amt);
        }
        return amt;
    }
}

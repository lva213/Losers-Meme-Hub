// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @notice A fee-on-transfer ERC20 for tests: every transfer burns `feeBps` of the
///         moved amount, so the recipient receives less than the sender debits.
contract MockFeeToken is ERC20 {
    uint16 public immutable feeBps;
    address private constant BURN = 0x000000000000000000000000000000000000dEaD;

    constructor(string memory n, string memory s, uint16 _feeBps) ERC20(n, s) {
        feeBps = _feeBps;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0) && to != BURN && feeBps > 0) {
            uint256 fee = (value * feeBps) / 10_000;
            super._update(from, to, value - fee);
            if (fee > 0) super._update(from, BURN, fee);
        } else {
            super._update(from, to, value);
        }
    }
}

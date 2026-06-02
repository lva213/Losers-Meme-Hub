// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

/// @dev Fee-on-transfer mock: burns `feeBps` of every transfer so the recipient
///      receives less than the sent amount. Used to verify FoT-safe custody.
contract MockFeeToken is ERC20 {
    uint256 public feeBps;

    constructor(string memory n, string memory s, uint256 _feeBps) ERC20(n, s) {
        feeBps = _feeBps;
    }

    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }

    function _update(address from, address to, uint256 value) internal override {
        if (from != address(0) && to != address(0) && feeBps > 0) {
            uint256 fee = (value * feeBps) / 10_000;
            if (fee > 0) {
                super._update(from, address(0), fee); // burn the fee
                value -= fee;
            }
        }
        super._update(from, to, value);
    }
}

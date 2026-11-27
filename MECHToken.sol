// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MECHToken is ERC20 {

    // Total supply: 100,000 MECH
    uint256 public constant INITIAL_SUPPLY = 100_000 * 10**18;

    // Starter reward: 1,000 MECH per wallet
    uint256 public constant STARTER_AMOUNT = 1_000 * 10**18;

    // 80,000 MECH reserved for starter claims
    uint256 public constant STARTER_POOL = 80_000 * 10**18;

    // 20,000 MECH allocated to the deployer
    uint256 public constant TREASURY_ALLOCATION = 20_000 * 10**18;

    // Tracks wallets that have already claimed
    mapping(address => bool) public hasClaimed;

    constructor() ERC20("MECH Token", "MECH") {

        // Allocate 20,000 MECH to the deployer
        _mint(msg.sender, TREASURY_ALLOCATION);

        // Keep 80,000 MECH inside this contract for starter claims
        _mint(address(this), STARTER_POOL);
    }

    // Players can claim starter tokens only once
    function claimStarterTokens() external {

        require(
            !hasClaimed[msg.sender],
            "Starter tokens already claimed"
        );

        require(
            balanceOf(address(this)) >= STARTER_AMOUNT,
            "Starter pool exhausted"
        );

        hasClaimed[msg.sender] = true;

        _transfer(address(this), msg.sender, STARTER_AMOUNT);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract LosersStaking is Ownable, ReentrancyGuard {
    IERC20 public stakingToken;
    uint256 public rewardRate;
    uint256 public lastUpdateTime;
    uint256 public rewardPerTokenStored;
    uint256 public totalStaked;

    uint256 public cooldownPeriod = 5 days;
    uint256 public withdrawalFee = 300;

    mapping(address => uint256) public userRewardPerTokenPaid;
    mapping(address => uint256) public rewards;
    mapping(address => uint256) public balances;
    mapping(address => uint256) public cooldownBalances;
    mapping(address => uint256) public cooldownEndTime;

    event Staked(address indexed user, uint256 amount);
    event CooldownStarted(address indexed user, uint256 amount, uint256 endTime);
    event Withdrawn(address indexed user, uint256 amount, uint256 fee);
    event RewardPaid(address indexed user, uint256 reward);

    constructor(address _stakingToken, uint256 _rewardRate) Ownable(msg.sender) {
        stakingToken = IERC20(_stakingToken);
        rewardRate = _rewardRate;
        lastUpdateTime = block.timestamp;
    }

    modifier updateReward(address account) {
        rewardPerTokenStored = rewardPerToken();
        lastUpdateTime = block.timestamp;
        if (account != address(0)) {
            rewards[account] = earned(account);
            userRewardPerTokenPaid[account] = rewardPerTokenStored;
        }
        _;
    }

    function rewardPerToken() public view returns (uint256) {
        if (totalStaked == 0) return rewardPerTokenStored;
        return rewardPerTokenStored + ((block.timestamp - lastUpdateTime) * rewardRate * 1e18 / totalStaked);
    }

    function earned(address account) public view returns (uint256) {
        return (balances[account] * (rewardPerToken() - userRewardPerTokenPaid[account]) / 1e18) + rewards[account];
    }

    function stake(uint256 amount) external nonReentrant updateReward(msg.sender) {
        require(amount > 0, "Cannot stake 0");
        totalStaked += amount;
        balances[msg.sender] += amount;
        stakingToken.transferFrom(msg.sender, address(this), amount);
        emit Staked(msg.sender, amount);
    }

    function startCooldown(uint256 amount) external nonReentrant updateReward(msg.sender) {
        require(amount > 0, "Cannot cooldown 0");
        require(balances[msg.sender] >= amount, "Not enough staked");
        balances[msg.sender] -= amount;
        totalStaked -= amount;
        cooldownBalances[msg.sender] += amount;
        cooldownEndTime[msg.sender] = block.timestamp + cooldownPeriod;
        emit CooldownStarted(msg.sender, amount, cooldownEndTime[msg.sender]);
    }

    function withdraw() external nonReentrant updateReward(msg.sender) {
        require(cooldownEndTime[msg.sender] > 0, "No cooldown started");
        require(block.timestamp >= cooldownEndTime[msg.sender], "Cooldown not finished");
        uint256 amountToWithdraw = cooldownBalances[msg.sender];
        require(amountToWithdraw > 0, "Nothing to withdraw");

        cooldownBalances[msg.sender] = 0;
        cooldownEndTime[msg.sender] = 0;

        uint256 feeAmount = (amountToWithdraw * withdrawalFee) / 10000;
        uint256 userAmount = amountToWithdraw - feeAmount;

        // Fee stays in the contract (do not transfer to self).
        stakingToken.transfer(msg.sender, userAmount);
        emit Withdrawn(msg.sender, userAmount, feeAmount);
    }

    function getReward() external nonReentrant updateReward(msg.sender) {
        uint256 reward = rewards[msg.sender];
        if (reward > 0) {
            rewards[msg.sender] = 0;
            stakingToken.transfer(msg.sender, reward);
            emit RewardPaid(msg.sender, reward);
        }
    }

    function notifyRewardAmount(uint256 amount) external onlyOwner {
        stakingToken.transferFrom(msg.sender, address(this), amount);
    }

    function setRewardRate(uint256 _newRate) external onlyOwner {
        rewardRate = _newRate;
    }

    function setCooldownPeriod(uint256 _newPeriod) external onlyOwner {
        cooldownPeriod = _newPeriod;
    }

    function setWithdrawalFee(uint256 _newFee) external onlyOwner {
        require(_newFee <= 1000, "Max 10% fee");
        withdrawalFee = _newFee;
    }
}

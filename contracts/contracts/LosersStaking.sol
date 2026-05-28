// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title $LOSERS Staking
/// @notice Stake $LOSERS, earn $LOSERS. User principal is strictly segregated
///         from the reward pool — rewards can never drain user deposits.
///         Stake deposit fee and withdrawal fee are recycled back into rewards.
contract LosersStaking is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------------
    // Immutable / configuration
    // ---------------------------------------------------------------------

    IERC20 public immutable stakingToken;

    /// @notice Length of each rewards distribution window (default 7 days).
    uint256 public rewardsDuration = 7 days;

    /// @notice Cooldown a user must wait between startCooldown() and withdraw().
    uint256 public cooldownPeriod = 5 days;

    /// @notice Withdrawal fee recycled into the reward pool (bps, max 10%).
    uint256 public withdrawalFee = 300; // 3%

    /// @notice Withdrawal fee sent to the team wallet (bps, max 10%).
    uint256 public teamFee = 50; // 0.5%

    /// @notice Receiver of the team-fee portion of withdrawals.
    address public teamWallet = 0x137068Ef43370AcE59dB28acFdf1F6130Ef74396;

    /// @notice Fee applied on stake deposit (basis points, max 10% / 1000 bps).
    uint256 public stakeFee = 200; // 2%

    /// @notice Maximum tokens any single wallet may hold in the contract
    ///         (active stake + cooldown combined). Default: 5,000,000 $LOSERS.
    uint256 public maxStakePerWallet = 5_000_000 * 1e18;

    uint256 private constant BPS_DENOMINATOR = 10_000;
    uint256 private constant MAX_FEE_BPS = 1_000; // 10% hard cap on any fee

    /// @notice Minimum stake input per call: 1 whole $LOSERS (1e18 wei).
    uint256 public constant MIN_STAKE = 1e18;

    // ---------------------------------------------------------------------
    // Reward accounting (Synthetix-style)
    // ---------------------------------------------------------------------

    uint256 public rewardRate;            // tokens distributed per second
    uint256 public periodFinish;          // timestamp when current rewards window ends
    uint256 public lastUpdateTime;        // last time reward accounting was refreshed
    uint256 public rewardPerTokenStored;  // accumulated reward-per-token

    /// @notice Tokens in the reward pool that have not yet been promised to any staker.
    ///         Decreases as stakers accrue rewards; survives no-staker periods so that
    ///         stranded tokens automatically roll forward into the next distribution.
    uint256 public unallocatedRewards;

    mapping(address => uint256) public userRewardPerTokenPaid;
    mapping(address => uint256) public rewards;

    // ---------------------------------------------------------------------
    // Bucket accounting — strictly segregated
    // ---------------------------------------------------------------------

    /// @notice Sum of all user-owned principal (active stakes + tokens in cooldown).
    ///         The contract is NEVER allowed to spend below this balance for rewards.
    uint256 public totalPrincipal;

    /// @notice Tokens earmarked for rewards. Increased by notifyRewardAmount + recycled fees.
    ///         Decreased only when a reward is paid out.
    uint256 public rewardPoolBalance;

    /// @notice Active staked balance per user (counts toward reward weight).
    mapping(address => uint256) public balances;
    uint256 public totalStaked;

    /// @notice Tokens a user has moved into cooldown and not yet withdrawn.
    mapping(address => uint256) public cooldownBalances;
    mapping(address => uint256) public cooldownEndTime;

    /// @notice Number of addresses with a non-zero active staked balance.
    ///         Incremented when an address first stakes; decremented when
    ///         it fully cools its position down to zero.
    uint256 public stakerCount;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event Staked(address indexed user, uint256 grossAmount, uint256 netStaked, uint256 fee);
    event CooldownStarted(address indexed user, uint256 amount, uint256 endTime);
    event Withdrawn(
        address indexed user,
        uint256 amount,
        uint256 rewardFee,
        uint256 teamFeeAmount
    );
    event RewardPaid(address indexed user, uint256 reward);
    event RewardAdded(uint256 amount, uint256 newRewardRate, uint256 periodFinish);
    event RewardsDurationUpdated(uint256 newDuration);
    event StakeFeeUpdated(uint256 newFee);
    event WithdrawalFeeUpdated(uint256 newFee);
    event TeamFeeUpdated(uint256 newFee);
    event TeamWalletUpdated(address newWallet);
    event CooldownPeriodUpdated(uint256 newPeriod);
    event MaxStakePerWalletUpdated(uint256 newMax);

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    constructor(address _stakingToken) Ownable(msg.sender) {
        require(_stakingToken != address(0), "Zero token");
        stakingToken = IERC20(_stakingToken);
        lastUpdateTime = block.timestamp;
    }

    // ---------------------------------------------------------------------
    // Modifiers
    // ---------------------------------------------------------------------

    modifier updateReward(address account) {
        uint256 newRPT = rewardPerToken();

        // Move tokens from "unallocated" to "promised" based on what actually accrued.
        // When totalStaked == 0, rewardPerToken() is unchanged, so no allocation happens
        // and those tokens roll forward into the next distribution.
        if (totalStaked > 0) {
            uint256 deltaRPT = newRPT - rewardPerTokenStored;
            uint256 emitted = (deltaRPT * totalStaked) / 1e18;
            if (emitted > unallocatedRewards) emitted = unallocatedRewards;
            unallocatedRewards -= emitted;
        }

        rewardPerTokenStored = newRPT;
        lastUpdateTime = lastTimeRewardApplicable();
        if (account != address(0)) {
            rewards[account] = earned(account);
            userRewardPerTokenPaid[account] = rewardPerTokenStored;
        }
        _;
    }

    // ---------------------------------------------------------------------
    // View helpers
    // ---------------------------------------------------------------------

    function lastTimeRewardApplicable() public view returns (uint256) {
        return block.timestamp < periodFinish ? block.timestamp : periodFinish;
    }

    function rewardPerToken() public view returns (uint256) {
        if (totalStaked == 0) return rewardPerTokenStored;
        return rewardPerTokenStored
            + ((lastTimeRewardApplicable() - lastUpdateTime) * rewardRate * 1e18) / totalStaked;
    }

    function earned(address account) public view returns (uint256) {
        return (balances[account] * (rewardPerToken() - userRewardPerTokenPaid[account])) / 1e18
            + rewards[account];
    }

    // ---------------------------------------------------------------------
    // User actions
    // ---------------------------------------------------------------------

    function stake(uint256 amount) external nonReentrant updateReward(msg.sender) {
        require(amount >= MIN_STAKE, "Below min stake (1 $LOSERS)");

        // Pull tokens & measure actually received (fee-on-transfer safety).
        uint256 balBefore = stakingToken.balanceOf(address(this));
        stakingToken.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = stakingToken.balanceOf(address(this)) - balBefore;
        require(received > 0, "Nothing received");

        // Split into stake fee (→ rewards) and net stake (→ principal).
        uint256 fee = (received * stakeFee) / BPS_DENOMINATOR;
        uint256 net = received - fee;

        // Per-wallet cap covers active + cooldown so cooldown can't be used to bypass.
        require(
            balances[msg.sender] + cooldownBalances[msg.sender] + net <= maxStakePerWallet,
            "Exceeds max stake per wallet"
        );

        if (balances[msg.sender] == 0 && net > 0) {
            stakerCount += 1;
        }
        balances[msg.sender] += net;
        totalStaked += net;
        totalPrincipal += net;

        if (fee > 0) _feedRewards(fee);

        emit Staked(msg.sender, amount, net, fee);
    }

    function startCooldown(uint256 amount) external nonReentrant updateReward(msg.sender) {
        require(amount > 0, "Cannot cooldown 0");
        require(balances[msg.sender] >= amount, "Not enough staked");

        balances[msg.sender] -= amount;
        totalStaked -= amount;
        if (balances[msg.sender] == 0) {
            stakerCount -= 1;
        }
        // Principal does NOT change — tokens just move from active to cooldown bucket.
        cooldownBalances[msg.sender] += amount;
        cooldownEndTime[msg.sender] = block.timestamp + cooldownPeriod;

        emit CooldownStarted(msg.sender, amount, cooldownEndTime[msg.sender]);
    }

    function withdraw() external nonReentrant updateReward(msg.sender) {
        uint256 amountToWithdraw = cooldownBalances[msg.sender];
        require(amountToWithdraw > 0, "Nothing to withdraw");
        require(cooldownEndTime[msg.sender] > 0, "No cooldown started");
        require(block.timestamp >= cooldownEndTime[msg.sender], "Cooldown not finished");

        cooldownBalances[msg.sender] = 0;
        cooldownEndTime[msg.sender] = 0;

        uint256 rewardFeeAmount = (amountToWithdraw * withdrawalFee) / BPS_DENOMINATOR;
        uint256 teamFeeAmount = (amountToWithdraw * teamFee) / BPS_DENOMINATOR;
        uint256 userAmount = amountToWithdraw - rewardFeeAmount - teamFeeAmount;

        // Principal leaves the contract entirely (user payout + recycled fee + team fee).
        totalPrincipal -= amountToWithdraw;

        // Recycle the reward portion into the reward pool.
        if (rewardFeeAmount > 0) _feedRewards(rewardFeeAmount);

        // Send the team portion to the team wallet.
        if (teamFeeAmount > 0) stakingToken.safeTransfer(teamWallet, teamFeeAmount);

        stakingToken.safeTransfer(msg.sender, userAmount);
        emit Withdrawn(msg.sender, userAmount, rewardFeeAmount, teamFeeAmount);
    }

    function getReward() external nonReentrant updateReward(msg.sender) {
        uint256 reward = rewards[msg.sender];
        if (reward == 0) return;

        // Strict cap: never pay more than the reward pool actually holds.
        // (Belt-and-braces; rewardPerToken math is bounded by rewardRate * duration,
        //  but this guarantees principal can never be touched even on rounding edge cases.)
        if (reward > rewardPoolBalance) reward = rewardPoolBalance;

        rewards[msg.sender] -= reward;
        rewardPoolBalance -= reward;

        stakingToken.safeTransfer(msg.sender, reward);
        emit RewardPaid(msg.sender, reward);
    }

    // ---------------------------------------------------------------------
    // Owner actions
    // ---------------------------------------------------------------------

    /// @notice Owner deposits reward tokens and (re)starts the distribution window.
    function notifyRewardAmount(uint256 amount)
        external
        onlyOwner
        nonReentrant
        updateReward(address(0))
    {
        require(amount > 0, "Zero reward");

        uint256 balBefore = stakingToken.balanceOf(address(this));
        stakingToken.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = stakingToken.balanceOf(address(this)) - balBefore;
        require(received > 0, "Nothing received");

        _feedRewards(received);
    }

    /// @dev Internal entry point used by both notifyRewardAmount and recycled fees.
    ///      Assumes tokens are already in the contract; only updates accounting + rate.
    ///      Must only be called after `updateReward` has refreshed accounting in the
    ///      enclosing external function — every public path that calls this already does.
    function _feedRewards(uint256 amount) internal {
        rewardPoolBalance += amount;
        unallocatedRewards += amount;

        // Rate is always derived from the entire unstreamed pool over a fresh window.
        // This rolls forward any tokens stranded by previous no-staker periods or dust.
        rewardRate = unallocatedRewards / rewardsDuration;

        lastUpdateTime = block.timestamp;
        periodFinish = block.timestamp + rewardsDuration;

        emit RewardAdded(amount, rewardRate, periodFinish);
    }

    function setRewardsDuration(uint256 _newDuration) external onlyOwner {
        require(block.timestamp >= periodFinish, "Reward period active");
        require(_newDuration > 0, "Zero duration");
        rewardsDuration = _newDuration;
        emit RewardsDurationUpdated(_newDuration);
    }

    function setCooldownPeriod(uint256 _newPeriod) external onlyOwner {
        cooldownPeriod = _newPeriod;
        emit CooldownPeriodUpdated(_newPeriod);
    }

    function setWithdrawalFee(uint256 _newFee) external onlyOwner {
        require(_newFee <= MAX_FEE_BPS, "Max 10% fee");
        withdrawalFee = _newFee;
        emit WithdrawalFeeUpdated(_newFee);
    }

    function setStakeFee(uint256 _newFee) external onlyOwner {
        require(_newFee <= MAX_FEE_BPS, "Max 10% fee");
        stakeFee = _newFee;
        emit StakeFeeUpdated(_newFee);
    }

    function setTeamFee(uint256 _newFee) external onlyOwner {
        require(_newFee <= MAX_FEE_BPS, "Max 10% fee");
        teamFee = _newFee;
        emit TeamFeeUpdated(_newFee);
    }

    function setMaxStakePerWallet(uint256 _newMax) external onlyOwner {
        require(_newMax > 0, "Zero max");
        maxStakePerWallet = _newMax;
        emit MaxStakePerWalletUpdated(_newMax);
    }

    function setTeamWallet(address _newWallet) external onlyOwner {
        require(_newWallet != address(0), "Zero wallet");
        teamWallet = _newWallet;
        emit TeamWalletUpdated(_newWallet);
    }

    /// @notice Rescue tokens accidentally sent to this contract.
    ///         Cannot touch principal or reward pool — protects both buckets.
    function recoverERC20(address token, uint256 amount, address to) external onlyOwner {
        require(to != address(0), "Zero to");
        if (token == address(stakingToken)) {
            uint256 bal = stakingToken.balanceOf(address(this));
            uint256 reserved = totalPrincipal + rewardPoolBalance;
            require(bal >= reserved + amount, "Exceeds unaccounted balance");
        }
        IERC20(token).safeTransfer(to, amount);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Losers Locker v2 — LosersTokenTimeLockV2
/// @notice A cheap, simple token time-locking service for meme projects on Monad.
///         A project locks any ERC20 for a fixed duration and pays a fee in $LOSERS
///         equal to 6% of the USD value being locked. The fee is split 50/50:
///         3% (of value) is routed to rewards and 3% to the team wallet — both in $LOSERS.
///         Lockers also accrue $LOSERS rewards that scale with the fee paid (a proxy for
///         value locked) and the chosen duration; longer locks earn a higher multiplier.
///
/// @dev    v2 adds an EARLY-UNLOCK path: a locker may exit before maturity, forfeiting
///         all accrued reward and paying a penalty on the principal (default 20%). The
///         penalty is taken in the LOCKED token and split between `rewardsWallet` and
///         `teamWallet` exactly like the fee split (default 50/50 = 10% + 10% of
///         principal). For $LOSERS locks the rewards cut flows to the locker reward
///         streamer and compounds back into the reserve via poke(); for other tokens it
///         accrues at `rewardsWallet` (recoverable). The reward reserve is never touched
///         by an early exit. Everything else mirrors v1.
///
///         Per the product design, the FRONTEND computes the exact $LOSERS fee from the
///         USD value of the tokens being locked and passes it into `createLock`. The
///         contract enforces only structural rules (allowed durations, custody, splits,
///         reward accrual). It never prices tokens on-chain, keeping it low-gas and oracle-free.
contract LosersTokenTimeLockV2 is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------------
    // Config
    // ---------------------------------------------------------------------

    /// @notice The $LOSERS token — used for both fee payment and reward payouts.
    IERC20 public immutable losers;

    /// @notice Receives the team portion of every fee (default: 3% of value).
    address public teamWallet;

    /// @notice Receives the rewards portion of every fee (default: 3% of value).
    ///         Typically a treasury or the locker reward streamer.
    address public rewardsWallet;

    /// @notice Share of each fee routed to `rewardsWallet`, in basis points.
    ///         Remainder goes to `teamWallet`. Default 5000 = 50/50 (i.e. 3% + 3%).
    uint16 public feeRewardShareBps = 5_000;

    uint16 private constant BPS_DENOMINATOR = 10_000;

    /// @notice Penalty applied to the principal on an early (pre-maturity) unlock, in
    ///         basis points. Default 2000 = 20%.
    uint16 public earlyUnlockPenaltyBps = 2_000;

    /// @notice Share of the early-unlock penalty routed to `rewardsWallet` (remainder
    ///         to `teamWallet`), in basis points. Default 5000 = 50/50 (10% + 10% of
    ///         principal at the default penalty).
    uint16 public penaltyRewardShareBps = 5_000;

    /// @notice $LOSERS held by the contract to pay out locker rewards on unlock.
    ///         Funded by the owner via `fundRewards`. Never touches locked principal.
    uint256 public rewardReserve;

    // ---------------------------------------------------------------------
    // Duration tiers
    // ---------------------------------------------------------------------

    /// @notice A selectable lock duration and its reward multiplier.
    /// @param enabled    Whether this duration can be selected.
    /// @param rewardBps  Reward = feePaid * rewardBps / 10000 (longer => higher).
    struct Tier {
        bool enabled;
        uint16 rewardBps;
    }

    /// @notice Reward tier keyed by duration in DAYS (30, 90, 180, 365 by default).
    mapping(uint32 => Tier) public tiers;

    // ---------------------------------------------------------------------
    // Locks
    // ---------------------------------------------------------------------

    struct Lock {
        address token;        // the ERC20 being locked
        address owner;        // who created the lock and may unlock it
        uint256 amount;       // amount actually custodied (fee-on-transfer safe)
        uint64 createdAt;     // unix seconds at creation
        uint64 unlockTime;    // unix seconds when withdrawal becomes possible
        uint32 durationDays;  // chosen tier
        uint256 feePaid;      // $LOSERS fee paid at creation
        uint256 rewardEarned; // $LOSERS reward accrued, paid out on unlock
        bool withdrawn;       // true once unlocked
    }

    /// @notice All locks ever created. The index is the lock id.
    Lock[] public locks;

    /// @notice Lock ids created by a given address.
    mapping(address => uint256[]) private _userLocks;

    // Aggregate stats (for the public dashboard).
    uint256 public activeLocks;
    uint256 public totalFeesCollected;   // $LOSERS
    uint256 public totalRewardsPaid;     // $LOSERS
    uint256 public totalPenaltiesCollected; // sum of early-unlock penalties (mixed tokens)

    /// @notice Principal currently custodied per token (sum of un-withdrawn lock amounts).
    ///         Used to guarantee `recoverERC20` can never touch locked user funds.
    mapping(address => uint256) public lockedByToken;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event LockCreated(
        uint256 indexed lockId,
        address indexed owner,
        address indexed token,
        uint256 amount,
        uint32 durationDays,
        uint64 unlockTime,
        uint256 feePaid,
        uint256 rewardEarned
    );
    event LockUnlocked(
        uint256 indexed lockId,
        address indexed owner,
        address indexed token,
        uint256 amount,
        uint256 rewardPaid
    );
    event LockEarlyUnlocked(
        uint256 indexed lockId,
        address indexed owner,
        address indexed token,
        uint256 amount,
        uint256 penalty,
        uint256 returnedToOwner
    );
    event RewardsFunded(uint256 amount, uint256 newReserve);
    event TierUpdated(uint32 durationDays, bool enabled, uint16 rewardBps);
    event TeamWalletUpdated(address newWallet);
    event RewardsWalletUpdated(address newWallet);
    event FeeRewardShareUpdated(uint16 newShareBps);
    event EarlyUnlockPenaltyUpdated(uint16 newPenaltyBps);
    event PenaltyRewardShareUpdated(uint16 newShareBps);

    // ---------------------------------------------------------------------
    // Constructor
    // ---------------------------------------------------------------------

    constructor(address _losers, address _teamWallet, address _rewardsWallet) Ownable(msg.sender) {
        require(_losers != address(0), "Zero LOSERS");
        require(_teamWallet != address(0), "Zero team");
        require(_rewardsWallet != address(0), "Zero rewards");
        losers = IERC20(_losers);
        teamWallet = _teamWallet;
        rewardsWallet = _rewardsWallet;

        // Default tiers: longer locks earn a higher multiplier on the fee paid.
        _setTier(30, true, 2_500);   // 0.25x fee
        _setTier(90, true, 7_500);   // 0.75x fee
        _setTier(180, true, 15_000); // 1.5x fee
        _setTier(365, true, 30_000); // 3.0x fee
    }

    // ---------------------------------------------------------------------
    // User actions
    // ---------------------------------------------------------------------

    /// @notice Lock `amount` of `token` for `durationDays`, paying `feeAmount` in $LOSERS.
    /// @dev    `feeAmount` is computed off-chain as 6% of the locked USD value. The split
    ///         (rewards vs team) and the locker's reward accrual derive from it.
    /// @return lockId The id of the newly created lock.
    function createLock(
        address token,
        uint256 amount,
        uint32 durationDays,
        uint256 feeAmount
    ) external nonReentrant returns (uint256 lockId) {
        require(token != address(0), "Zero token");
        require(amount > 0, "Zero amount");
        Tier memory tier = tiers[durationDays];
        require(tier.enabled, "Bad duration");
        require(feeAmount > 0, "Zero fee");

        // 1) Pull the $LOSERS fee, split it (rewards vs team), and accrue the reward.
        uint256 feeReceived = _collectFee(feeAmount);
        uint256 reward = (feeReceived * tier.rewardBps) / BPS_DENOMINATOR;

        // 2) Pull and custody the locked token (measure actual receipt for FoT tokens).
        uint256 received = _pullToken(token, amount);

        // 3) Record the lock.
        lockId = locks.length;
        locks.push(
            Lock({
                token: token,
                owner: msg.sender,
                amount: received,
                createdAt: uint64(block.timestamp),
                unlockTime: uint64(block.timestamp + uint256(durationDays) * 1 days),
                durationDays: durationDays,
                feePaid: feeReceived,
                rewardEarned: reward,
                withdrawn: false
            })
        );
        _userLocks[msg.sender].push(lockId);
        activeLocks += 1;
        lockedByToken[token] += received;

        emit LockCreated(
            lockId,
            msg.sender,
            token,
            received,
            durationDays,
            locks[lockId].unlockTime,
            feeReceived,
            reward
        );
    }

    /// @dev Pulls `feeAmount` of $LOSERS from the caller, splits it between the rewards
    ///      and team wallets, and returns the amount actually received.
    function _collectFee(uint256 feeAmount) private returns (uint256 feeReceived) {
        uint256 feeBefore = losers.balanceOf(address(this));
        losers.safeTransferFrom(msg.sender, address(this), feeAmount);
        feeReceived = losers.balanceOf(address(this)) - feeBefore;
        require(feeReceived > 0, "No fee received");

        uint256 rewardsCut = (feeReceived * feeRewardShareBps) / BPS_DENOMINATOR;
        uint256 teamCut = feeReceived - rewardsCut;
        if (rewardsCut > 0) losers.safeTransfer(rewardsWallet, rewardsCut);
        if (teamCut > 0) losers.safeTransfer(teamWallet, teamCut);
        totalFeesCollected += feeReceived;
    }

    /// @dev Pulls `amount` of `token` into custody and returns the amount actually received.
    function _pullToken(address token, uint256 amount) private returns (uint256 received) {
        uint256 balBefore = IERC20(token).balanceOf(address(this));
        IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
        received = IERC20(token).balanceOf(address(this)) - balBefore;
        require(received > 0, "Nothing locked");
    }

    /// @notice Unlock a matured lock: returns the locked tokens and pays the accrued reward.
    function unlock(uint256 lockId) external nonReentrant {
        Lock storage lock = locks[lockId];
        require(lock.owner == msg.sender, "Not lock owner");
        require(!lock.withdrawn, "Already unlocked");
        require(block.timestamp >= lock.unlockTime, "Still locked");

        lock.withdrawn = true;
        activeLocks -= 1;
        lockedByToken[lock.token] -= lock.amount;

        // Pay the reward from the reserve (cap at what's actually available).
        uint256 reward = lock.rewardEarned;
        if (reward > rewardReserve) reward = rewardReserve;
        if (reward > 0) {
            rewardReserve -= reward;
            totalRewardsPaid += reward;
            losers.safeTransfer(lock.owner, reward);
        }

        // Return the locked principal.
        IERC20(lock.token).safeTransfer(lock.owner, lock.amount);

        emit LockUnlocked(lockId, lock.owner, lock.token, lock.amount, reward);
    }

    /// @notice Exit a lock BEFORE maturity. Forfeits all accrued reward and pays a
    ///         penalty (`earlyUnlockPenaltyBps`, default 20%) on the principal. The
    ///         penalty is taken in the locked token and split between `rewardsWallet`
    ///         and `teamWallet` (`penaltyRewardShareBps`, default 50/50). The remaining
    ///         principal is returned to the owner. The reward reserve is untouched.
    function earlyUnlock(uint256 lockId) external nonReentrant {
        Lock storage lock = locks[lockId];
        require(lock.owner == msg.sender, "Not lock owner");
        require(!lock.withdrawn, "Already unlocked");
        require(block.timestamp < lock.unlockTime, "Matured: use unlock");

        lock.withdrawn = true;
        activeLocks -= 1;
        lockedByToken[lock.token] -= lock.amount;

        uint256 amount = lock.amount;
        uint256 penalty = (amount * earlyUnlockPenaltyBps) / BPS_DENOMINATOR;
        uint256 returned = amount - penalty;

        // Split the penalty (in the LOCKED token) between rewards and team.
        if (penalty > 0) {
            uint256 rewardsCut = (penalty * penaltyRewardShareBps) / BPS_DENOMINATOR;
            uint256 teamCut = penalty - rewardsCut;
            if (rewardsCut > 0) IERC20(lock.token).safeTransfer(rewardsWallet, rewardsCut);
            if (teamCut > 0) IERC20(lock.token).safeTransfer(teamWallet, teamCut);
            totalPenaltiesCollected += penalty;
        }

        // No reward is paid on an early exit; the reserve is left intact.
        if (returned > 0) IERC20(lock.token).safeTransfer(lock.owner, returned);

        emit LockEarlyUnlocked(lockId, lock.owner, lock.token, amount, penalty, returned);
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    function getLock(uint256 lockId) external view returns (Lock memory) {
        return locks[lockId];
    }

    function locksCount() external view returns (uint256) {
        return locks.length;
    }

    function userLockIds(address user) external view returns (uint256[] memory) {
        return _userLocks[user];
    }

    /// @notice Paginated read of all locks for the public dashboard.
    function getLocks(uint256 offset, uint256 limit) external view returns (Lock[] memory page) {
        uint256 total = locks.length;
        if (offset >= total) return new Lock[](0);
        uint256 end = offset + limit;
        if (end > total) end = total;
        page = new Lock[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            page[i - offset] = locks[i];
        }
    }

    function isUnlockable(uint256 lockId) external view returns (bool) {
        Lock storage lock = locks[lockId];
        return !lock.withdrawn && block.timestamp >= lock.unlockTime;
    }

    /// @notice Preview an early unlock: the penalty taken and the principal returned.
    /// @dev    Reverts only on out-of-range id; callers should gate on the lock being
    ///         active and pre-maturity themselves.
    function earlyUnlockQuote(uint256 lockId)
        external
        view
        returns (uint256 penalty, uint256 returnedToOwner)
    {
        Lock storage lock = locks[lockId];
        penalty = (lock.amount * earlyUnlockPenaltyBps) / BPS_DENOMINATOR;
        returnedToOwner = lock.amount - penalty;
    }

    // ---------------------------------------------------------------------
    // Owner actions
    // ---------------------------------------------------------------------

    /// @notice Deposit $LOSERS into the reward reserve used to pay locker rewards.
    function fundRewards(uint256 amount) external onlyOwner nonReentrant {
        require(amount > 0, "Zero amount");
        uint256 before = losers.balanceOf(address(this));
        losers.safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = losers.balanceOf(address(this)) - before;
        rewardReserve += received;
        emit RewardsFunded(received, rewardReserve);
    }

    /// @notice Add, adjust, or disable a duration tier (duration in days).
    function setTier(uint32 durationDays, bool enabled, uint16 rewardBps) external onlyOwner {
        _setTier(durationDays, enabled, rewardBps);
    }

    function _setTier(uint32 durationDays, bool enabled, uint16 rewardBps) internal {
        require(durationDays > 0, "Zero duration");
        tiers[durationDays] = Tier({ enabled: enabled, rewardBps: rewardBps });
        emit TierUpdated(durationDays, enabled, rewardBps);
    }

    function setTeamWallet(address newWallet) external onlyOwner {
        require(newWallet != address(0), "Zero wallet");
        teamWallet = newWallet;
        emit TeamWalletUpdated(newWallet);
    }

    function setRewardsWallet(address newWallet) external onlyOwner {
        require(newWallet != address(0), "Zero wallet");
        rewardsWallet = newWallet;
        emit RewardsWalletUpdated(newWallet);
    }

    function setFeeRewardShare(uint16 newShareBps) external onlyOwner {
        require(newShareBps <= BPS_DENOMINATOR, "Over 100%");
        feeRewardShareBps = newShareBps;
        emit FeeRewardShareUpdated(newShareBps);
    }

    function setEarlyUnlockPenalty(uint16 newPenaltyBps) external onlyOwner {
        require(newPenaltyBps <= BPS_DENOMINATOR, "Over 100%");
        earlyUnlockPenaltyBps = newPenaltyBps;
        emit EarlyUnlockPenaltyUpdated(newPenaltyBps);
    }

    function setPenaltyRewardShare(uint16 newShareBps) external onlyOwner {
        require(newShareBps <= BPS_DENOMINATOR, "Over 100%");
        penaltyRewardShareBps = newShareBps;
        emit PenaltyRewardShareUpdated(newShareBps);
    }

    /// @notice Recover tokens accidentally sent in, without ever touching locked
    ///         principal or the $LOSERS reward reserve. Only the "free" surplus
    ///         (balance minus all custody obligations) can be withdrawn.
    function recoverERC20(address token, uint256 amount, address to) external onlyOwner {
        require(to != address(0), "Zero to");
        uint256 bal = IERC20(token).balanceOf(address(this));
        uint256 reserved = lockedByToken[token];
        if (token == address(losers)) reserved += rewardReserve;
        require(amount <= bal - reserved, "Exceeds free balance");
        IERC20(token).safeTransfer(to, amount);
    }
}

// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Losers Vesting — LosersVesting
/// @notice A public, irrevocable token-vesting service for projects on Monad.
///         Anyone can lock any ERC20 to vest linearly (with an optional cliff) to a
///         beneficiary, paying a fee in $LOSERS computed off-chain from the USD value
///         being vested. The fee is split between a rewards wallet and the team wallet,
///         exactly like the Losers Locker.
///
/// @dev    Schedules are IRREVOCABLE: once created, neither the creator nor the owner can
///         claw back tokens. The beneficiary will receive 100% of the custodied amount over
///         the schedule. The contract never prices tokens on-chain — the FRONTEND passes in
///         the $LOSERS `feeAmount`, keeping it low-gas and oracle-free (same model as the Locker).
contract LosersVesting is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ---------------------------------------------------------------------
    // Config
    // ---------------------------------------------------------------------

    /// @notice The $LOSERS token — used to pay the vesting fee.
    IERC20 public immutable losers;

    /// @notice Receives the team portion of every fee.
    address public teamWallet;

    /// @notice Receives the rewards portion of every fee.
    address public rewardsWallet;

    /// @notice Share of each fee routed to `rewardsWallet`, in basis points.
    ///         Remainder goes to `teamWallet`. Default 5000 = 50/50.
    uint16 public feeRewardShareBps = 5_000;

    uint16 private constant BPS_DENOMINATOR = 10_000;

    // ---------------------------------------------------------------------
    // Schedules
    // ---------------------------------------------------------------------

    struct Schedule {
        address token;        // the ERC20 being vested
        address creator;      // who created (and funded) the schedule
        address beneficiary;  // who receives the vested tokens
        uint256 total;        // total amount custodied (fee-on-transfer safe)
        uint256 released;     // amount already released to the beneficiary
        uint64 start;         // unix seconds when vesting begins
        uint64 cliff;         // unix seconds before which nothing is releasable
        uint64 end;           // unix seconds when fully vested (start + duration)
        uint64 createdAt;     // unix seconds at creation
        uint256 feePaid;      // $LOSERS fee paid at creation
    }

    /// @notice All schedules ever created. The index is the schedule id.
    Schedule[] public schedules;

    /// @notice Schedule ids where a given address is the beneficiary.
    mapping(address => uint256[]) private _beneficiarySchedules;

    /// @notice Schedule ids created by a given address.
    mapping(address => uint256[]) private _creatorSchedules;

    // Aggregate stats (for the public dashboard).
    uint256 public activeSchedules;     // schedules not yet fully released
    uint256 public totalFeesCollected;  // $LOSERS
    uint256 public totalReleased;       // count of fully-released schedules

    /// @notice Principal currently custodied per token (sum of total - released).
    ///         Guarantees `recoverERC20` can never touch vesting principal.
    mapping(address => uint256) public lockedByToken;

    // ---------------------------------------------------------------------
    // Events
    // ---------------------------------------------------------------------

    event ScheduleCreated(
        uint256 indexed scheduleId,
        address indexed creator,
        address indexed beneficiary,
        address token,
        uint256 total,
        uint64 start,
        uint64 cliff,
        uint64 end,
        uint256 feePaid
    );
    event TokensReleased(
        uint256 indexed scheduleId,
        address indexed beneficiary,
        address indexed token,
        uint256 amount,
        bool fullyReleased
    );
    event TeamWalletUpdated(address newWallet);
    event RewardsWalletUpdated(address newWallet);
    event FeeRewardShareUpdated(uint16 newShareBps);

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
    }

    // ---------------------------------------------------------------------
    // User actions
    // ---------------------------------------------------------------------

    /// @notice Create an irrevocable vesting schedule that releases `totalAmount` of `token`
    ///         linearly to `beneficiary` over `durationSeconds`, with nothing releasable until
    ///         `startTime + cliffSeconds`. Pays `feeAmount` in $LOSERS (priced off-chain).
    /// @return scheduleId The id of the newly created schedule.
    function createVesting(
        address token,
        address beneficiary,
        uint256 totalAmount,
        uint64 startTime,
        uint64 cliffSeconds,
        uint64 durationSeconds,
        uint256 feeAmount
    ) external nonReentrant returns (uint256 scheduleId) {
        require(token != address(0), "Zero token");
        require(beneficiary != address(0), "Zero beneficiary");
        require(totalAmount > 0, "Zero amount");
        require(durationSeconds > 0, "Zero duration");
        require(cliffSeconds <= durationSeconds, "Cliff over duration");
        require(feeAmount > 0, "Zero fee");

        // A start of 0 means "now"; otherwise honor the requested start.
        uint64 start = startTime == 0 ? uint64(block.timestamp) : startTime;

        // 1) Pull the $LOSERS fee and split it (rewards vs team).
        uint256 feeReceived = _collectFee(feeAmount);

        // 2) Pull and custody the vesting token (measure actual receipt for FoT tokens).
        uint256 received = _pullToken(token, totalAmount);

        // 3) Record the schedule (in a helper to keep stack depth low).
        scheduleId = _recordSchedule(token, beneficiary, received, start, cliffSeconds, durationSeconds, feeReceived);
    }

    /// @dev Stores a new schedule, updates indexes/stats, and emits the event.
    function _recordSchedule(
        address token,
        address beneficiary,
        uint256 received,
        uint64 start,
        uint64 cliffSeconds,
        uint64 durationSeconds,
        uint256 feeReceived
    ) private returns (uint256 scheduleId) {
        scheduleId = schedules.length;
        uint64 cliffTime = start + cliffSeconds;
        uint64 endTime = start + durationSeconds;
        schedules.push(
            Schedule({
                token: token,
                creator: msg.sender,
                beneficiary: beneficiary,
                total: received,
                released: 0,
                start: start,
                cliff: cliffTime,
                end: endTime,
                createdAt: uint64(block.timestamp),
                feePaid: feeReceived
            })
        );
        _beneficiarySchedules[beneficiary].push(scheduleId);
        _creatorSchedules[msg.sender].push(scheduleId);
        activeSchedules += 1;
        lockedByToken[token] += received;

        emit ScheduleCreated(
            scheduleId,
            msg.sender,
            beneficiary,
            token,
            received,
            start,
            cliffTime,
            endTime,
            feeReceived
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
        require(received > 0, "Nothing vested");
    }

    /// @notice Release all currently-vested-but-unreleased tokens to the schedule's
    ///         beneficiary. Callable by anyone (gas payer); tokens always go to the beneficiary.
    function release(uint256 scheduleId) external nonReentrant {
        Schedule storage s = schedules[scheduleId];
        uint256 amount = _releasable(s);
        require(amount > 0, "Nothing to release");

        s.released += amount;
        lockedByToken[s.token] -= amount;

        bool fully = s.released >= s.total;
        if (fully) {
            activeSchedules -= 1;
            totalReleased += 1;
        }

        IERC20(s.token).safeTransfer(s.beneficiary, amount);

        emit TokensReleased(scheduleId, s.beneficiary, s.token, amount, fully);
    }

    // ---------------------------------------------------------------------
    // Vesting math
    // ---------------------------------------------------------------------

    /// @dev Amount vested at the current block time for schedule `s`.
    function _vested(Schedule storage s) private view returns (uint256) {
        if (block.timestamp < s.cliff) return 0;
        if (block.timestamp >= s.end) return s.total;
        uint256 elapsed = block.timestamp - s.start;
        uint256 duration = s.end - s.start;
        return (s.total * elapsed) / duration;
    }

    function _releasable(Schedule storage s) private view returns (uint256) {
        return _vested(s) - s.released;
    }

    // ---------------------------------------------------------------------
    // Views
    // ---------------------------------------------------------------------

    /// @notice Amount vested so far for `scheduleId` (released + still-releasable).
    function vestedAmount(uint256 scheduleId) external view returns (uint256) {
        return _vested(schedules[scheduleId]);
    }

    /// @notice Amount currently releasable for `scheduleId`.
    function releasable(uint256 scheduleId) external view returns (uint256) {
        return _releasable(schedules[scheduleId]);
    }

    function getSchedule(uint256 scheduleId) external view returns (Schedule memory) {
        return schedules[scheduleId];
    }

    function schedulesCount() external view returns (uint256) {
        return schedules.length;
    }

    function beneficiaryScheduleIds(address user) external view returns (uint256[] memory) {
        return _beneficiarySchedules[user];
    }

    function creatorScheduleIds(address user) external view returns (uint256[] memory) {
        return _creatorSchedules[user];
    }

    /// @notice Paginated read of all schedules for the public dashboard.
    function getSchedules(uint256 offset, uint256 limit) external view returns (Schedule[] memory page) {
        uint256 total = schedules.length;
        if (offset >= total) return new Schedule[](0);
        uint256 end = offset + limit;
        if (end > total) end = total;
        page = new Schedule[](end - offset);
        for (uint256 i = offset; i < end; i++) {
            page[i - offset] = schedules[i];
        }
    }

    // ---------------------------------------------------------------------
    // Owner actions
    // ---------------------------------------------------------------------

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

    /// @notice Recover tokens accidentally sent in, without ever touching vesting
    ///         principal. Only the "free" surplus (balance minus all custody
    ///         obligations) can be withdrawn.
    function recoverERC20(address token, uint256 amount, address to) external onlyOwner {
        require(to != address(0), "Zero to");
        uint256 bal = IERC20(token).balanceOf(address(this));
        uint256 reserved = lockedByToken[token];
        require(amount <= bal - reserved, "Exceeds free balance");
        IERC20(token).safeTransfer(to, amount);
    }
}
